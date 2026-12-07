import { fileURLToPath } from "node:url";
import {
  fetchScoreboardHeatGames,
  fetchSeasonSchedule,
  gamesOnEasternDate,
  tipOffLabel,
} from "./espn.js";
import { evaluateGameAlert, formatAlertMessage } from "./evaluate.js";
import { log, logSection } from "./logger.js";
import { computePollTimes, todayEasternDateString, yyyymmddEastern } from "./schedule-polls.js";
import { sendSmsWithRetries } from "./sms.js";
import {
  loadNotifiedIds,
  loadSeasonScheduleFromDisk,
  markNotified,
  saveSeasonSchedule,
} from "./state.js";
import {
  getRuntimeState,
  setLastError,
  setLastPollResult,
  setLastScheduleRefreshEastern,
  setNotifiedEventIds,
  setSeasonSchedule,
} from "./runtime-state.js";
import { startWebServer } from "./web.js";

const TICK_MS = 10_000;

/** @type {Set<string>} */
const executedPollKeys = new Set();

function requireApiKey() {
  const key = String(process.env.SMS_PING_API_KEY || "").trim();
  if (!key) {
    throw new Error("Set SMS_PING_API_KEY in the environment.");
  }
}

async function refreshScheduleIfNeeded(force = false) {
  const today = todayEasternDateString();
  const state = getRuntimeState();
  if (!force && state.lastScheduleRefreshEastern === today && state.seasonSchedule) {
    return state.seasonSchedule;
  }

  logSection("Refreshing Heat season schedule");
  try {
    const doc = await fetchSeasonSchedule();
    await saveSeasonSchedule(doc);
    setSeasonSchedule(doc);
    setLastScheduleRefreshEastern(today);
    setLastError(null);
    if (doc.seasonYearCorrectedFrom) {
      log(
        `ESPN season corrected ${doc.seasonYearCorrectedFrom} → ${doc.seasonYear} (stale schedule).`,
      );
    }
    log(`Loaded ${doc.games.length} games for ESPN season year ${doc.seasonYear}.`);
    return doc;
  } catch (error) {
    setLastError(error.message || String(error));
    log(`Schedule refresh failed: ${error.message || error}`);
    if (state.seasonSchedule) {
      return state.seasonSchedule;
    }
    throw error;
  }
}

async function runPollForGame(scheduledGame, notifiedIds) {
  const ymd = yyyymmddEastern(new Date(scheduledGame.tipOffUtc));
  logSection(`Poll ${scheduledGame.eventId} (${scheduledGame.name || scheduledGame.opponentAbbrev})`);

  let scoreGames;
  try {
    scoreGames = await fetchScoreboardHeatGames(ymd);
  } catch (error) {
    const result = {
      eventId: scheduledGame.eventId,
      ok: false,
      stage: "scoreboard",
      error: error.message || String(error),
    };
    setLastPollResult(result);
    log(`Scoreboard fetch failed: ${result.error}`);
    return { notifiedIds, sent: false };
  }

  const live =
    scoreGames.find((g) => g.eventId === scheduledGame.eventId) || scoreGames[0];
  if (!live) {
    const result = {
      eventId: scheduledGame.eventId,
      ok: true,
      stage: "no_scoreboard_game",
    };
    setLastPollResult(result);
    log("No Heat game on scoreboard yet.");
    return { notifiedIds, sent: false };
  }

  const alreadyNotified = notifiedIds.includes(String(live.eventId));
  const evaluation = evaluateGameAlert({
    period: live.period,
    heatScore: live.heatScore,
    oppScore: live.oppScore,
    alreadyNotified,
  });

  const result = {
    eventId: live.eventId,
    ok: true,
    stage: "evaluated",
    period: live.period,
    state: live.state,
    detail: live.detail,
    heatScore: live.heatScore,
    oppScore: live.oppScore,
    opponentAbbrev: live.opponentAbbrev,
    evaluation,
  };
  setLastPollResult(result);

  log(
    `Score MIA ${live.heatScore} vs ${live.opponentAbbrev} ${live.oppScore} | period=${live.period} | ${evaluation.reason}`,
  );

  if (!evaluation.alert) {
    return { notifiedIds, sent: false };
  }

  const message = formatAlertMessage({
    opponentAbbrev: live.opponentAbbrev,
    heatScore: live.heatScore,
    oppScore: live.oppScore,
    deficit: evaluation.deficit,
  });

  const sms = await sendSmsWithRetries(message, { log });
  if (!sms.ok) {
    setLastPollResult({ ...result, smsFailed: true, smsError: sms.last?.error });
    return { notifiedIds, sent: false };
  }

  const updated = await markNotified(live.eventId, notifiedIds);
  setNotifiedEventIds(updated);
  setLastPollResult({ ...result, smsSent: true, message });
  log(`Alert SMS sent for event ${live.eventId}.`);
  return { notifiedIds: updated, sent: true };
}

async function tick(notifiedIds) {
  const schedule = await refreshScheduleIfNeeded(false);
  const today = todayEasternDateString();
  const todaysGames = gamesOnEasternDate(schedule, today);
  if (todaysGames.length === 0) {
    return notifiedIds;
  }

  const nowMs = Date.now();
  let ids = notifiedIds;

  for (const game of todaysGames) {
    const tip = new Date(game.tipOffUtc);
    const polls = computePollTimes(tip);
    for (const slot of polls) {
      if (nowMs < slot.pollAtMs) {
        continue;
      }
      const key = `${game.eventId}:${slot.pollAtMs}`;
      if (executedPollKeys.has(key)) {
        continue;
      }
      executedPollKeys.add(key);
      const outcome = await runPollForGame(game, ids);
      ids = outcome.notifiedIds;
    }
  }

  return ids;
}

async function main() {
  requireApiKey();
  logSection("Miami Heat Q3 close-game alerts");

  let notifiedIds = await loadNotifiedIds();
  setNotifiedEventIds(notifiedIds);

  const cached = await loadSeasonScheduleFromDisk();
  if (cached) {
    setSeasonSchedule(cached);
    log(`Loaded ${cached.games.length} games from disk cache (season ${cached.seasonYear}).`);
  }

  try {
    await refreshScheduleIfNeeded(true);
  } catch (error) {
    log(`Initial schedule load failed: ${error.message || error}`);
  }

  const schedule = getRuntimeState().seasonSchedule;
  if (schedule) {
    const today = todayEasternDateString();
    const todays = gamesOnEasternDate(schedule, today);
    if (todays.length) {
      for (const g of todays) {
        const polls = computePollTimes(new Date(g.tipOffUtc));
        log(
          `Game today: ${g.name || g.opponentAbbrev} tip ${tipOffLabel(g.tipOffUtc)} | polls: ${polls.map((p) => p.labelLocal).join(", ")}`,
        );
      }
    } else {
      log(`No Heat game today (${today}).`);
    }
  }

  startWebServer();

  log(`Polling tick every ${TICK_MS / 1000}s (game-day Q3 window only).`);

  for (;;) {
    try {
      notifiedIds = await tick(notifiedIds);
      setNotifiedEventIds(notifiedIds);
      setLastError(null);
    } catch (error) {
      setLastError(error.message || String(error));
      log(`Tick error: ${error.message || error}`);
    }
    await new Promise((r) => setTimeout(r, TICK_MS));
  }
}

const isDirectRun = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isDirectRun) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}