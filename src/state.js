import fs from "node:fs/promises";
import path from "node:path";
import { dataDir, nbaSeasonYear } from "./config.js";
import { scheduleEntirelyBeforeToday, todayEasternDateString } from "./schedule-polls.js";

function notifiedPath() {
  return path.join(dataDir(), "notified.json");
}

function seasonSchedulePath() {
  return path.join(dataDir(), "season-schedule.json");
}

async function ensureDataDir() {
  await fs.mkdir(dataDir(), { recursive: true });
}

export async function loadNotifiedIds() {
  try {
    const text = await fs.readFile(notifiedPath(), "utf8");
    const data = JSON.parse(text);
    const ids = data?.notifiedEventIds;
    return Array.isArray(ids) ? ids.map(String) : [];
  } catch {
    return [];
  }
}

export async function saveNotifiedIds(ids) {
  await ensureDataDir();
  const unique = [...new Set(ids.map(String))];
  const payload = { notifiedEventIds: unique, updatedAt: new Date().toISOString() };
  await fs.writeFile(notifiedPath(), `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  return unique;
}

export async function markNotified(eventId, existingIds) {
  const id = String(eventId);
  if (existingIds.includes(id)) {
    return existingIds;
  }
  return saveNotifiedIds([...existingIds, id]);
}

export async function loadSeasonScheduleFromDisk() {
  try {
    const text = await fs.readFile(seasonSchedulePath(), "utf8");
    const data = JSON.parse(text);
    if (Number(data?.seasonYear) !== nbaSeasonYear()) {
      return null;
    }
    if (!Array.isArray(data?.games)) {
      return null;
    }
    if (scheduleEntirelyBeforeToday(data.games, todayEasternDateString())) {
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

export async function saveSeasonSchedule(scheduleDoc) {
  await ensureDataDir();
  await fs.writeFile(seasonSchedulePath(), `${JSON.stringify(scheduleDoc, null, 2)}\n`, "utf8");
}