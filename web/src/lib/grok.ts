import { createXai } from "@ai-sdk/xai";
import { createGroq } from "@ai-sdk/groq";

export function getGrokModel() {
  const groqApiKey = process.env.GROQ_API_KEY;
  const xaiApiKey = process.env.XAI_API_KEY;

  if (groqApiKey) {
    const groq = createGroq({ apiKey: groqApiKey });
    const modelId = process.env.GROQ_MODEL ?? "llama-3.3-70b-versatile";
    return groq(modelId);
  }

  if (xaiApiKey) {
    const xai = createXai({ apiKey: xaiApiKey });
    const modelId = process.env.XAI_MODEL ?? "grok-2-1212";
    return xai(modelId);
  }

  throw new Error("Neither GROQ_API_KEY nor XAI_API_KEY is configured for the AI agent");
}

export const SCHEMA_DESCRIPTION = `
Database: ${process.env.CLICKHOUSE_DATABASE ?? "default"}

Table raw_trades (
    symbol String,
    price Float64,
    volume Float64,
    trade_ts DateTime64(3),
    ingested_at DateTime
)

Table minute_bars (
    symbol String,
    window_start DateTime,
    window_end DateTime,
    open Float64,
    high Float64,
    low Float64,
    close Float64,
    volume Float64,
    trade_count UInt32,
    inserted_at DateTime
)

Valid Stock Symbols:
- AAPL, MSFT, GOOGL, AMZN, TSLA
- If the user uses a common typo (like 'APPL'), you must map it to the correct symbol (e.g., 'AAPL').

ClickHouse SQL Rules:
1. Mandatory GROUP BY: In ClickHouse, if you SELECT a non-aggregate column (e.g., 'symbol', 'window_start') alongside an aggregate function (e.g., 'argMax', 'max', 'min', 'sum', 'avg', 'count'), you MUST include that non-aggregate column in the GROUP BY clause.
   - INCORRECT: SELECT symbol, argMax(price, trade_ts) FROM raw_trades WHERE symbol = 'AAPL'
   - CORRECT: SELECT symbol, argMax(price, trade_ts) FROM raw_trades WHERE symbol = 'AAPL' GROUP BY symbol
2. Prefer minute_bars for OHLCV / candlestick questions when data exists.
3. Fall back to raw_trades for latest prices or when minute_bars is empty.
4. Use ClickHouse functions: now(), toStartOfMinute(), argMax(), max(), min().
`.trim();
