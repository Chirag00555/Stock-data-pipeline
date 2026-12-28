#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "==> Starting infrastructure (ClickHouse only required for v1 smoke test)"
docker compose up -d clickhouse

echo "==> Waiting for ClickHouse to become healthy"
for i in $(seq 1 30); do
  if curl -sf "http://localhost:8123/ping" >/dev/null 2>&1; then
    echo "ClickHouse is up"
    break
  fi
  if [[ "$i" -eq 30 ]]; then
    echo "ClickHouse did not become healthy in time" >&2
    exit 1
  fi
  sleep 2
done

echo "==> Ensuring schema exists"
docker exec stock-clickhouse clickhouse-client --query "SHOW TABLES" | grep -q raw_trades

if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

if [[ -z "${FINNHUB_API_KEY:-}" ]]; then
  echo "==> No FINNHUB_API_KEY set; running batch poller in MOCK_MODE"
  export MOCK_MODE=1
else
  echo "==> FINNHUB_API_KEY detected; running batch poller against live API"
  export MOCK_MODE=0
fi

export FINNHUB_SYMBOLS="${FINNHUB_SYMBOLS:-AAPL}"
export CLICKHOUSE_PASSWORD="${CLICKHOUSE_PASSWORD:-clickhouse}"

echo "==> Running one batch poll iteration"
CLICKHOUSE_PASSWORD="${CLICKHOUSE_PASSWORD}" python producer/batch_poll_to_clickhouse.py --once

echo "==> Asserting at least one row exists in raw_trades"
ROW_COUNT="$(curl -sf "http://localhost:8123/" --user "default:${CLICKHOUSE_PASSWORD}" --data "SELECT count() FROM raw_trades")"
if [[ "${ROW_COUNT}" -lt 1 ]]; then
  echo "Expected rows in raw_trades, got count=${ROW_COUNT}" >&2
  exit 1
fi

echo "Smoke test passed (raw_trades count=${ROW_COUNT})"
