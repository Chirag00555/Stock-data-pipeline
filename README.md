# Stock Data Pipeline

A portfolio-grade data engineering project that ingests live stock trades, aggregates them into 1-minute OHLCV bars, stores them in ClickHouse, and exposes a **Next.js dashboard + Grok AI analyst** for trader-friendly analytics.

## Architecture

```
                         v2 (streaming path)
  Finnhub WebSocket ──► Kafka (raw_trades) ──► Spark Structured Streaming
                                                        │
                                                        ▼
                                              ClickHouse (minute_bars)
                                                        ▲
                         v1 (batch path)                │
  Finnhub REST /quote ──────────────────────► ClickHouse (raw_trades)

  Next.js (web/) ──► /api/chat ──► Grok via Vercel AI SDK
        │                │
        │                └── NL → SQL → ClickHouse → streamed summary
        └── /api/analytics/* ──► charts, tables, live stats
```

| Component | Role |
|-----------|------|
| `producer/batch_poll_to_clickhouse.py` | **v1** — REST polling → ClickHouse |
| `producer/finnhub_producer.py` | **v2** — WebSocket → Kafka |
| `spark_jobs/stream_to_clickhouse.py` | **v2** — 1-min OHLCV aggregation |
| `web/` | **Next.js dashboard** — analytics UI + Grok AI chat |
| `ai_agent/query_agent.py` | SQL safety guards (tests); chat lives in `web/` |
| `docker-compose.yml` | Kafka, Zookeeper, Kafka UI, ClickHouse |

---

## Credentials (what to put in `.env`)

### Root `.env` — data pipeline

```bash
cp .env.example .env
```

| Variable | Where to get it | Required? |
|----------|-----------------|-----------|
| **`FINNHUB_API_KEY`** | [finnhub.io/register](https://finnhub.io/register) | Yes for live prices |
| **`FINNHUB_SYMBOLS`** | e.g. `AAPL,MSFT,GOOGL,AMZN,TSLA` | Yes |
| `CLICKHOUSE_HOST` | `localhost` (or cloud host) | Yes |
| `CLICKHOUSE_PASSWORD` | `clickhouse` for local Docker | Yes |
| `MOCK_MODE=1` | — | Use when no Finnhub key |

### `web/.env.local` — Next.js + Grok AI

```bash
cp web/.env.local.example web/.env.local
```

| Variable | Where to get it | Required? |
|----------|-----------------|-----------|
| **`XAI_API_KEY`** | [console.x.ai](https://console.x.ai/) — your Grok API key | Yes for AI chat |
| `XAI_MODEL` | Default: `grok-2-1212` | Optional |
| `CLICKHOUSE_*` | Same values as root `.env` | Yes |

> The dashboard reads env from `web/.env.local`. Copy ClickHouse settings from the root `.env`.

---

## Quick start — Next.js dashboard (~5 min)

### 1. Python pipeline setup

```bash
cd stock_data_pipeline
python3.11 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Edit .env — add FINNHUB_API_KEY
```

### 2. Next.js setup

```bash
cd web
npm install
cp .env.local.example .env.local
# Edit .env.local — add XAI_API_KEY (Grok) + CLICKHOUSE_* settings
```

### 3. One-command launch

```bash
chmod +x scripts/start_dashboard.sh
./scripts/start_dashboard.sh
```

This will:
1. Start ClickHouse in Docker
2. Ingest stock data (live or mock)
3. Start Next.js at **http://localhost:3000**

### 4. Manual start

```bash
# Terminal 1 — infrastructure + data
docker compose up -d clickhouse
python producer/batch_poll_to_clickhouse.py

# Terminal 2 — dashboard
cd web && npm run dev
# Open http://localhost:3000
```

---

## What the dashboard includes

- **Live stats** — total trades, symbols, latest update
- **Price chart** — per-symbol history from ClickHouse
- **Latest prices & recent trades** tables
- **AI Analyst (Grok)** — streaming chat via Vercel AI SDK
  - Grok generates read-only SQL
  - Query runs against ClickHouse
  - Grok streams a plain-English summary
  - SQL + result table shown in the chat

Example questions:
- *"Which symbol had the highest price recently?"*
- *"Show average volume by symbol"*
- *"Compare AAPL and MSFT latest prices"*

---

## v1 batch path (ingestion only)

```bash
docker compose up -d clickhouse
python producer/batch_poll_to_clickhouse.py
```

No API key:

```bash
MOCK_MODE=1 python producer/batch_poll_to_clickhouse.py --once
```

---

## v2 streaming path

```bash
docker compose up -d
python producer/finnhub_producer.py

# Requires Java 11+
spark-submit \
  --packages org.apache.spark:spark-sql-kafka-0-10_2.12:3.5.3,com.clickhouse:clickhouse-jdbc:0.6.5 \
  spark_jobs/stream_to_clickhouse.py
```

---

## API routes (Next.js)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | ClickHouse + Grok key status |
| GET | `/api/analytics/overview` | Totals and latest timestamp |
| GET | `/api/analytics/latest-prices` | Latest price per symbol |
| GET | `/api/analytics/price-history?symbol=AAPL` | Time series for charts |
| GET | `/api/analytics/recent-trades` | Recent raw trades |
| POST | `/api/chat` | Streaming Grok chat (Vercel AI SDK) |

---

## Example configs

**Root `.env`:**

```env
FINNHUB_API_KEY=your_finnhub_key
FINNHUB_SYMBOLS=AAPL,MSFT,GOOGL,AMZN,TSLA
CLICKHOUSE_HOST=localhost
CLICKHOUSE_PORT=8123
CLICKHOUSE_USER=default
CLICKHOUSE_PASSWORD=clickhouse
CLICKHOUSE_DATABASE=default
XAI_API_KEY=your_grok_key
XAI_MODEL=grok-2-1212
```

**`web/.env.local`:**

```env
XAI_API_KEY=your_grok_key
XAI_MODEL=grok-2-1212
CLICKHOUSE_HOST=localhost
CLICKHOUSE_PORT=8123
CLICKHOUSE_USER=default
CLICKHOUSE_PASSWORD=clickhouse
CLICKHOUSE_DATABASE=default
```

---

## Testing

```bash
# Python pipeline tests
pytest -q

# Next.js build check
cd web && npm run build
```

## Smoke test

```bash
chmod +x scripts/smoke_test.sh
./scripts/smoke_test.sh
```

---

## Project layout

```
stock_data_pipeline/
├── docker-compose.yml
├── requirements.txt
├── .env.example
├── producer/
├── spark_jobs/
├── clickhouse/
├── ai_agent/          # SQL guards + CLI pointer to web/
├── web/               # Next.js dashboard + Grok agent
│   ├── src/app/api/   # chat + analytics routes
│   ├── src/components/
│   └── .env.local.example
├── tests/
└── scripts/
    ├── smoke_test.sh
    └── start_dashboard.sh
```

## Tech stack (web)

- **Next.js 16** (App Router)
- **Vercel AI SDK** (`ai`, `@ai-sdk/react`, `@ai-sdk/xai`)
- **Grok** via xAI API
- **@clickhouse/client** for analytics queries
- **Recharts** for price charts
- **Tailwind CSS**

## License

MIT
