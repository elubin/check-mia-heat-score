import {
  checkEndAfterMin,
  checkStartAfterMin,
  pollIntervalMin,
  timeZone,
} from "./config.js";

/**
 * @param {Date} tipOffUtc
 * @returns {{ pollAtUtc: Date, labelLocal: string }[]}
 */
export function computePollTimes(tipOffUtc) {
  const startMs = tipOffUtc.getTime() + checkStartAfterMin() * 60_000;
  const endMs = tipOffUtc.getTime() + checkEndAfterMin() * 60_000;
  const stepMs = pollIntervalMin() * 60_000;
  const tz = timeZone();
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

  const out = [];
  for (let t = startMs; t <= endMs; t += stepMs) {
    const pollAtUtc = new Date(t);
    out.push({
      pollAtUtc,
      pollAtMs: t,
      labelLocal: fmt.format(pollAtUtc),
    });
  }
  return out;
}

export function easternDateString(dateUtc) {
  const tz = timeZone();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(dateUtc);
  const y = parts.find((p) => p.type === "year")?.value;
  const m = parts.find((p) => p.type === "month")?.value;
  const d = parts.find((p) => p.type === "day")?.value;
  return `${y}-${m}-${d}`;
}

export function todayEasternDateString(now = new Date()) {
  return easternDateString(now);
}

/** Shift YYYY-MM-DD by calendar days (UTC math on date-only values). */
export function addDaysToEasternDate(yyyyMmDd, days) {
  const [y, m, d] = yyyyMmDd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/** True if every game ended more than graceDays before today (wrong ESPN season year). */
export function scheduleEntirelyBeforeToday(games, today, graceDays = 14) {
  if (!games?.length) {
    return false;
  }
  const cutoff = addDaysToEasternDate(today, -graceDays);
  let maxDate = games[0].easternDate;
  for (const g of games) {
    if (g.easternDate > maxDate) {
      maxDate = g.easternDate;
    }
  }
  return maxDate < cutoff;
}

export function yyyymmddEastern(dateUtc = new Date()) {
  return todayEasternDateString(dateUtc).replace(/-/g, "");
}