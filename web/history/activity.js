const dayMs = 86_400_000;
const maxDenseMonths = 120;

export function localDateKey(date = new Date()) {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// Use UTC day numbers for calendar arithmetic without applying time zones or
// daylight-saving adjustments to the helmet's recorded dates and hours.
function civilDay(date) {
  return Date.parse(date + "T00:00:00Z") / dayMs;
}

function dayKey(day) {
  return new Date(day * dayMs).toISOString().slice(0, 10);
}

function monthIndex(date) {
  return Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;
}

function monthKey(index) {
  const year = String(Math.floor(index / 12)).padStart(4, "0");
  const month = String(index % 12 + 1).padStart(2, "0");
  return year + "-" + month;
}

function countStreaks(periods, currentPeriod) {
  let previous = -Infinity;
  let run = 0;
  let longest = 0;
  for (const period of [...periods].sort((a, b) => a - b)) {
    run = period === previous + 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = period;
  }
  const current = currentPeriod - previous <= 1 ? run : 0;
  return {current, longest, through: current ? previous : null};
}

// Day zero is Thursday, so the Monday of week zero is day -3.
function weekIndex(day) {
  return Math.floor((day + 3) / 7);
}

export function activitySummary(rows, {today = localDateKey(), months = 6} = {}) {
  const todayDay = civilDay(today);
  if (!Number.isFinite(todayDay) || today.startsWith("0000") || dayKey(todayDay) !== today) {
    throw new Error("Today must be a valid YYYY-MM-DD date.");
  }
  if (months !== "all" && (!Number.isInteger(months) || months < 1 || months > maxDenseMonths)) {
    throw new Error("Choose a month range of 1–120 months or all.");
  }

  const lastMonth = monthIndex(today);
  const windowStart = months === "all" ? -Infinity : lastMonth - months + 1;
  const timeOfDay = Array.from({length: 24}, (_, hour) => ({hour, treatments: 0}));
  const allDays = new Set();
  const byMonth = new Map();
  let firstDay = Infinity;
  let firstMonth = Infinity;
  let futureCount = 0;
  let selectedCount = 0;

  for (const row of rows) {
    const stamp = row.finished_at_helmet_local;
    const date = stamp.slice(0, 10);
    if (date > today) {
      futureCount++;
      continue;
    }
    const day = civilDay(date);
    const month = monthIndex(date);
    allDays.add(day);
    firstDay = Math.min(firstDay, day);
    firstMonth = Math.min(firstMonth, month);
    if (month < windowStart) continue;
    timeOfDay[Number(stamp.slice(11, 13))].treatments++;
    selectedCount++;
    if (!byMonth.has(month)) byMonth.set(month, {treatments: 0, days: new Set()});
    const group = byMonth.get(month);
    group.treatments++;
    group.days.add(day);
  }

  // Do not chart zero days before the first recorded treatment. For very long
  // archives, avoid generating decades of empty months from a clock error.
  const startMonth = Math.max(firstMonth, windowStart);
  const monthCount = Math.max(0, lastMonth - startMonth + 1);
  const indices = monthCount <= maxDenseMonths
    ? Array.from({length: monthCount}, (_, offset) => startMonth + offset)
    : [...byMonth.keys()].sort((a, b) => a - b);
  const monthly = indices.map(index => {
    const month = monthKey(index);
    const group = byMonth.get(index);
    const startDay = Math.max(firstDay, civilDay(month + "-01"));
    const endDay = index === lastMonth ? todayDay : civilDay(monthKey(index + 1) + "-01") - 1;
    return {
      month,
      treatments: group?.treatments ?? 0,
      activeDays: group?.days.size ?? 0,
      observedDays: endDay - startDay + 1,
    };
  });

  const daily = countStreaks(allDays, todayDay);
  const weekly = countStreaks(new Set([...allDays].map(weekIndex)), weekIndex(todayDay));
  return {
    timeOfDay, monthly, selectedCount, futureCount,
    omittedEmptyMonths: monthCount - monthly.length,
    currentStreak: daily.current,
    longestStreak: daily.longest,
    streakThrough: daily.through === null ? null : dayKey(daily.through),
    currentWeekStreak: weekly.current,
    longestWeekStreak: weekly.longest,
    weekStreakThrough: weekly.through === null ? null : dayKey(weekly.through * 7 - 3),
  };
}
