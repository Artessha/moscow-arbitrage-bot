# Scanner runtime and VPS deployment

## Runtime model

- Bank adapters are called only by the refresh operation, not on every user read.
- `GET /api/scanner/scan?capital=600000` serves the latest snapshot and recalculates routes for the requested capital.
- `POST /api/scanner/refresh` refreshes all official providers. It requires `Authorization: Bearer $SCANNER_REFRESH_SECRET`.
- `GET /api/scanner/status` reports snapshot age, counts and refresh interval.
- The API also refreshes stale snapshots in the background while returning the last known snapshot immediately.
- Refreshes are deduplicated within one Node.js process.
- When Supabase service-role credentials are configured, the latest snapshot is persisted in `scanner_snapshots`; otherwise the cache is process-local and is lost on restart.

## Environment

Copy `.env.example` to `.env` and configure:
- `NEXT_PUBLIC_SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (server-side only; never expose as NEXT_PUBLIC)
- `SCANNER_REFRESH_SECRET` (long random secret)
- `SCANNER_REFRESH_INTERVAL_MS=300000`
- `TELEGRAM_BOT_TOKEN` (if the Telegram bot process is enabled)

Apply the additional `scanner_snapshots` table in `supabase/schema.sql` to the Supabase project.

## VPS

Recommended initial VPS: 2 vCPU, 4 GB RAM, 40 GB SSD, Ubuntu 24.04, Docker Engine + Compose. GPU is not required.

Start:
```sh
cp .env.example .env
# edit .env
docker compose up -d --build
```

Schedule a refresh every five minutes using host cron (replace URL and secret):
```cron
*/5 * * * * SCANNER_BASE_URL=https://YOUR_DOMAIN SCANNER_REFRESH_SECRET=YOUR_SECRET /opt/moscow-arbitrage-bot/scripts/refresh-scanner.sh >> /var/log/moscow-arbitrage-scanner.log 2>&1
```

The scheduler is intentionally external to the web process: it keeps working independently of user traffic and avoids relying on serverless timers. Do not expose the Supabase service-role key to the browser. Do not deploy until the owner explicitly requests it.
