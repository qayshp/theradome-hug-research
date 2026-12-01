// The helmet reports local civil time and a separate weekday. Preserve both.
const columns = [
  "session_number", "finished_at_helmet_local", "helmet_weekday",
  "battery_voltage_v", "temperature_c", "laser_current_ma",
];
const rowPattern = /^(\d{1,5})\s+(\d{2})\/(\d{2})\/(\d{4})\s+(SUN|MON|TUE|WED|THU|FRI|SAT)\s+(\d{2}):(\d{2}):(\d{2})\s+(\d{1,3}\.\d{2})\s+(\d{1,3}\.\d{2})\s+(\d{1,3}\.\d{2})$/;
const titlePattern = /^\*+ TREATMENTS COMPLETED LOG \*+$/;
const headers = "# Date DOW Time Battery Temp(C) Laser Current(mA)";

function parseRow(line, expectedNumber) {
  const match = line.match(rowPattern);
  if (!match) throw new Error("Incomplete or unexpected treatment log row.");
  const [, number, month, day, year, weekday, hour, minute, second, ...values] = match;
  if (Number(number) !== expectedNumber) {
    throw new Error("Treatment numbers do not match the reported completed-treatment count.");
  }
  // Use UTC only to validate the calendar, never to convert the recorded time.
  const stamp = `${year}-${month}-${day} ${hour}:${minute}:${second}`;
  const iso = stamp.replace(" ", "T") + ".000Z";
  const date = new Date(iso);
  if (year === "0000" || !Number.isFinite(date.getTime()) || date.toISOString() !== iso) {
    throw new Error(`Invalid helmet date or time for treatment ${number}.`);
  }
  const measurements = values.map(Number);
  if (measurements.some(value => value >= 256)) {
    throw new Error(`Invalid measurement for treatment ${number}.`);
  }
  const [battery, temperature, current] = measurements;
  return {
    session_number: Number(number), finished_at_helmet_local: stamp, helmet_weekday: weekday,
    battery_voltage_v: battery, temperature_c: temperature, laser_current_ma: current,
  };
}

export function parseTreatments(text, completedCount) {
  // The firmware prints its erased counter as 65535 and returns an empty log.
  const count = completedCount === 65535 ? 0 : completedCount;
  if (!Number.isInteger(count) || count < 0 || count > 65534) {
    throw new Error("Missing or invalid completed-treatment count.");
  }
  const cleaned = text.replace(/\x1b(?:\[[0-?]*[ -/]*[@-~]|H)/g, "");
  if (!/[\r\n][ \t]*$/.test(cleaned)) throw new Error("Treatment log ends in an incomplete line.");
  const lines = cleaned.split(/[\r\n]+/).map(line => line.trim()).filter(Boolean);
  const title = lines.findIndex(line => titlePattern.test(line));
  if (title < 0 || lines.slice(title + 1).some(line => titlePattern.test(line))) {
    throw new Error("Expected exactly one completed-treatment display.");
  }
  if (lines[title + 1]?.replace(/\s+/g, " ") !== headers || !/^-{2,}$/.test(lines[title + 2] || "")) {
    throw new Error("Treatment log column headings or separator missing.");
  }
  const data = lines.slice(title + 3);
  if (data.length !== Math.min(50, count)) {
    throw new Error("Incomplete treatment log for the reported count.");
  }
  const first = count - data.length + 1;
  return data.map((line, index) => parseRow(line, first + index));
}

function indexRows(rows) {
  const indexed = new Map();
  let previous = 0;
  for (const row of rows) {
    const number = row.session_number;
    if (!Number.isInteger(number) || number <= previous || number > 65534) {
      throw new Error("Treatment numbers must be unique and in increasing order.");
    }
    indexed.set(number, row);
    previous = number;
  }
  return indexed;
}

export function mergeHistory(history, capture) {
  const table = indexRows(history);
  const incoming = indexRows(capture);
  let overlap = 0;
  for (const [number, row] of incoming) {
    const existing = table.get(number);
    if (existing) {
      if (columns.some(column => existing[column] !== row[column])) {
        throw new Error(`Treatment ${number} conflicts with this archive. Check the helmet and counter.`);
      }
      overlap += 1;
    }
    table.set(number, row);
  }
  if (history.length && !overlap &&
      (!capture.length || capture[0].session_number <= history[history.length - 1].session_number)) {
    throw new Error("The treatment counter may have reset, or this archive belongs to another helmet.");
  }
  const rows = [...table.values()].sort((a, b) => a.session_number - b.session_number);
  const gaps = [];
  let previous = 0;
  for (const {session_number: number} of rows) {
    if (number > previous + 1) gaps.push([previous + 1, number - 1]);
    previous = number;
  }
  return {rows, addedCount: incoming.size - overlap, gaps};
}

// A single readwrite transaction serializes imports even across open tabs. Only
// resolve after commit so an out-of-quota or interrupted write cannot look saved.
async function withArchive(stores, mode, query, operation = value => value) {
  const db = await new Promise((resolve, reject) => {
    const opening = indexedDB.open("theradome-lh40-history", 1);
    opening.onupgradeneeded = () => {
      opening.result.createObjectStore("treatments", {keyPath: "session_number"});
      opening.result.createObjectStore("captures");
    };
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => resolve(opening.result);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(stores, mode);
      const read = query(tx.objectStore(stores[0]));
      let result, failure;
      read.onsuccess = () => {
        try {
          result = operation(read.result, tx);
        } catch (error) {
          failure = error;
          tx.abort();
        }
      };
      tx.onabort = () => reject(failure || tx.error || new Error("Could not save the local archive."));
      tx.oncomplete = () => resolve(result);
    });
  } finally {
    db.close();
  }
}

export function loadHistory() {
  return withArchive(["treatments"], "readonly", store => store.getAll());
}

export function readLatestCapture() {
  return withArchive(["captures"], "readonly", store => store.get("latest"));
}

export async function saveImport(text, completedCount) {
  const capture = parseTreatments(text, completedCount);
  return withArchive(["treatments", "captures"], "readwrite", store => store.getAll(), (history, tx) => {
    const result = mergeHistory(history, capture);
    if (result.addedCount) {
      const existing = new Set(history.map(row => row.session_number));
      const store = tx.objectStore("treatments");
      for (const row of capture) {
        if (!existing.has(row.session_number)) store.add(row);
      }
    }
    tx.objectStore("captures").put({rawLog: text, completedCount}, "latest");
    return result;
  });
}

export function serializeHistory(rows) {
  // The six validated fields use only digits, separators and weekday letters.
  const lines = [columns.join(",")];
  for (const row of indexRows(rows).values()) {
    lines.push([row.session_number, row.finished_at_helmet_local, row.helmet_weekday,
      row.battery_voltage_v.toFixed(2), row.temperature_c.toFixed(2), row.laser_current_ma.toFixed(2),
    ].join(","));
  }
  return lines.join("\r\n") + "\r\n";
}
