/** @type {import('./espn.js').fetchSeasonSchedule extends () => Promise<infer T> ? T : never | null} */
let seasonSchedule = null;

/** @type {string[]} */
let notifiedEventIds = [];

/** @type {object | null} */
let lastPollResult = null;

/** @type {string | null} */
let lastScheduleRefreshEastern = null;

/** @type {string | null} */
let lastError = null;

export function getRuntimeState() {
  return {
    seasonSchedule,
    notifiedEventIds,
    lastPollResult,
    lastScheduleRefreshEastern,
    lastError,
  };
}

export function setSeasonSchedule(doc) {
  seasonSchedule = doc;
}

export function setNotifiedEventIds(ids) {
  notifiedEventIds = [...ids];
}

export function setLastPollResult(result) {
  lastPollResult = { ...result, at: new Date().toISOString() };
}

export function setLastScheduleRefreshEastern(date) {
  lastScheduleRefreshEastern = date;
}

export function setLastError(err) {
  lastError = err ? String(err) : null;
}