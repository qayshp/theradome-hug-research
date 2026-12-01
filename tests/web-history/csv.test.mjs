import assert from "node:assert/strict";
import test from "node:test";
import {serializeHistory} from "../../web/history/archive.js";
import {parseHistoryCsv} from "../../web/history/csv.js";

// Same column order, field precision and local-time formatting as the desktop
// serialize_history writer. Deliberately use a weekday independent of the date.
const header = "session_number,finished_at_helmet_local,helmet_weekday,battery_voltage_v,temperature_c,laser_current_ma";
const first = "1,2024-02-29 23:01:02,MON,4.00,22.07,10.48";
const last = "65534,2023-12-31 00:00:00,SUN,3.79,0.00,255.99";

test("imports desktop and browser CSV losslessly with UTF-8 BOM, CRLF and quoted fields", () => {
  const csv = [header, first, last].join("\r\n") + "\r\n";
  const quoted = row => row.split(",").map(value => `"${value}"`).join(",");
  const rows = parseHistoryCsv("\uFEFF" + [header, last, first].map(quoted).join("\r\n"));
  assert.deepEqual(rows[0], {
    session_number: 1, finished_at_helmet_local: "2024-02-29 23:01:02", helmet_weekday: "MON",
    battery_voltage_v: 4, temperature_c: 22.07, laser_current_ma: 10.48,
  });
  assert.equal(serializeHistory(rows), csv);
  assert.deepEqual(parseHistoryCsv(csv), rows);
});

test("allows an empty archive and more than the 50-row helmet display", () => {
  assert.deepEqual(parseHistoryCsv(header + "\r\n"), []);
  const csv = [header, ...Array.from({length: 81}, (_, i) => first.replace(/^1,/, `${i + 1},`))];
  for (const separator of ["\n", "\r"]) {
    const records = parseHistoryCsv(csv.join(separator));
    assert.equal(records.length, 81);
    assert.equal(records.at(-1).session_number, 81);
  }
});

test("rejects unknown headers, invalid rows, malformed quotes and duplicate treatment numbers", () => {
  for (const input of ["", header + ",extra", header.replace("temperature_c", "temp")]) {
    assert.throws(() => parseHistoryCsv(input), /header/);
  }
  for (const [from, to, expected] of [
    ["1,", "0,", /number/], ["1,", "65535,", /number/], ["1,", "1e1,", /number/],
    ["2024-02-29", "2023-02-29", /date/], ["2024", "0000", /date/],
    ["23:01:02", "24:01:02", /time/], ["02,MON", "02Z,MON", /time/], ["MON", "Mon", /weekday/],
    ["4.00", "256.00", /measurement/], ["4.00", "4.0", /measurement/],
    ["4.00", "=4.00", /measurement/], ["22.07", '"22.07', /measurement/],
    ["22.07", '"22,07"', /six fields/], [",10.48", "", /six fields/],
  ]) {
    assert.throws(() => parseHistoryCsv(header + "\n" + first.replace(from, to)), expected);
  }
  assert.throws(() => parseHistoryCsv([header, first, last, first].join("\n")), /Duplicate treatment number 1 in CSV row 4/);
});
