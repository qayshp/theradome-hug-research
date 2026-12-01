import {columns, isValidHelmetTime} from "./archive.js";

const timestamp = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;
const weekday = /^(SUN|MON|TUE|WED|THU|FRI|SAT)$/;
const measurement = /^\d{1,3}\.\d{2}$/;

function fields(line) {
  // Each of the six fields has a fixed format without commas, quotes or
  // line breaks. Accept ordinary CSV quoting around those literal values.
  return line.split(",").map(value => value.replace(/^"([^"]*)"$/, "$1"));
}

export function parseHistoryCsv(text) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r\n|[\r\n]/);
  if (lines.at(-1) === "") lines.pop();
  const header = fields(lines[0] ?? "");
  if (header.length !== columns.length || columns.some((name, index) => name !== header[index])) {
    throw new Error("Unrecognized CSV header. Choose treatments.csv from the desktop History app or a History Web CSV export.");
  }
  const rows = [];
  const seen = new Set();
  for (let index = 1; index < lines.length; index++) {
    const row = fields(lines[index]);
    const where = `CSV row ${index + 1}`;
    if (row.length !== columns.length) throw new Error(`${where} must have six fields.`);
    const [number, stamp, day, ...measurements] = row;
    const session = Number(number);
    if (!/^\d{1,5}$/.test(number) || session < 1 || session > 65534) {
      throw new Error(`Invalid treatment number in ${where}.`);
    }
    if (!timestamp.test(stamp) || !isValidHelmetTime(stamp)) {
      throw new Error(`Invalid helmet date or time in ${where}.`);
    }
    if (!weekday.test(day)) throw new Error(`Invalid helmet weekday in ${where}.`);
    if (measurements.some(value => !measurement.test(value) || Number(value) >= 256)) {
      throw new Error(`Invalid measurement in ${where}. Use the original two-decimal values from the history export.`);
    }
    if (seen.has(session)) throw new Error(`Duplicate treatment number ${session} in ${where}.`);
    seen.add(session);
    const [battery, temperature, current] = measurements.map(Number);
    rows.push({
      session_number: session, finished_at_helmet_local: stamp, helmet_weekday: day,
      battery_voltage_v: battery, temperature_c: temperature, laser_current_ma: current,
    });
  }
  return rows.sort((a, b) => a.session_number - b.session_number);
}
