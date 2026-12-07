/**
 * @returns {{ alert: boolean, reason: string, deficit?: number }}
 */
export function evaluateGameAlert({ period, heatScore, oppScore, alreadyNotified }) {
  if (alreadyNotified) {
    return { alert: false, reason: "already_notified" };
  }
  if (period !== 3) {
    return { alert: false, reason: `not_q3 (period=${period})` };
  }
  if (heatScore >= oppScore) {
    return { alert: false, reason: heatScore === oppScore ? "tied" : "ahead" };
  }
  const deficit = oppScore - heatScore;
  if (deficit < 1 || deficit > 10) {
    return { alert: false, reason: `deficit_out_of_range (${deficit})`, deficit };
  }
  return { alert: true, reason: "close_game_q3", deficit };
}

export function formatAlertMessage({ opponentAbbrev, heatScore, oppScore, deficit }) {
  return `Heat down ${deficit} vs ${opponentAbbrev} (${oppScore}-${heatScore}) Q3 — close game.`;
}

/** Fixed fake score for UI test SMS (includes SAMPLE). */
export function formatSampleAlertMessage() {
  const base = formatAlertMessage({
    opponentAbbrev: "BOS",
    heatScore: 87,
    oppScore: 94,
    deficit: 7,
  });
  return `SAMPLE: ${base}`;
}