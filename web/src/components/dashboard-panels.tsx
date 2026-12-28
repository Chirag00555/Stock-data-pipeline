"use client";

import type { LatestPrice, OverviewStats, TradeRow } from "@/lib/types";

function fmtNum(value: number | string | null | undefined, digits = 2) {
  if (value == null || Number.isNaN(Number(value))) return "—";
  return Number(value).toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function fmtTime(ts: string | null | undefined) {
  if (!ts) return "—";
  const d = new Date(ts.includes("T") ? ts : `${ts.replace(" ", "T")}Z`);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function StatsCards({ overview }: { overview: OverviewStats | null }) {
  const items = [
    { label: "Total Trades", value: overview?.total_trades ?? "—" },
    { label: "Minute Bars", value: overview?.total_bars ?? "—" },
    { label: "Symbols", value: overview?.symbol_count ?? "—" },
    {
      label: "Latest Update",
      value: fmtTime(overview?.latest_trade_ts ?? null),
      small: true,
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map((item) => (
        <article
          key={item.label}
          className="rounded-xl border border-[#252d3a] bg-[#12171f] p-4"
        >
          <p className="text-xs uppercase tracking-wider text-[#8b96a8]">
            {item.label}
          </p>
          <p
            className={`mt-1 font-semibold tabular-nums ${item.small ? "text-sm" : "text-2xl"}`}
          >
            {item.value}
          </p>
        </article>
      ))}
    </div>
  );
}

export function PricesTable({ prices }: { prices: LatestPrice[] }) {
  return (
    <div className="overflow-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wide text-[#8b96a8]">
            <th className="pb-2">Symbol</th>
            <th className="pb-2">Price</th>
            <th className="pb-2">Volume</th>
            <th className="pb-2">Time</th>
          </tr>
        </thead>
        <tbody>
          {prices.map((row) => (
            <tr key={row.symbol} className="border-t border-[#252d3a]">
              <td className="py-2 font-semibold text-[#3b82f6]">{row.symbol}</td>
              <td className="py-2 tabular-nums">${fmtNum(row.price)}</td>
              <td className="py-2 tabular-nums">{fmtNum(row.volume, 0)}</td>
              <td className="py-2 text-[#8b96a8]">{fmtTime(row.trade_ts)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TradesTable({ trades }: { trades: TradeRow[] }) {
  return (
    <div className="overflow-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wide text-[#8b96a8]">
            <th className="pb-2">Symbol</th>
            <th className="pb-2">Price</th>
            <th className="pb-2">Vol</th>
            <th className="pb-2">Time</th>
          </tr>
        </thead>
        <tbody>
          {trades.map((row, idx) => (
            <tr key={`${row.symbol}-${row.trade_ts}-${idx}`} className="border-t border-[#252d3a]">
              <td className="py-2 font-semibold text-[#3b82f6]">{row.symbol}</td>
              <td className="py-2 tabular-nums">${fmtNum(row.price)}</td>
              <td className="py-2 tabular-nums">{fmtNum(row.volume, 0)}</td>
              <td className="py-2 text-[#8b96a8]">{fmtTime(row.trade_ts)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
