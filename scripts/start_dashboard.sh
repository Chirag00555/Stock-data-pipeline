#!/usr/bin/env bash
# Start ClickHouse, ingest sample data, and launch the Next.js dashboard.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

echo "==> Starting ClickHouse"
docker compose up -d clickhouse

echo "==> Waiting for ClickHouse"
for _ in $(seq 1 30); do
  if curl -sf http://localhost:8123/ping >/dev/null 2>&1; then
    echo "ClickHouse is up"
    break
  fi
  sleep 2
done

export CLICKHOUSE_PASSWORD="${CLICKHOUSE_PASSWORD:-clickhouse}"
export FINNHUB_SYMBOLS="${FINNHUB_SYMBOLS:-AAPL,MSFT,GOOGL}"

if [[ -z "${FINNHUB_API_KEY:-}" ]]; then
  echo "==> No FINNHUB_API_KEY; ingesting mock data"
  MOCK_MODE=1 python producer/batch_poll_to_clickhouse.py --once
else
  echo "==> Ingesting live Finnhub quotes"
  python producer/batch_poll_to_clickhouse.py --once
fi

# Sync env vars into Next.js local env if missing
WEB_ENV="$ROOT/web/.env.local"
if [[ ! -f "$WEB_ENV" ]]; then
  echo "==> Creating web/.env.local from template"
  cp "$ROOT/web/.env.local.example" "$WEB_ENV"
  if [[ -n "${XAI_API_KEY:-}" ]]; then
    sed -i "s|your_xai_api_key_here|${XAI_API_KEY}|" "$WEB_ENV" 2>/dev/null || true
  fi
fi

echo ""
echo "==> Starting Next.js dashboard at http://localhost:3000"
echo "    Set XAI_API_KEY in web/.env.local for Grok AI chat"
echo ""

cd "$ROOT/web"
npm install --silent
exec npm run dev
