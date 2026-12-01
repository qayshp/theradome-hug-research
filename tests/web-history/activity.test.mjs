import assert from "node:assert/strict";
import test from "node:test";
import {activitySummary, localDateKey} from "../../web/history/activity.js";

const records = (...stamps) => stamps.map((finished_at_helmet_local, index) => ({
  finished_at_helmet_local, session_number: index + 1,
}));

test("treatment hours and days come from the stored helmet time", () => {
  const rows = records("2024-02-29 23:00:00", "2024-03-01 00:01:00",
    "2024-03-01 00:50:00", "2024-03-02 16:15:00", "2024-03-04 23:00:00");
  const result = activitySummary(rows, {today: "2024-03-03", months: 3});
  assert.equal(result.timeOfDay.length, 24);
  assert.deepEqual(result.timeOfDay.filter(bin => bin.treatments), [
    {hour: 0, treatments: 2}, {hour: 16, treatments: 1}, {hour: 23, treatments: 1},
  ]);
  assert.deepEqual(result.monthly, [
    {month: "2024-02", treatments: 1, activeDays: 1, observedDays: 1},
    {month: "2024-03", treatments: 3, activeDays: 2, observedDays: 3},
  ]);
  assert.equal(result.selectedCount, 4);
  assert.equal(result.futureCount, 1);
  assert.equal(result.currentStreak, 3);
  assert.equal(result.longestStreak, 3);
  assert.equal(result.streakThrough, "2024-03-02");
});

test("monthly range includes empty months after the archive began", () => {
  const rows = records("2025-09-25 09:00:00", "2025-11-01 09:00:00", "2025-11-02 09:00:00",
    "2025-12-01 10:00:00", "2025-12-05 11:00:00");
  const today = "2026-01-04";
  const recent = activitySummary(rows, {today, months: 3});
  assert.deepEqual(recent.monthly, [
    {month: "2025-11", treatments: 2, activeDays: 2, observedDays: 30},
    {month: "2025-12", treatments: 2, activeDays: 2, observedDays: 31},
    {month: "2026-01", treatments: 0, activeDays: 0, observedDays: 4},
  ]);
  assert.equal(recent.selectedCount, 4);
  assert.equal(recent.currentStreak, 0);
  assert.equal(recent.streakThrough, null);
  const all = activitySummary(rows, {today, months: "all"});
  assert.deepEqual(all.monthly.slice(0, 2), [
    {month: "2025-09", treatments: 1, activeDays: 1, observedDays: 6},
    {month: "2025-10", treatments: 0, activeDays: 0, observedDays: 31},
  ]);
  assert.equal(all.selectedCount, 5);
});

test("streaks are independent of the chart range and stable across daylight-saving dates", () => {
  const rows = records("2026-03-09 00:02:00", "2026-03-08 23:11:00", "2026-03-07 03:00:00",
    "2026-11-01 01:10:00", "2026-11-01 01:20:00");
  const result = activitySummary(rows, {today: "2026-11-01", months: 1});
  assert.equal(result.currentStreak, 1);
  assert.equal(result.streakThrough, "2026-11-01");
  assert.equal(result.longestStreak, 3);
  assert.equal(result.selectedCount, 2);
  assert.equal(localDateKey(new Date(2026, 10, 1, 23, 58)), "2026-11-01");
});

test("weekly streaks count Monday–Sunday calendar weeks with at least one treatment", () => {
  const rows = records("2025-12-21 23:59:59", "2025-12-22 00:00:00", "2026-01-01 12:00:00",
    "2026-01-04 23:48:00", "2026-01-05 08:20:00");
  const priorWeek = activitySummary(rows, {today: "2026-01-12", months: 1});
  assert.equal(priorWeek.currentWeekStreak, 4);
  assert.equal(priorWeek.longestWeekStreak, 4);
  assert.equal(priorWeek.weekStreakThrough, "2026-01-05");
  const expired = activitySummary(rows, {today: "2026-01-19", months: 1});
  assert.equal(expired.currentWeekStreak, 0);
  assert.equal(expired.longestWeekStreak, 4);
  assert.equal(expired.weekStreakThrough, null);
});

test("empty or anomalous archive dates do not inflate the charts", () => {
  const options = {today: "2026-12-01", months: "all"};
  const empty = activitySummary(records("2027-01-01 00:00:00"), options);
  assert.deepEqual(empty.monthly, []);
  assert.equal(empty.futureCount, 1);
  assert.equal(empty.longestStreak, 0);
  const sparse = activitySummary(records("0001-02-03 05:00:00", "2026-12-01 23:59:59"), options);
  assert.deepEqual(sparse.monthly.map(month => month.month), ["0001-02", "2026-12"]);
  assert.ok(sparse.omittedEmptyMonths > 20_000);
  assert.equal(sparse.currentStreak, 1);
  assert.throws(() => activitySummary([], {today: "2026-02-29"}), /valid YYYY-MM-DD/);
  assert.throws(() => activitySummary([], {today: options.today, months: 0}), /month range/);
});
