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

export function yyyymmddEastern(dateUtc = new Date()) {
  return todayEasternDateString(dateUtc).replace(/-/g, "");
}