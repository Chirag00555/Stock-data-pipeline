"use client";

import { useCallback, useEffect, useState } from "react";
import { ChatPanel } from "@/components/chat-panel";
import { PricesTable, StatsCards, TradesTable } from "@/components/dashboard-panels";
import { PriceChart } from "@/components/price-chart";
import type {
  LatestPrice,
  OverviewStats,
  PricePoint,
  TradeRow,
} from "@/lib/types";

type Health = {
  status: string;
  clickhouse: { ok: boolean };
  grok_configured: boolean;
  provider?: "groq" | "grok" | "none";
};

export function Dashboard() {
  const [health, setHealth] = useState<Health | null>(null);
  const [overview, setOverview] = useState<OverviewStats | null>(null);
  const [prices, setPrices] = useState<LatestPrice[]>([]);
  const [trades, setTrades] = useState<TradeRow[]>([]);
  const [symbol, setSymbol] = useState<string>("");
  const [history, setHistory] = useState<PricePoint[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [healthRes, overviewRes, pricesRes, tradesRes] = await Promise.all([
        fetch("/api/health"),
        fetch("/api/analytics/overview"),
        fetch("/api/analytics/latest-prices?limit=20"),
        fetch("/api/analytics/recent-trades?limit=15"),
      ]);

      const [healthData, overviewData, pricesData, tradesData] = await Promise.all([
        healthRes.json(),
        overviewRes.json(),
        pricesRes.json(),
        tradesRes.json(),
      ]);

      setHealth(healthData);
      setOverview(overviewData);
      setPrices(pricesData.prices ?? []);
      setTrades(tradesData.trades ?? []);

      const nextSymbol = symbol || pricesData.prices?.[0]?.symbol;
      if (nextSymbol) {
        setSymbol(nextSymbol);
        const historyRes = await fetch(
          `/api/analytics/price-history?symbol=${encodeURIComponent(nextSymbol)}&limit=100`,
        );
        const historyData = await historyRes.json();
        setHistory(historyData.history ?? []);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  }, [symbol]);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 60_000);
    return () => clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    if (!symbol) return;
    fetch(
      `/api/analytics/price-history?symbol=${encodeURIComponent(symbol)}&limit=100`,
    )
      .then((res) => res.json())
      .then((data) => setHistory(data.history ?? []))
      .catch(console.error);
  }, [symbol]);

  const providerLabel = health?.provider === "groq" ? "Groq" : health?.provider === "grok" ? "Grok" : "AI";
  const badge =
    health?.clickhouse?.ok && health?.grok_configured
      ? { label: `Live (${providerLabel})`, className: "text-green-400 border-green-500/40 bg-green-500/10" }
      : health?.clickhouse?.ok
        ? { label: "No AI key", className: "text-amber-300 border-amber-500/40 bg-amber-500/10" }
        : { label: "Offline", className: "text-red-300 border-red-500/40 bg-red-500/10" };

  return (
    <div className="mx-auto flex min-h-screen max-w-7xl flex-col gap-5 px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-2xl text-[#3b82f6]">◈</span>
            <h1 className="text-2xl font-bold tracking-tight">Stock Analytics</h1>
          </div>
          <p className="text-sm text-[#8b96a8]">
            ClickHouse · Finnhub · {health?.provider === "groq" ? "Groq" : "Grok"} · Next.js
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span
            className={`rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wide ${badge.className}`}
          >
            {badge.label}
          </span>
          <button
            type="button"
            onClick={refresh}
            disabled={loading}
            className="rounded-lg border border-[#252d3a] bg-[#181e28] px-3 py-2 text-sm hover:bg-[#252d3a] disabled:opacity-50"
          >
            Refresh
          </button>
        </div>
      </header>

      <StatsCards overview={overview} />

      <section className="rounded-xl border border-[#252d3a] bg-[#12171f] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">Price Chart</h2>
          <select
            value={symbol}
            onChange={(event) => setSymbol(event.target.value)}
            className="rounded-lg border border-[#252d3a] bg-[#181e28] px-3 py-1.5 text-sm"
          >
            {prices.map((price) => (
              <option key={price.symbol} value={price.symbol}>
                {price.symbol}
              </option>
            ))}
          </select>
        </div>
        {history.length > 0 ? (
          <PriceChart symbol={symbol} history={history} />
        ) : (
          <p className="py-16 text-center text-sm text-[#8b96a8]">
            No price history yet — run the batch poller to ingest data.
          </p>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-[#252d3a] bg-[#12171f] p-4">
          <h2 className="mb-3 font-semibold">Latest Prices</h2>
          <PricesTable prices={prices} />
        </section>
        <section className="rounded-xl border border-[#252d3a] bg-[#12171f] p-4">
          <h2 className="mb-3 font-semibold">Recent Trades</h2>
          <TradesTable trades={trades} />
        </section>
      </div>

      <ChatPanel />

      <footer className="pb-4 text-center text-xs text-[#8b96a8]">
        Data pipeline: Finnhub → ClickHouse · Agent: {health?.provider === "groq" ? "Groq" : "Grok"} via Vercel AI SDK
      </footer>
    </div>
  );
}
