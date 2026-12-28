import { createClient, type ClickHouseClient } from "@clickhouse/client";
import { validateSelectQuery } from "./sql-guard";
import type {
  LatestPrice,
  OverviewStats,
  PricePoint,
  TradeRow,
} from "./types";

let client: ClickHouseClient | null = null;

export function getClickHouseClient(): ClickHouseClient {
  if (!client) {
    const host = process.env.CLICKHOUSE_HOST ?? "localhost";
    const secure =
      process.env.CLICKHOUSE_SECURE === "1" ||
      process.env.CLICKHOUSE_SECURE === "true";
    const port = process.env.CLICKHOUSE_PORT ?? (secure ? "8443" : "8123");
    const protocol = secure || port === "8443" ? "https" : "http";

    client = createClient({
      url: `${protocol}://${host}:${port}`,
      username: process.env.CLICKHOUSE_USER ?? "default",
      password: process.env.CLICKHOUSE_PASSWORD ?? "",
      database: process.env.CLICKHOUSE_DATABASE ?? "default",
    });
  }
  return client;
}

async function queryJson<T>(sql: string, queryParams?: Record<string, unknown>): Promise<T[]> {
  const ch = getClickHouseClient();
  const result = await ch.query({
    query: sql,
    query_params: queryParams,
    format: "JSONEachRow",
  });
  return (await result.json()) as T[];
}

export async function getOverview(): Promise<OverviewStats> {
  const rows = await queryJson<OverviewStats>(`
    SELECT
      (SELECT count() FROM raw_trades) AS total_trades,
      (SELECT count() FROM minute_bars) AS total_bars,
      (SELECT countDistinct(symbol) FROM raw_trades) AS symbol_count,
      toString((SELECT max(trade_ts) FROM raw_trades)) AS latest_trade_ts
  `);
  return (
    rows[0] ?? {
      total_trades: 0,
      total_bars: 0,
      symbol_count: 0,
      latest_trade_ts: null,
    }
  );
}

export async function getLatestPrices(limit = 20): Promise<LatestPrice[]> {
  return queryJson<LatestPrice>(
    `
    SELECT
      symbol,
      argMax(price, trade_ts) AS price,
      argMax(volume, trade_ts) AS volume,
      toString(max(trade_ts)) AS trade_ts
    FROM raw_trades
    GROUP BY symbol
    ORDER BY symbol
    LIMIT {limit:UInt32}
  `,
    { limit },
  );
}

export async function getPriceHistory(
  symbol: string,
  limit = 100,
): Promise<PricePoint[]> {
  return queryJson<PricePoint>(
    `
    SELECT symbol, price, volume, toString(trade_ts) AS trade_ts
    FROM raw_trades
    WHERE symbol = {symbol:String}
    ORDER BY trade_ts ASC
    LIMIT {limit:UInt32}
  `,
    { symbol: symbol.toUpperCase(), limit },
  );
}

export async function getRecentTrades(limit = 25): Promise<TradeRow[]> {
  return queryJson<TradeRow>(
    `
    SELECT symbol, price, volume, toString(trade_ts) AS trade_ts, toString(ingested_at) AS ingested_at
    FROM raw_trades
    ORDER BY trade_ts DESC
    LIMIT {limit:UInt32}
  `,
    { limit },
  );
}

export async function executeSelectQuery(sql: string): Promise<Record<string, unknown>[]> {
  return queryJson<Record<string, unknown>>(sql);
}

export async function executeAgentSelectQuery(sql: string): Promise<Record<string, unknown>[]> {
  const safeSql = validateSelectQuery(sql);
  const ch = getClickHouseClient();
  const result = await ch.query({
    query: safeSql,
    format: "JSONEachRow",
    clickhouse_settings: {
      readonly: "1",
      max_execution_time: "3",
      max_rows_to_read: "500000",
      max_result_rows: "1000",
    },
  });
  return (await result.json()) as Record<string, unknown>[];
}

export async function pingClickHouse(): Promise<boolean> {
  try {
    const ch = getClickHouseClient();
    await ch.query({ query: "SELECT 1", format: "JSONEachRow" });
    return true;
  } catch {
    return false;
  }
}
