import { UIMessage } from "ai";

export type StockUIMessage = UIMessage<
  never,
  {
    query: {
      sql: string;
      rows: Record<string, unknown>[];
      rowCount: number;
      status: "loading" | "ready" | "error";
      error?: string;
    };
    notification: {
      message: string;
      level: "info" | "warning" | "error";
    };
  }
>;

export type OverviewStats = {
  total_trades: number;
  total_bars: number;
  symbol_count: number;
  latest_trade_ts: string | null;
};

export type LatestPrice = {
  symbol: string;
  price: number;
  volume: number;
  trade_ts: string;
};

export type TradeRow = {
  symbol: string;
  price: number;
  volume: number;
  trade_ts: string;
  ingested_at?: string;
};

export type PricePoint = {
  symbol: string;
  price: number;
  volume: number;
  trade_ts: string;
};
