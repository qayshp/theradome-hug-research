import { chooseHelmetPort, importTreatments } from "./serial.js";
import { loadHistory, missingRanges, readLatestCapture, sameTreatment, saveCsvHistory, saveImport, serializeHistory } from "./archive.js";
import { parseHistoryCsv } from "./csv.js";
import { renderInsights } from "./insights.js";

const byId = id => document.getElementById(id);
const pageSize = 10;
let history = [];
let page = 0;
let connection;
let fileBusy = false;
let archiveReady = false;
let latestCapture;
let updates;
let refreshVersion = 0;

function report(message, error = false, element = byId("status")) {
  element.textContent = message;
  element.dataset.error = String(error);
}

function reportUsbReady() {
  report(navigator.serial
    ? "Start the USB import, then hold the master switch when prompted."
    : "For USB import, open this page in desktop Chrome or Edge. You can still import a CSV here.");
}

function sameRows(rows) {
  return rows.length === history.length && rows.every((row, i) => sameTreatment(row, history[i]));
}

function showArchive(rows, capture) {
  history = rows;
  latestCapture = capture;
  byId("raw").hidden = !capture;
  page = 0;
  const count = history.length;
  byId("summary").textContent = count
    ? count + (count === 1 ? " treatment saved" : " treatments saved") + " in this browser. Latest #" + history.at(-1).session_number + "."
    : "No treatments saved yet.";
  const gaps = missingRanges(history);
  const ranges = gaps.slice(0, 5).map(([first, last]) => first === last ? String(first) : first + "–" + last);
  byId("gaps").hidden = !gaps.length;
  byId("gaps").textContent = "Missing treatment numbers: " + ranges.join(", ") +
    (gaps.length > 5 ? " and " + (gaps.length - 5) + " more." : ".");
  byId("records").hidden = count === 0;
  render();
  renderInsights(history, latestCapture);
  updateControls();
}

function render() {
  const count = history.length;
  const end = Math.max(0, count - page * pageSize);
  const records = history.slice(Math.max(0, end - pageSize), end).reverse();
  const body = byId("rows");
  body.replaceChildren();
  for (const record of records) {
    const tr = body.insertRow();
    for (const value of [record.session_number, record.finished_at_helmet_local,
      record.battery_voltage_v.toFixed(2), record.temperature_c.toFixed(2), record.laser_current_ma.toFixed(2)]) {
      tr.insertCell().textContent = value;
    }
  }
  byId("pages").hidden = count <= pageSize;
  byId("page").textContent = "Page " + (page + 1) + " of " + Math.ceil(count / pageSize);
  byId("newer").disabled = page === 0;
  byId("older").disabled = end <= pageSize;
}

function updateControls() {
  const busy = Boolean(connection) || fileBusy;
  byId("export").disabled = !archiveReady || busy || !history.length;
  byId("import-csv").disabled = !archiveReady || busy;
  byId("connect").disabled = !archiveReady || !navigator.serial || busy;
  byId("login").disabled = byId("connect").disabled;
  byId("cancel").hidden = !connection;
}

function showImportResult(saved, message, status) {
  ++refreshVersion;
  showArchive(saved.rows, saved.capture ?? latestCapture);
  report(message, false, status);
  try {
    updates?.postMessage("changed");
  } catch {
    // The import has committed even if another tab cannot be notified.
    updates = undefined;
  }
}

async function importCsv(event) {
  const input = event.currentTarget;
  const file = input.files[0];
  input.value = "";
  if (!file || !archiveReady || fileBusy || connection) return;
  const status = byId("csv-status");
  fileBusy = true;
  updateControls();
  reportUsbReady();
  report("Reading CSV…", false, status);
  try {
    // Even a quoted six-column export with every possible session fits in 8 MiB.
    if (file.size > 8 * 1024 * 1024) throw new Error("This file is larger than a full LH40 history CSV.");
    const rows = parseHistoryCsv(await file.text());
    const saved = await saveCsvHistory(rows);
    const duplicates = rows.length - saved.addedCount;
    showImportResult(saved, "CSV import complete. " + saved.addedCount + " new, " +
      duplicates + " already saved, " + saved.rows.length + " archived.", status);
  } catch (error) {
    report("CSV import failed. " + (error.message || "Could not read or save the file."), true, status);
  } finally {
    fileBusy = false;
    updateControls();
  }
}

async function connect() {
  if (connection || fileBusy || !archiveReady) return;
  connection = new AbortController();
  byId("csv-status").textContent = "";
  let login = byId("login").value;
  byId("login").value = "";
  updateControls();
  try {
    report("Select the helmet’s USB serial port.");
    const port = await chooseHelmetPort();
    connection.signal.throwIfAborted();
    const { completedCount, rawLog } = await importTreatments(port, {
      login, onStatus: report, signal: connection.signal,
    });
    login = "";
    byId("cancel").hidden = true;
    const saved = await saveImport(rawLog, completedCount);
    showImportResult(saved, "USB import complete. " + saved.addedCount + " new, " + saved.rows.length + " archived.");
  } catch (error) {
    if (error.name === "NotFoundError" || error.name === "AbortError" || connection.signal.aborted) {
      report("USB import cancelled.");
    } else {
      report(error.message || "Import failed. Check the USB connection and try again.", true);
    }
  } finally {
    login = "";
    connection = undefined;
    updateControls();
  }
}

function download(filename, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

byId("connect").addEventListener("click", connect);
byId("import-csv").addEventListener("click", () => byId("csv-file").click());
byId("csv-file").addEventListener("change", importCsv);
byId("cancel").addEventListener("click", () => connection?.abort());
byId("older").addEventListener("click", () => { page++; render(); });
byId("newer").addEventListener("click", () => { page--; render(); });
byId("export").addEventListener("click", async () => {
  const status = byId("csv-status");
  fileBusy = true;
  updateControls();
  try {
    // Another tab may have committed records since this table was drawn.
    const rows = await loadHistory();
    if (!rows.length) throw new Error("No saved treatments found. Reload to check your archive.");
    download("treatments.csv", serializeHistory(rows), "text/csv;charset=utf-8");
    report("CSV download requested for " + rows.length + (rows.length === 1 ? " treatment." : " treatments."), false, status);
    if (!sameRows(rows)) await refreshArchive();
  } catch (error) {
    report("CSV export failed. " + error.message, true, status);
  } finally {
    fileBusy = false;
    updateControls();
  }
});
byId("raw").addEventListener("click", async () => {
  try {
    const capture = await readLatestCapture();
    if (!capture) throw new Error("The saved capture could not be found.");
    download("treatments-count-" + capture.completedCount + ".txt", capture.rawLog, "text/plain;charset=utf-8");
  } catch (error) {
    report(error.message, true, byId("csv-status"));
  }
});

async function refreshArchive() {
  const version = ++refreshVersion;
  try {
    const [rows, capture] = await Promise.all([loadHistory(), readLatestCapture()]);
    if (version !== refreshVersion) return;
    // Preserve the inspected chart point unless the archive actually changed.
    if (archiveReady && capture?.importedAt === latestCapture?.importedAt && sameRows(rows)) return;
    if (!archiveReady) {
      byId("csv-status").textContent = "";
      reportUsbReady();
    }
    archiveReady = true;
    showArchive(rows, capture);
  } catch {
    if (version !== refreshVersion) return;
    if (!archiveReady) {
      byId("summary").textContent = "Archive unavailable.";
      report("USB import requires a working local archive.", true);
    }
    report("Couldn’t refresh the local archive. Reload or check browser site data permissions.", true, byId("csv-status"));
  }
}

// Broadcast only a refresh signal. Backups work even without tab notifications.
try {
  if ("BroadcastChannel" in window) {
    updates = new BroadcastChannel("lh40-history");
    updates.onmessage = refreshArchive;
  }
} catch {
  // Restricted contexts may block channels. Refresh on tab return instead.
}
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refreshArchive();
});
window.addEventListener("pageshow", event => {
  if (event.persisted) refreshArchive();
});
await refreshArchive();
