import { chooseHelmetPort, importTreatments } from "./serial.js";
import { loadHistory, readLatestCapture, saveCsvHistory, saveImport, serializeHistory } from "./archive.js";
import { parseHistoryCsv } from "./csv.js";
import { renderInsights } from "./insights.js";

const byId = id => document.getElementById(id);
const pageSize = 10;
let history = [];
let page = 0;
let connection;
let readingFile = false;
let archiveReady = false;
let latestCapture;

function report(message, error = false, element = byId("status")) {
  element.textContent = message;
  element.dataset.error = String(error);
}

function reportUsbReady() {
  report(navigator.serial
    ? "Start the USB import, then hold the master switch when prompted."
    : "For USB import, open this page in desktop Chrome or Edge. You can still import a CSV here.");
}

function render() {
  const count = history.length;
  byId("summary").textContent = count
    ? count + (count === 1 ? " treatment saved" : " treatments saved") + " in this browser."
    : "No treatments saved yet.";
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
  const busy = Boolean(connection) || readingFile;
  byId("import-csv").disabled = !archiveReady || busy;
  byId("connect").disabled = !archiveReady || !navigator.serial || busy;
  byId("login").disabled = byId("connect").disabled;
  byId("cancel").hidden = !connection;
}

function showImportResult(saved, message, status) {
  history = saved.rows;
  page = 0;
  render();
  renderInsights(history, latestCapture);
  if (saved.gaps.length) {
    const ranges = saved.gaps.map(([first, last]) => first === last ? String(first) : first + "–" + last);
    message += "\nTreatment numbers outside this archive: " + ranges.join(", ") + ".";
  }
  report(message, false, status);
}

async function importCsv(event) {
  const input = event.currentTarget;
  const file = input.files[0];
  input.value = "";
  if (!file || !archiveReady || readingFile || connection) return;
  const status = byId("csv-status");
  readingFile = true;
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
    readingFile = false;
    updateControls();
  }
}

async function connect() {
  if (connection || readingFile || !archiveReady) return;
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
    latestCapture = saved.capture;
    byId("raw").hidden = false;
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
byId("export").addEventListener("click", () => download("treatments.csv", serializeHistory(history), "text/csv;charset=utf-8"));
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
  try {
    [history, latestCapture] = await Promise.all([loadHistory(), readLatestCapture()]);
    byId("raw").hidden = !latestCapture;
    archiveReady = true;
    render();
    renderInsights(history, latestCapture);
    reportUsbReady();
  } catch {
    archiveReady = false;
    byId("summary").textContent = "Archive unavailable.";
    report("The page couldn’t open its browser site data. Try reloading or check whether your browser blocks site data.", true, byId("csv-status"));
    report("USB import requires a working local archive.", true);
  }
  updateControls();
}

// Back from Drive can restore the old table from the browser's page cache.
window.addEventListener("pageshow", event => {
  if (event.persisted) refreshArchive();
});
await refreshArchive();
