Miami Heat Q3 close-game SMS (Docker on OpenMediaVault)

On Heat game days only, polls ESPN during the third-quarter window (default: 60–90 minutes
after scheduled tip-off, every 10 minutes). If Miami trails by 1–10 in Q3, sends one SMS
per game via Boca Tennis Ladder:

  POST https://www.bocatennisladder.com/api/sms/ping
  Header: X-Sms-Ping-Key (from .env SMS_PING_API_KEY)
  Body: { "message": "Heat down 7 vs IND (82-75) Q3 — close game." }

Azure (TennisLadder): SmsPing__ApiKey matches SMS_PING_API_KEY (same as text-eric-google-quarterly).

Web UI: http://<NAS-IP>:8892/
  Season schedule table, today’s poll times, dry-run (no SMS), “Send sample score text” test button.

NBA_SEASON_YEAR: optional; defaults from Eastern date (e.g. Dec 2026 → season 2027 on ESPN).

Data volume (./data or NAS data folder):
  season-schedule-<ESPN-season-year>.json  — e.g. season-schedule-2027.json (refreshed daily; old years kept)
  notified.json         — event ids that already received an alert

Local:
  1. Copy .env.example to .env and set SMS_PING_API_KEY
  2. docker compose build && docker compose up -d
  3. Open http://localhost:8892/

OMV:
  1. Network-Share/check-mia-heat-score/.env and .../data/
  2. Services → Compose → docker-compose.omv.yml (edit UUID/paths if needed)
  3. Image: ghcr.io/elubin/check-mia-heat-score:latest (linux/arm64 from GitHub Actions)

Do not port-forward 8892 to the internet; LAN only.