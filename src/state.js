import fs from "node:fs/promises";
import path from "node:path";
import { dataDir, nbaSeasonYear } from "./config.js";
import { scheduleEntirelyBeforeToday, todayEasternDateString } from "./schedule-polls.js";

const LEGACY_SCHEDULE_FILE = "season-schedule.json";

function notifiedPath() {
  return path.join(dataDir(), "notified.json");
}

export function seasonScheduleFileName(seasonYear) {
  return `season-schedule-${seasonYear}.json`;
}

export function seasonSchedulePathForYear(seasonYear) {
  return path.join(dataDir(), seasonScheduleFileName(seasonYear));
}

async function ensureDataDir() {
  await fs.mkdir(dataDir(), { recursive: true });
}

function validateScheduleDoc(data, expectedYear) {
  if (Number(data?.seasonYear) !== expectedYear) {
    return null;
  }
  if (!Array.isArray(data?.games)) {
    return null;
  }
  if (scheduleEntirelyBeforeToday(data.games, todayEasternDateString())) {
    return null;
  }
  return data;
}

async function tryLoadScheduleFile(filePath, expectedYear) {
  try {
    const text = await fs.readFile(filePath, "utf8");
    const data = JSON.parse(text);
    return validateScheduleDoc(data, expectedYear);
  } catch {
    return null;
  }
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
  const year = nbaSeasonYear();
  const candidates = [
    seasonSchedulePathForYear(year),
    path.join(dataDir(), LEGACY_SCHEDULE_FILE),
  ];

  for (const filePath of candidates) {
    const data = await tryLoadScheduleFile(filePath, year);
    if (data) {
      return data;
    }
  }
  return null;
}

export async function saveSeasonSchedule(scheduleDoc) {
  await ensureDataDir();
  const year = Number(scheduleDoc?.seasonYear) || nbaSeasonYear();
  const filePath = seasonSchedulePathForYear(year);
  await fs.writeFile(filePath, `${JSON.stringify(scheduleDoc, null, 2)}\n`, "utf8");
}