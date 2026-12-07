import {
  evaluateGameAlert,
  formatAlertMessage,
  formatSampleAlertMessage,
} from "../src/evaluate.js";
import { normalizeScheduleEvent, parseScoreboardHeatGame } from "../src/espn.js";
import {
  computePollTimes,
  scheduleEntirelyBeforeToday,
  todayEasternDateString,
} from "../src/schedule-polls.js";

function assert(cond, msg) {
  if (!cond) {
    throw new Error(msg);
  }
}

const cases = [
  { period: 3, heat: 75, opp: 82, notified: false, alert: true, deficit: 7 },
  { period: 3, heat: 80, opp: 81, notified: false, alert: true, deficit: 1 },
  { period: 3, heat: 70, opp: 80, notified: false, alert: true, deficit: 10 },
  { period: 3, heat: 70, opp: 81, notified: false, alert: false },
  { period: 3, heat: 80, opp: 80, notified: false, alert: false },
  { period: 3, heat: 90, opp: 80, notified: false, alert: false },
  { period: 2, heat: 70, opp: 80, notified: false, alert: false },
  { period: 4, heat: 70, opp: 80, notified: false, alert: false },
  { period: 3, heat: 75, opp: 82, notified: true, alert: false },
];

for (const c of cases) {
  const r = evaluateGameAlert({
    period: c.period,
    heatScore: c.heat,
    oppScore: c.opp,
    alreadyNotified: c.notified,
  });
  assert(r.alert === c.alert, `case ${JSON.stringify(c)} got ${JSON.stringify(r)}`);
  if (c.deficit) {
    assert(r.deficit === c.deficit, `deficit mismatch for ${JSON.stringify(c)}`);
  }
}

const msg = formatAlertMessage({
  opponentAbbrev: "IND",
  heatScore: 75,
  oppScore: 82,
  deficit: 7,
});
assert(msg.includes("down 7"), msg);
const sample = formatSampleAlertMessage();
assert(sample.startsWith("SAMPLE:") && sample.includes("BOS"), sample);

const tip = new Date("2026-12-07T00:00:00.000Z");
const polls = computePollTimes(tip);
assert(polls.length === 4, `expected 4 polls, got ${polls.length}`);

const mockEvent = {
  id: "401937103",
  date: "2026-12-08T00:00:00.000Z",
  shortName: "MIA @ IND",
  seasonType: { type: 2 },
  competitions: [
    {
      competitors: [
        { homeAway: "home", team: { id: "11", abbreviation: "IND" }, score: "82" },
        { homeAway: "away", team: { id: "14", abbreviation: "MIA" }, score: "75" },
      ],
      status: { period: 3, type: { state: "in", detail: "3rd Qtr" } },
    },
  ],
};

const norm = normalizeScheduleEvent(mockEvent);
assert(norm?.eventId === "401937103", "normalize schedule");
assert(norm?.opponentAbbrev === "IND", "opponent");

const live = parseScoreboardHeatGame(mockEvent);
assert(live?.period === 3 && live.heatScore === 75, "parse scoreboard");

const evalLive = evaluateGameAlert({
  period: live.period,
  heatScore: live.heatScore,
  oppScore: live.oppScore,
  alreadyNotified: false,
});
assert(evalLive.alert, "mock game should alert");

assert(todayEasternDateString().match(/^\d{4}-\d{2}-\d{2}$/), "eastern date format");

const stale = [{ easternDate: "2025-10-22" }, { easternDate: "2026-04-10" }];
assert(
  scheduleEntirelyBeforeToday(stale, "2026-12-07"),
  "Oct–Apr schedule should be stale in Dec 2026",
);

console.log("smoke ok", { polls: polls.length, easternToday: todayEasternDateString() });