import { gamesOnEasternDate, fetchScoreboardHeatGames } from "./espn.js";
import { evaluateGameAlert, formatAlertMessage } from "./evaluate.js";
import { todayEasternDateString, yyyymmddEastern } from "./schedule-polls.js";
import { getRuntimeState } from "./runtime-state.js";

export async function dryRunEvaluate() {
  const schedule = getRuntimeState().seasonSchedule;
  if (!schedule) {
    throw new Error("Season schedule not loaded yet.");
  }
  const today = todayEasternDateString();
  const todaysGames = gamesOnEasternDate(schedule, today);
  const ymd = yyyymmddEastern();
  const scoreGames = await fetchScoreboardHeatGames(ymd);
  const notifiedIds = getRuntimeState().notifiedEventIds;

  return todaysGames.map((g) => {
    const live = scoreGames.find((s) => s.eventId === g.eventId);
    if (!live) {
      return { scheduled: g, live: null, evaluation: { alert: false, reason: "no_live_data" } };
    }
    const evaluation = evaluateGameAlert({
      period: live.period,
      heatScore: live.heatScore,
      oppScore: live.oppScore,
      alreadyNotified: notifiedIds.includes(live.eventId),
    });
    return {
      scheduled: g,
      live,
      evaluation,
      wouldMessage: evaluation.alert
        ? formatAlertMessage({
            opponentAbbrev: live.opponentAbbrev,
            heatScore: live.heatScore,
            oppScore: live.oppScore,
            deficit: evaluation.deficit,
          })
        : null,
    };
  });
}