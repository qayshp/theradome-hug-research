import assert from "node:assert/strict";
import test from "node:test";
import {analyzeBattery} from "../../web/history/battery.js";

const records = (voltages, first = 1) => voltages.map((voltage, index) => ({
  session_number: first + index, battery_voltage_v: voltage,
}));

test("marks likely charges and possible top-ups and counts only bounded intervals", () => {
  const rows = records([3.45, 3.70, 3.60, 3.68, 3.55, 3.82, 3.71]);
  const result = analyzeBattery(rows);
  assert.deepEqual(result.rises, [
    {session: 2, fromSession: 1, kind: "charge", delta: 0.25, voltage: 3.70},
    {session: 4, fromSession: 3, kind: "top-up", delta: 0.08, voltage: 3.68},
    {session: 6, fromSession: 5, kind: "charge", delta: 0.27, voltage: 3.82},
  ]);
  assert.deepEqual(result.intervals, [{startSession: 2, endSession: 5, treatments: 4, possibleTopUps: 1}]);
  assert.deepEqual(result.typical, {median: 4, min: 4, max: 4, count: 1});
  assert.equal(result.sinceCharge, 2);
  assert.equal(result.latest, rows.at(-1));
  assert.equal(result.estimate, null);
});

test("missing sessions and unusable voltages break intervals and inference", () => {
  const rows = [...records([3.45, 3.76, 3.55]), ...records([3.90, 3.46, 3.77, 0, 3.30], 8)];
  const result = analyzeBattery(rows);
  assert.deepEqual(result.rises.map(rise => rise.session), [2, 10]);
  assert.deepEqual(result.intervals, []);
  assert.equal(result.typical, null);
  assert.equal(result.estimate, null);
  assert.equal(result.sinceCharge, null);
  assert.equal(analyzeBattery([...rows, ...records([255.99], 13)]).latest, rows.at(-1));
  assert.equal(analyzeBattery([]).latest, null);
});

const completedCycles = [
  3.30,
  3.80, 3.74, 3.66, 3.55,
  3.82, 3.73, 3.64, 3.55, 3.51,
  3.81, 3.75, 3.65, 3.60, 3.55, 3.50,
];

test("estimates historical additional finishes from the same point in three comparable runs", () => {
  const result = analyzeBattery(records([...completedCycles, 3.82, 3.74]));
  assert.equal(result.sinceCharge, 2);
  assert.deepEqual(result.typical, {median: 5, min: 4, max: 6, count: 3});
  assert.deepEqual(result.estimate, {min: 2, max: 4, sampleSize: 3});
});

test("withholds the estimate after a top-up, a gap or an unmatched voltage", () => {
  for (const finishVoltages of [[3.82, 3.74, 3.84], [3.82, 3.58]]) {
    assert.equal(analyzeBattery(records([...completedCycles, ...finishVoltages])).estimate, null);
  }
  const rows = records([...completedCycles, 3.82, 3.74]);
  rows.at(-1).session_number++;
  assert.equal(analyzeBattery(rows).estimate, null);
  const toppedUpCycle = [...completedCycles];
  toppedUpCycle[3] = 3.83;
  assert.equal(analyzeBattery(records([...toppedUpCycle, 3.82, 3.74])).estimate, null);
});
