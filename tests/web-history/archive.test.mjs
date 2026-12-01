import assert from "node:assert/strict";
import test from "node:test";
import {mergeHistory, parseTreatments, serializeHistory} from "../../web/history/archive.js";

const header = "\x1b[H\x1b[J\x1b[3g *** TREATMENTS COMPLETED LOG ***\r\n" +
  " #\t Date\tDOW\t Time\tBattery\tTemp(C)\tLaser Current(mA)\r\n-------------------\r\n\r";
const line = n => `\t${n}\t01/03/2026   FRI\t23:15:10\t4.08\t22.07\t10.48\r\n\r`;
const report = count => header + Array.from({length: Math.min(50, count)},
  (_, i) => line(Math.max(1, count - 49) + i)).join("");
const rows = count => parseTreatments(report(count), count);

test("partial, rolling and empty displays preserve the original local time and weekday", () => {
  assert.deepEqual(parseTreatments(header, 0), []);
  assert.deepEqual(parseTreatments(header, 65535), []);
  assert.equal(rows(53).length, 50);
  assert.equal(rows(53)[0].session_number, 4);
  assert.deepEqual(rows(1)[0], {
    session_number: 1, finished_at_helmet_local: "2026-01-03 23:15:10", helmet_weekday: "FRI",
    battery_voltage_v: 4.08, temperature_c: 22.07, laser_current_ma: 10.48,
  });
});

test("incomplete or inconsistent captures fail validation before storage", () => {
  for (const bad of [report(2).trimEnd(), header + line(1), header + line(1) + line(1),
    report(2).replace("01/03/2026", "02/30/2026"), report(2).replace("23:15:10", "24:00:00"),
    report(2).replace("22.07", "256.00"), report(2).replace("10.48", "10.4"),
    report(2).replace("FRI", "ABC"), report(2).replace("Temp(C)", "Temp"),
    header + report(2), report(2) + "truncated third row\r\n"]) {
    assert.throws(() => parseTreatments(bad, 2));
  }
  for (const badCount of [-1, 65536, 1.5, "2", null, undefined]) {
    assert.throws(() => parseTreatments(report(2), badCount));
  }
});

test("overlap, counter reset and conflicts preserve the original history", () => {
  const first = rows(50), next = rows(51);
  const merged = mergeHistory(first, next);
  assert.equal(merged.addedCount, 1);
  assert.equal(merged.rows.length, 51);
  assert.equal(mergeHistory(merged.rows, next).addedCount, 0);
  assert.deepEqual(merged.gaps, []);
  const conflict = {...next[0], battery_voltage_v: 3.99};
  assert.throws(() => mergeHistory(first, [conflict]), /conflicts/);
  assert.equal(first[1].battery_voltage_v, 4.08);
  assert.throws(() => mergeHistory(next, [first[0]]), /reset/);
  assert.throws(() => mergeHistory(next, []), /reset/);
  assert.throws(() => mergeHistory(first, [next[0], next[0]]), /unique/);
});

test("disjoint captures expose inclusive gaps; later overlap can fill them", () => {
  const sequence = rows(6);
  const start = mergeHistory(sequence.slice(2, 3), sequence.slice(4));
  assert.deepEqual(start.gaps, [[1, 2], [4, 4]]);
  assert.deepEqual(mergeHistory(start.rows, sequence.slice(3, 5)).gaps, [[1, 2]]);
});

test("a CSV can restore older sessions or fill gaps without any overlapping records", () => {
  const records = rows(8);
  const recent = [records[4], records[7]];
  const options = {source: "csv"};
  const restored = mergeHistory(recent, records.slice(0, 4), options);
  assert.equal(restored.addedCount, 4);
  assert.deepEqual(restored.gaps, [[6, 7]]);
  const filled = mergeHistory(restored.rows, records.slice(5, 7), options);
  assert.deepEqual(filled.rows, records);
  assert.deepEqual(filled.gaps, []);
  assert.equal(mergeHistory(records, records, options).addedCount, 0);
  assert.deepEqual(mergeHistory(records, [], options).rows, records);
  const conflicting = {...recent[1], laser_current_ma: 12};
  assert.throws(() => mergeHistory(recent, [records[0], conflicting], options), /Treatment 8 conflicts/);
  assert.deepEqual(recent, [records[4], records[7]]);
});

test("CSV matches the desktop schema, precision and ordering after a clock adjustment", () => {
  const records = rows(2);
  records[1].finished_at_helmet_local = "2025-12-31 00:00:00";
  records[1].battery_voltage_v = 4;
  const combined = mergeHistory(records.slice(0, 1), records.slice(1));
  assert.equal(serializeHistory(combined.rows),
    "session_number,finished_at_helmet_local,helmet_weekday,battery_voltage_v,temperature_c,laser_current_ma\r\n" +
    "1,2026-01-03 23:15:10,FRI,4.08,22.07,10.48\r\n" +
    "2,2025-12-31 00:00:00,FRI,4.00,22.07,10.48\r\n");
});
