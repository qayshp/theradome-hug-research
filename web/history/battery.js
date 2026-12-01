// The archive records one voltage at each completed treatment. These rises
// bracket possible charging between finishes, with no charge telemetry.
const substantialRise = 25; // centivolts, chosen between the two clusters in the LH40 capture
const possibleRise = 8;
const comparableVoltage = 12;
const minimumComparisons = 3;

export function isUsableBatteryVoltage(voltage) {
  // Only use plausible single-cell measurements for inference. These bounds
  // are a data quality check and do not represent the helmet's cutoff.
  return Number.isFinite(voltage) && voltage >= 2 && voltage <= 4.5;
}

function centivolts(record) {
  const value = record.battery_voltage_v;
  return isUsableBatteryVoltage(value) ? Math.round(value * 100) : null;
}

function range(lengths) {
  const sorted = lengths.sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const median = (sorted[middle] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2;
  return {median, min: sorted[0], max: sorted.at(-1), count: sorted.length};
}

export function analyzeBattery(rows) {
  const rises = [];
  const intervals = [];
  const cleanRuns = [];
  let latest = null;
  let currentRun = null;
  let previousVoltage = null;

  // Rows are ordered by the archive's treatment counter, independent of clock edits.
  for (const [index, row] of rows.entries()) {
    const voltage = centivolts(row);
    const previous = rows[index - 1];
    if (voltage !== null) latest = row;
    if (voltage === null || previousVoltage === null || row.session_number !== previous.session_number + 1) {
      currentRun = null;
      previousVoltage = voltage;
      continue;
    }

    const delta = voltage - previousVoltage;
    previousVoltage = voltage;
    if (delta < possibleRise) continue;

    const substantial = delta >= substantialRise;
    rises.push({
      session: row.session_number, fromSession: previous.session_number,
      voltage: voltage / 100, delta: delta / 100, kind: substantial ? "charge" : "top-up",
    });
    if (substantial) {
      if (currentRun) {
        const treatments = index - currentRun.index;
        intervals.push({
          startSession: rows[currentRun.index].session_number, endSession: previous.session_number,
          treatments, possibleTopUps: currentRun.possibleTopUps,
        });
        if (!currentRun.possibleTopUps) cleanRuns.push({index: currentRun.index, treatments});
      }
      currentRun = {index, possibleTopUps: 0};
    } else if (currentRun) {
      currentRun.possibleTopUps++;
    }
  }

  const sinceCharge = currentRun ? rows.length - currentRun.index : null;
  const comparable = currentRun && !currentRun.possibleTopUps
    ? cleanRuns.filter(run => run.treatments >= sinceCharge &&
        Math.abs(centivolts(rows[run.index + sinceCharge - 1]) - previousVoltage) <= comparableVoltage)
    : [];
  // Compare only logged finish positions at similar voltages. The output is
  // historical additional finishes before a likely recharge, not capacity.
  const remaining = comparable.map(run => run.treatments - sinceCharge);
  const estimate = remaining.length >= minimumComparisons
    ? {min: Math.min(...remaining), max: Math.max(...remaining), sampleSize: remaining.length}
    : null;
  return {
    latest, rises, intervals, sinceCharge, estimate,
    typical: intervals.length ? range(intervals.map(interval => interval.treatments)) : null,
  };
}
