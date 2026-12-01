import { chooseHelmetPort, importTreatments } from "./serial.js";
import { loadHistory, readLatestCapture, saveImport, serializeHistory } from "./archive.js";

const byId = id => document.getElementById(id);
const pageSize = 10;
let history = [];
let page = 0;
let connection;
let archiveReady = false;

function report(message, error = false) {
  byId("status").textContent = message;
  byId("status").dataset.error = String(error);
}

function render() {
  const count = history.length;
  byId("summary").textContent = count
    ? count + (count === 1 ? " treatment saved" : " treatments saved") + " in this browser."
    : "Treatments stay in this browser.";
  byId("empty").hidden = count > 0;
  byId("records").hidden = count === 0;
  byId("export").disabled = count === 0;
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
  byId("connect").disabled = !archiveReady || !navigator.serial || Boolean(connection);
  byId("login").disabled = byId("connect").disabled;
  byId("cancel").hidden = !connection;
}

async function connect() {
  if (connection || !archiveReady) return;
  connection = new AbortController();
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
    history = saved.rows;
    page = 0;
    render();
    byId("raw").hidden = false;
    let message = "Import complete. " + saved.addedCount + " new, " + history.length + " archived.";
    if (saved.gaps.length) {
      const ranges = saved.gaps.map(([first, last]) => first === last ? String(first) : first + "–" + last);
      message += "\nMissing treatment numbers: " + ranges.join(", ") + ".";
    }
    report(message);
  } catch (error) {
    if (error.name === "NotFoundError" || error.name === "AbortError" || connection.signal.aborted) {
      report("Import cancelled.");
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
byId("cancel").addEventListener("click", () => connection?.abort());
byId("older").addEventListener("click", () => { page++; render(); });
byId("newer").addEventListener("click", () => { page--; render(); });
byId("export").addEventListener("click", () => download("treatments.csv", serializeHistory(history), "text/csv;charset=utf-8"));
byId("raw").addEventListener("click", async () => {
  try {
    const capture = await readLatestCapture();
    if (!capture) throw new Error("The saved capture could not be found.");
    download("treatments-count-" + capture.completedCount + ".txt", capture.rawLog, "text/plain;charset=utf-8");
  } catch (error) {
    report(error.message, true);
  }
});

try {
  history = await loadHistory();
  byId("raw").hidden = !(await readLatestCapture());
  archiveReady = true;
  render();
  report(navigator.serial
    ? "Start the import first. Hold the master switch only when prompted."
    : "USB import needs a browser with Web Serial. On a Mac, open this page in desktop Chrome or Edge.");
} catch {
  byId("summary").textContent = "Browser storage unavailable.";
  report("Allow this site to use local storage, then reload before importing.", true);
}
updateControls();
