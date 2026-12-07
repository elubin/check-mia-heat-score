const HEAT_TEAM_ID = "14";

export function heatTeamId() {
  return HEAT_TEAM_ID;
}

export function timeZone() {
  return String(process.env.TZ || "America/New_York").trim() || "America/New_York";
}

/** ESPN `season` param = end-year of the NBA season (e.g. 2027 for 2026–27). */
export function inferNbaSeasonYear(now = new Date()) {
  const tz = timeZone();
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "numeric",
  }).formatToParts(now);
  const year = Number(parts.find((p) => p.type === "year")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value);
  if (!Number.isFinite(year) || !Number.isFinite(month)) {
    return 2027;
  }
  return month >= 10 ? year + 1 : year;
}

export function nbaSeasonYearExplicitFromEnv() {
  const raw = String(process.env.NBA_SEASON_YEAR || "").trim();
  if (!raw) {
    return null;
  }
  const n = Number(raw);
  return Number.isFinite(n) ? Math.floor(n) : null;
}

export function nbaSeasonYear() {
  const explicit = nbaSeasonYearExplicitFromEnv();
  if (explicit != null) {
    return explicit;
  }
  return inferNbaSeasonYear();
}

export function checkStartAfterMin() {
  return envInt("CHECK_START_AFTER_MIN", 60);
}

export function checkEndAfterMin() {
  return envInt("CHECK_END_AFTER_MIN", 90);
}

export function pollIntervalMin() {
  return envInt("POLL_INTERVAL_MIN", 10);
}

export function includePreseason() {
  return envFlag("INCLUDE_PRESEASON", false);
}

export function dataDir() {
  return String(process.env.DATA_DIR || "/app/data").trim() || "/app/data";
}

function envInt(name, fallback) {
  const n = Number(process.env[name] ?? String(fallback));
  return Number.isFinite(n) ? Math.floor(n) : fallback;
}

function envFlag(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === null || raw === "") {
    return fallback;
  }
  const v = String(raw).trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes";
}