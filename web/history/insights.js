import {activitySummary} from "./activity.js";
import {analyzeBattery, isUsableBatteryVoltage} from "./battery.js";
import {drawVoltageChart} from "./voltage-chart.js";

const byId = id => document.getElementById(id);
const monthLabel = new Intl.DateTimeFormat(undefined, {month: "short", year: "numeric", timeZone: "UTC"});
const importTime = new Intl.DateTimeFormat(undefined, {dateStyle: "medium", timeStyle: "short"});
const elapsed = new Intl.RelativeTimeFormat(undefined, {numeric: "always"});
const timeBands = ["Midnight–4 AM", "4–8 AM", "8 AM–noon", "Noon–4 PM", "4–8 PM", "8 PM–midnight"];
const canvas = byId("voltage-chart");
const slider = byId("voltage-treatment");
let history = [];
let latestCapture;
let battery;
let visibleVoltageRows = [];
let chartPoints = [];

function bars(list, items) {
  const max = Math.max(1, ...items.map(item => item.count));
  list.replaceChildren(...items.map(({label, count, detail}) => {
    const row = document.createElement("li");
    const name = document.createElement("span");
    name.textContent = label;
    const meter = document.createElement("span");
    meter.className = "bar-track";
    meter.setAttribute("aria-hidden", "true");
    const fill = document.createElement("span");
    fill.className = "bar-fill";
    fill.style.width = count / max * 100 + "%";
    meter.append(fill);
    const value = document.createElement("span");
    value.className = "bar-value";
    value.textContent = detail;
    row.append(name, meter, value);
    return row;
  }));
}

function renderActivity() {
  const selected = byId("activity-range").value;
  const activity = activitySummary(history, {months: selected === "all" ? selected : Number(selected)});
  bars(byId("monthly-chart"), activity.monthly.map(month => ({
    label: monthLabel.format(new Date(month.month + "-01T00:00:00Z")),
    count: month.treatments,
    detail: month.treatments + " · " + month.activeDays + (month.activeDays === 1 ? " day" : " days"),
  })));
  const monthlyNote = [activity.selectedCount
    ? "A zero means no treatments are saved for that month."
    : "No saved treatments in this range. Try a wider range."];
  if (activity.futureCount) monthlyNote.push(activity.futureCount + " future-dated records excluded from activity charts and streaks.");
  if (activity.omittedEmptyMonths) monthlyNote.push(activity.omittedEmptyMonths + " empty months omitted.");
  byId("monthly-note").textContent = monthlyNote.join(" ");
  const hourly = activity.timeOfDay;
  bars(byId("time-chart"), activity.selectedCount ? timeBands.map((label, index) => {
    const count = hourly.slice(index * 4, index * 4 + 4).reduce((total, hour) => total + hour.treatments, 0);
    return {label, count, detail: String(count)};
  }) : []);
  byId("time-note").hidden = activity.selectedCount > 0;
  byId("day-streak").textContent = activity.currentStreak + " current · " + activity.longestStreak + " longest";
  byId("week-streak").textContent = activity.currentWeekStreak + " current · " + activity.longestWeekStreak + " longest";
}

function renderFreshness() {
  const stamp = latestCapture?.importedAt;
  const target = byId("last-usb");
  if (!Number.isFinite(stamp)) {
    target.textContent = latestCapture ? "Earlier USB import time unrecorded." : "No USB import saved in this profile.";
    return;
  }
  const date = new Date(stamp);
  const minutes = Math.max(0, Math.floor((Date.now() - stamp) / 60_000));
  const age = minutes < 1 ? "just now" : minutes < 60 ? elapsed.format(-minutes, "minute")
    : minutes < 1440 ? elapsed.format(-Math.floor(minutes / 60), "hour")
    : elapsed.format(-Math.floor(minutes / 1440), "day");
  const time = document.createElement("time");
  time.dateTime = date.toISOString();
  time.textContent = importTime.format(date);
  target.replaceChildren("Last USB import: ", time, " (" + age + ", this device’s clock).");
}

function renderBatterySummary() {
  const {latest, typical, intervals, sinceCharge, estimate} = battery;
  const topUpCount = intervals.filter(interval => interval.possibleTopUps).length;
  let typicalText = "Waiting for two likely charges with a complete run of records between them.";
  if (typical) {
    const intervalsText = typical.count + (typical.count === 1 ? " interval" : " intervals");
    typicalText = typical.min === typical.max
      ? typical.median + (typical.median === 1 ? " treatment" : " treatments") +
        (typical.count === 1 ? " in the one captured interval." : " in each of " + intervalsText + ".")
      : "Median " + typical.median + " treatments · range " + typical.min + "–" + typical.max +
        " across " + intervalsText + ".";
    if (topUpCount) typicalText += " Possible top-ups in " + topUpCount + " of those intervals.";
  }
  byId("battery-typical").textContent = typicalText;
  const since = sinceCharge === null ? "" : sinceCharge +
    (sinceCharge === 1 ? " treatment" : " treatments") + " since the last likely charge. ";
  let explanation;
  if (estimate) {
    const count = estimate.min === estimate.max ? estimate.min : estimate.min + "–" + estimate.max;
    explanation = "In " + estimate.sampleSize + " comparable past runs, you completed " + count +
      (count === 1 ? " more treatment" : " more treatments") + " before the next likely charge.";
  } else if (sinceCharge === null) {
    explanation = battery.rises.some(rise => rise.kind === "charge")
      ? "A missing treatment or unusable voltage interrupted the record since the last likely charge."
      : "No likely charge detected yet. An estimate needs a starting point.";
  } else if (battery.rises.at(-1).kind === "top-up") {
    explanation = "A possible top-up makes this run hard to compare. No estimate for this run.";
  } else {
    explanation = "An estimate needs at least three past runs at a similar voltage and treatment count without top-ups.";
  }
  byId("battery-estimate").textContent = since + explanation;
  byId("battery-latest").textContent = latest
    ? "Latest saved voltage: " + latest.battery_voltage_v.toFixed(2) + " V at treatment " +
      latest.session_number + " · " + latest.finished_at_helmet_local + " (helmet time)."
    : "No usable voltage readings in this archive.";
  renderFreshness();
}

function showVoltagePoint() {
  const row = visibleVoltageRows[Number(slider.value)];
  const output = byId("voltage-point");
  if (!row) {
    output.textContent = "No usable voltage readings.";
    slider.removeAttribute("aria-valuetext");
    return;
  }
  const rise = battery.rises.find(event => event.session === row.session_number);
  const event = rise ? " · +" + rise.delta.toFixed(2) + " V, " +
    (rise.kind === "charge" ? "likely charge" : "possible top-up") : "";
  output.textContent = "Treatment " + row.session_number + " · " + row.battery_voltage_v.toFixed(2) + " V · " +
    row.finished_at_helmet_local + event;
  slider.setAttribute("aria-valuetext", output.textContent);
}

let plottedRows = [];
function redrawVoltage() {
  chartPoints = battery ? drawVoltageChart(canvas, plottedRows, battery.rises) : [];
}

function renderVoltage() {
  const range = byId("battery-range").value;
  plottedRows = range === "all" ? history : history.slice(-Number(range));
  visibleVoltageRows = plottedRows.filter(row => isUsableBatteryVoltage(row.battery_voltage_v));
  slider.max = String(Math.max(0, visibleVoltageRows.length - 1));
  slider.value = slider.max;
  slider.disabled = visibleVoltageRows.length < 2;
  redrawVoltage();
  showVoltagePoint();
}

export function renderInsights(rows, capture) {
  history = rows;
  latestCapture = capture;
  byId("insights").hidden = byId("insights-link").hidden = !rows.length;
  if (!rows.length) return;
  battery = analyzeBattery(rows);
  renderActivity();
  renderBatterySummary();
  renderVoltage();
}

byId("activity-range").addEventListener("change", renderActivity);
byId("battery-range").addEventListener("change", renderVoltage);
slider.addEventListener("input", showVoltagePoint);
canvas.addEventListener("click", event => {
  if (!chartPoints.length) return;
  const x = event.clientX - canvas.getBoundingClientRect().left;
  let nearest = 0;
  for (let index = 1; index < chartPoints.length; index++) {
    if (Math.abs(chartPoints[index].x - x) < Math.abs(chartPoints[nearest].x - x)) nearest = index;
  }
  slider.value = String(nearest);
  showVoltagePoint();
});
new ResizeObserver(redrawVoltage).observe(canvas);
setInterval(() => {
  if (latestCapture?.importedAt) renderFreshness();
}, 60_000);
