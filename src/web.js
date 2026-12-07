import http from "node:http";
import { gamesOnEasternDate, nextGameAfter, tipOffLabel } from "./espn.js";
import { dryRunEvaluate } from "./dry-run.js";
import { formatSampleAlertMessage } from "./evaluate.js";
import { log } from "./logger.js";
import { computePollTimes, todayEasternDateString } from "./schedule-polls.js";
import { getRuntimeState } from "./runtime-state.js";
import { nbaSeasonYear, timeZone } from "./config.js";
import { seasonScheduleFileName } from "./state.js";
import { sendSmsOnce } from "./sms.js";

function webEnabled() {
  const v = String(process.env.WEB_UI_ENABLED ?? "1").trim().toLowerCase();
  return v !== "0" && v !== "false" && v !== "no";
}

function webPort() {
  const n = Number(process.env.WEB_PORT || "8892");
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 8892;
}

function json(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(data));
}

function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildScheduleRows(schedule, notifiedSet, today) {
  const games = (schedule?.games || []).filter((g) => g.easternDate >= today);
  return games.map((g) => ({
    eventId: g.eventId,
    easternDate: g.easternDate,
    tipOffLocal: tipOffLabel(g.tipOffUtc),
    name: g.name || `MIA vs ${g.opponentAbbrev}`,
    opponentAbbrev: g.opponentAbbrev,
    homeAway: g.homeAway,
    notified: notifiedSet.has(String(g.eventId)),
  }));
}

function statusPayload() {
  const state = getRuntimeState();
  const today = todayEasternDateString();
  const schedule = state.seasonSchedule;
  const notifiedSet = new Set(state.notifiedEventIds.map(String));
  const todaysGames = schedule ? gamesOnEasternDate(schedule, today) : [];
  const next = schedule ? nextGameAfter(schedule) : null;

  const upcomingSchedule = buildScheduleRows(schedule, notifiedSet, today);

  const gamesTodayDetail = todaysGames.map((g) => {
    const polls = computePollTimes(new Date(g.tipOffUtc));
    return {
      eventId: g.eventId,
      name: g.name,
      opponentAbbrev: g.opponentAbbrev,
      tipOffUtc: g.tipOffUtc,
      tipOffLocal: tipOffLabel(g.tipOffUtc),
      pollTimesLocal: polls.map((p) => p.labelLocal),
    };
  });

  return {
    timeZone: timeZone(),
    nbaSeasonYear: nbaSeasonYear(),
    todayEastern: today,
    seasonGameCount: schedule?.games?.length ?? 0,
    seasonYearCorrectedFrom: schedule?.seasonYearCorrectedFrom ?? null,
    seasonYearSource: schedule?.seasonYearSource ?? null,
    scheduleSourceUrl: schedule?.sourceUrl ?? null,
    scheduleFileName: seasonScheduleFileName(schedule?.seasonYear ?? nbaSeasonYear()),
    scheduleFetchedAt: schedule?.fetchedAt ?? null,
    lastScheduleRefreshEastern: state.lastScheduleRefreshEastern,
    notifiedEventIds: state.notifiedEventIds,
    lastPollResult: state.lastPollResult,
    lastError: state.lastError,
    sampleMessage: formatSampleAlertMessage(),
    gamesToday: gamesTodayDetail,
    schedule: upcomingSchedule,
    upcomingGameCount: upcomingSchedule.length,
    nextGame: next
      ? {
          eventId: next.eventId,
          name: next.name,
          opponentAbbrev: next.opponentAbbrev,
          tipOffLocal: tipOffLabel(next.tipOffUtc),
          easternDate: next.easternDate,
        }
      : null,
  };
}

function renderScheduleTable(rows, today) {
  if (!rows.length) {
    return "<p class=\"muted\">No upcoming games on the loaded schedule (today and later).</p>";
  }
  const body = rows
    .map((g) => {
      const todayMark = g.easternDate === today ? " class=\"today\"" : "";
      return `<tr${todayMark}>
        <td>${escapeHtml(g.easternDate)}</td>
        <td>${escapeHtml(g.tipOffLocal)}</td>
        <td>${escapeHtml(g.name)}</td>
        <td>${escapeHtml(g.homeAway)}</td>
        <td>${g.notified ? "yes" : ""}</td>
      </tr>`;
    })
    .join("");
  return `<div class="schedule-table-wrap"><table>
    <thead><tr><th>Date</th><th>Tip (ET)</th><th>Matchup</th><th>MIA</th><th>Texted</th></tr></thead>
    <tbody>${body}</tbody>
  </table></div>`;
}

function renderHtml(payload) {
  const gamesToday =
    payload.gamesToday.length === 0
      ? "<p class=\"muted\">No Heat game today.</p>"
      : `<ul class="today-list">${payload.gamesToday
          .map(
            (g) =>
              `<li><strong>${escapeHtml(g.name || g.opponentAbbrev)}</strong>
                <span class="muted">tip ${escapeHtml(g.tipOffLocal)}</span>
                <br />Q3 polls: ${escapeHtml(g.pollTimesLocal.join(", "))}</li>`,
          )
          .join("")}</ul>`;

  const nextLine = payload.nextGame
    ? `Next: <strong>${escapeHtml(payload.nextGame.name)}</strong> — ${escapeHtml(payload.nextGame.tipOffLocal)} (${escapeHtml(payload.nextGame.easternDate)})`
    : "No upcoming games on the loaded schedule.";

  const notified = payload.notifiedEventIds?.length
    ? payload.notifiedEventIds.map(escapeHtml).join(", ")
    : "none";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Heat Q3 alerts</title>
  <style>
    :root { --bg: #0f1419; --card: #1a222c; --text: #e8ecf1; --muted: #8b9aab; --accent: #98002e; --accent2: #f9a01b; --today: rgba(249, 160, 27, 0.12); }
    * { box-sizing: border-box; }
    body { font-family: "Segoe UI", system-ui, sans-serif; margin: 0; background: var(--bg); color: var(--text); line-height: 1.5; }
    .wrap { max-width: 56rem; margin: 0 auto; padding: 1.25rem 1rem 2.5rem; }
    header { border-bottom: 3px solid var(--accent); padding-bottom: 1rem; margin-bottom: 1.25rem; }
    h1 { font-size: 1.5rem; margin: 0 0 0.35rem; font-weight: 700; }
    .sub { color: var(--muted); font-size: 0.95rem; }
    .card { background: var(--card); border-radius: 10px; padding: 1rem 1.1rem; margin-bottom: 1rem; }
    h2 { font-size: 1.05rem; margin: 0 0 0.65rem; color: var(--accent2); }
    .muted { color: var(--muted); }
    .today-list { margin: 0; padding-left: 1.2rem; }
    .today-list li { margin-bottom: 0.5rem; }
    .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; margin: 0.75rem 0; }
    button {
      border: none; border-radius: 8px; padding: 0.55rem 1rem; font-size: 0.95rem; cursor: pointer;
      background: var(--accent); color: #fff; font-weight: 600;
    }
    button.secondary { background: #2d3a4a; color: var(--text); font-weight: 500; }
    button:disabled { opacity: 0.55; cursor: wait; }
    .sample-preview { font-size: 0.9rem; background: #111820; padding: 0.65rem 0.75rem; border-radius: 6px; margin-top: 0.5rem; }
    .schedule-table-wrap { display: block; overflow-x: auto; max-height: 22rem; overflow-y: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
    th, td { text-align: left; padding: 0.4rem 0.5rem; border-bottom: 1px solid #2a3544; }
    th { position: sticky; top: 0; background: var(--card); color: var(--muted); font-weight: 600; }
    tr.today { background: var(--today); }
    #toast { min-height: 1.25rem; font-size: 0.9rem; margin-top: 0.5rem; }
    #toast.ok { color: #6dd58c; }
    #toast.err { color: #f07178; }
    details pre { background: #111820; padding: 0.75rem; overflow: auto; font-size: 0.78rem; border-radius: 6px; }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <h1>Miami Heat · Q3 close-game SMS</h1>
      <p class="sub">${escapeHtml(payload.timeZone)} · ESPN season=${escapeHtml(String(payload.nbaSeasonYear))}${payload.seasonYearCorrectedFrom ? ` (corrected from ${escapeHtml(String(payload.seasonYearCorrectedFrom))})` : ""} · ${escapeHtml(String(payload.seasonGameCount))} games · today ${escapeHtml(payload.todayEastern)}</p>
    </header>

    <section class="card">
      <h2>Today</h2>
      ${gamesToday}
      <p class="muted">${nextLine}</p>
      <p class="muted">Already texted this season: ${notified}</p>
    </section>

    <section class="card">
      <h2>Test SMS</h2>
      <p class="muted">Sends one real text via bocatennisladder <code>/api/sms/ping</code> (not a dry-run).</p>
      <p class="sample-preview">${escapeHtml(payload.sampleMessage)}</p>
      <div class="actions">
        <button type="button" id="testSms">Send sample score text</button>
        <button type="button" class="secondary" id="dryRun">Dry-run (live ESPN, no SMS)</button>
        <button type="button" class="secondary" id="refresh">Refresh</button>
      </div>
      <div id="toast"></div>
    </section>

    <section class="card">
      <h2>Upcoming schedule</h2>
      <p class="muted">Today ${escapeHtml(payload.todayEastern)} and later · ${escapeHtml(String(payload.upcomingGameCount))} games · from <code>${escapeHtml(payload.scheduleFileName)}</code>${payload.scheduleFetchedAt ? ` · updated ${escapeHtml(payload.scheduleFetchedAt)}` : ""}</p>
      ${renderScheduleTable(payload.schedule, payload.todayEastern)}
    </section>

    <details>
      <summary class="muted">Raw status JSON</summary>
      <pre id="out">${escapeHtml(JSON.stringify(payload, null, 2))}</pre>
    </details>
  </div>
  <script>
    const toast = document.getElementById('toast');
    const out = document.getElementById('out');
    function setToast(text, ok) {
      toast.textContent = text;
      toast.className = ok ? 'ok' : 'err';
    }
    async function loadStatus() {
      const r = await fetch('/api/status');
      const data = await r.json();
      out.textContent = JSON.stringify(data, null, 2);
      return data;
    }
    document.getElementById('refresh').onclick = () => location.reload();
    document.getElementById('dryRun').onclick = async () => {
      setToast('Running dry-run…', true);
      const r = await fetch('/api/dry-run', { method: 'POST' });
      const data = await r.json();
      out.textContent = JSON.stringify(data, null, 2);
      setToast(data.ok ? 'Dry-run complete.' : (data.error || 'Dry-run failed'), !!data.ok);
    };
    document.getElementById('testSms').onclick = async () => {
      const btn = document.getElementById('testSms');
      btn.disabled = true;
      setToast('Sending sample SMS…', true);
      try {
        const r = await fetch('/api/test-sms', { method: 'POST' });
        const data = await r.json();
        out.textContent = JSON.stringify(data, null, 2);
        setToast(data.ok ? 'Sample text sent.' : (data.error || 'Send failed'), !!data.ok);
      } finally {
        btn.disabled = false;
      }
    };
  </script>
</body>
</html>`;
}

export async function sendSampleTestSms() {
  const message = formatSampleAlertMessage();
  const result = await sendSmsOnce(message);
  return { message, ...result };
}

export function startWebServer() {
  if (!webEnabled()) {
    log("Web UI disabled (WEB_UI_ENABLED).");
    return;
  }

  const port = webPort();
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", `http://127.0.0.1:${port}`);

    if (url.pathname === "/api/status" && req.method === "GET") {
      json(res, 200, statusPayload());
      return;
    }

    if (url.pathname === "/api/dry-run" && req.method === "POST") {
      try {
        const data = await dryRunEvaluate();
        json(res, 200, { ok: true, today: todayEasternDateString(), games: data });
      } catch (error) {
        json(res, 500, { ok: false, error: error.message || String(error) });
      }
      return;
    }

    if (url.pathname === "/api/test-sms" && req.method === "POST") {
      log("Web UI: sample test SMS requested");
      try {
        const data = await sendSampleTestSms();
        json(res, data.ok ? 200 : 502, { ok: data.ok, message: data.message, ...data });
      } catch (error) {
        json(res, 500, { ok: false, error: error.message || String(error) });
      }
      return;
    }

    if (url.pathname === "/" && req.method === "GET") {
      const payload = statusPayload();
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(renderHtml(payload));
      return;
    }

    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not found");
  });

  server.listen(port, () => {
    log(`Web UI http://0.0.0.0:${port}/`);
  });
}