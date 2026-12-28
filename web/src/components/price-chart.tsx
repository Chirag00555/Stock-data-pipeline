"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { PricePoint } from "@/lib/types";

function fmtTime(ts: string) {
  const d = new Date(ts.includes("T") ? ts : `${ts.replace(" ", "T")}Z`);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function PriceChart({
  symbol,
  history,
}: {
  symbol: string;
  history: PricePoint[];
}) {
  const data = history.map((point) => ({
    ...point,
    label: fmtTime(point.trade_ts),
  }));

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <CartesianGrid stroke="#252d3a" strokeDasharray="3 3" />
          <XAxis
            dataKey="label"
            tick={{ fill: "#8b96a8", fontSize: 11 }}
            minTickGap={24}
          />
          <YAxis
            tick={{ fill: "#8b96a8", fontSize: 11 }}
            domain={["auto", "auto"]}
            tickFormatter={(v) => `$${Number(v).toFixed(2)}`}
          />
          <Tooltip
            contentStyle={{
              background: "#12171f",
              border: "1px solid #252d3a",
              borderRadius: 8,
            }}
            labelStyle={{ color: "#8b96a8" }}
            formatter={(value) => [`$${Number(value).toFixed(2)}`, `${symbol} price`]}
          />
          <Line
            type="monotone"
            dataKey="price"
            stroke="#3b82f6"
            strokeWidth={2}
            dot={history.length <= 30}
            fill="url(#priceGradient)"
          />
          <defs>
            <linearGradient id="priceGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.25} />
              <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
            </linearGradient>
          </defs>
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
