import {
  heatTeamId,
  includePreseason,
  inferNbaSeasonYear,
  nbaSeasonYear,
  nbaSeasonYearExplicitFromEnv,
  timeZone,
} from "./config.js";
import {
  easternDateString,
  scheduleEntirelyBeforeToday,
  todayEasternDateString,
} from "./schedule-polls.js";

const HEAT_ID = heatTeamId();

export function scheduleUrlForYear(seasonYear) {
  return `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/${HEAT_ID}/schedule?season=${seasonYear}`;
}

export function scheduleUrl() {
  return scheduleUrlForYear(nbaSeasonYear());
}

export function scoreboardUrlForDate(yyyymmdd) {
  return `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=${yyyymmdd}`;
}

function seasonTypeId(event) {
  const st = event?.seasonType;
  if (typeof st === "number") {
    return st;
  }
  if (st && typeof st === "object") {
    if (typeof st.type === "number") {
      return st.type;
    }
    if (typeof st.id === "number") {
      return st.id;
    }
  }
  return null;
}

function isAllowedSeasonType(typeId) {
  if (typeId === 2 || typeId === 3) {
    return true;
  }
  if (includePreseason() && typeId === 1) {
    return true;
  }
  return false;
}

function opponentFromCompetition(competition) {
  const competitors = competition?.competitors || [];
  const heat = competitors.find((c) => String(c.team?.id) === HEAT_ID);
  const opp = competitors.find((c) => String(c.team?.id) !== HEAT_ID);
  if (!heat || !opp) {
    return null;
  }
  return {
    heat,
    opp,
    opponentAbbrev: opp.team?.abbreviation || opp.team?.displayName || "OPP",
    homeAway: heat.homeAway || "unknown",
  };
}

export function normalizeScheduleEvent(event) {
  const competition = event?.competitions?.[0];
  const matchup = opponentFromCompetition(competition);
  if (!matchup || !event?.id || !event?.date) {
    return null;
  }
  const typeId = seasonTypeId(event);
  if (typeId != null && !isAllowedSeasonType(typeId)) {
    return null;
  }
  const tipOffUtc = new Date(event.date);
  if (Number.isNaN(tipOffUtc.getTime())) {
    return null;
  }
  return {
    eventId: String(event.id),
    tipOffUtc: tipOffUtc.toISOString(),
    easternDate: easternDateString(tipOffUtc),
    opponentAbbrev: matchup.opponentAbbrev,
    homeAway: matchup.homeAway,
    seasonType: typeId,
    name: event.shortName || event.name || "",
  };
}

async function fetchSeasonScheduleForYear(seasonYear) {
  const sourceUrl = scheduleUrlForYear(seasonYear);
  const response = await fetch(sourceUrl, { headers: { Accept: "application/json" } });
  if (!response.ok) {
    throw new Error(`ESPN schedule HTTP ${response.status} for season=${seasonYear}`);
  }
  const json = await response.json();
  const games = [];
  for (const event of json?.events || []) {
    const g = normalizeScheduleEvent(event);
    if (g) {
      games.push(g);
    }
  }
  games.sort((a, b) => a.tipOffUtc.localeCompare(b.tipOffUtc));
  return {
    fetchedAt: new Date().toISOString(),
    seasonYear,
    seasonYearSource: nbaSeasonYearExplicitFromEnv() != null ? "env" : "inferred",
    sourceUrl,
    games,
  };
}

export async function fetchSeasonSchedule() {
  const today = todayEasternDateString();
  let seasonYear = nbaSeasonYear();
  let doc = await fetchSeasonScheduleForYear(seasonYear);

  if (scheduleEntirelyBeforeToday(doc.games, today)) {
    const candidates = new Set([seasonYear + 1, inferNbaSeasonYear()]);
    for (const altYear of candidates) {
      if (altYear === seasonYear) {
        continue;
      }
      const alt = await fetchSeasonScheduleForYear(altYear);
      if (alt.games.length && !scheduleEntirelyBeforeToday(alt.games, today)) {
        doc = {
          ...alt,
          seasonYearCorrectedFrom: seasonYear,
        };
        break;
      }
    }
  }

  return doc;
}

export function gamesOnEasternDate(scheduleDoc, easternDate) {
  return (scheduleDoc?.games || []).filter((g) => g.easternDate === easternDate);
}

export function nextGameAfter(scheduleDoc, now = new Date()) {
  const nowMs = now.getTime();
  return (scheduleDoc?.games || []).find((g) => new Date(g.tipOffUtc).getTime() > nowMs) || null;
}

function scoresFromCompetition(competition) {
  const matchup = opponentFromCompetition(competition);
  if (!matchup) {
    return null;
  }
  const heatScore = Number(matchup.heat.score);
  const oppScore = Number(matchup.opp.score);
  if (!Number.isFinite(heatScore) || !Number.isFinite(oppScore)) {
    return null;
  }
  const period = Number(competition?.status?.period ?? 0);
  const state = competition?.status?.type?.state || "";
  return {
    eventId: null,
    period,
    state,
    detail: competition?.status?.type?.detail || "",
    heatScore,
    oppScore,
    opponentAbbrev: matchup.opponentAbbrev,
  };
}

export function parseScoreboardHeatGame(event) {
  const competition = event?.competitions?.[0];
  const scores = scoresFromCompetition(competition);
  if (!scores) {
    return null;
  }
  return {
    ...scores,
    eventId: String(event.id),
    name: event.shortName || event.name || "",
  };
}

export async function fetchScoreboardHeatGames(yyyymmdd) {
  const url = scoreboardUrlForDate(yyyymmdd);
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  if (!response.ok) {
    throw new Error(`ESPN scoreboard HTTP ${response.status}`);
  }
  const json = await response.json();
  const games = [];
  for (const event of json?.events || []) {
    const hasHeat = event?.competitions?.[0]?.competitors?.some(
      (c) => String(c.team?.id) === HEAT_ID,
    );
    if (!hasHeat) {
      continue;
    }
    const parsed = parseScoreboardHeatGame(event);
    if (parsed) {
      games.push(parsed);
    }
  }
  return games;
}

export function tipOffLabel(isoUtc) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: timeZone(),
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  return fmt.format(new Date(isoUtc));
}