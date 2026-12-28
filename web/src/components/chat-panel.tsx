"use client";

import { useChat } from "@ai-sdk/react";
import { useState } from "react";
import type { StockUIMessage } from "@/lib/types";

const SUGGESTIONS = [
  "Which symbol had the highest price recently?",
  "Show average volume by symbol",
  "What are the latest 5 trades?",
  "Compare AAPL and MSFT latest prices",
];

function QueryResultPart({
  part,
}: {
  part: Extract<StockUIMessage["parts"][number], { type: "data-query" }>;
}) {
  const { sql, rows, rowCount, status, error } = part.data;

  if (status === "loading") {
    return (
      <p className="text-sm italic text-[#8b96a8]">Running ClickHouse query…</p>
    );
  }

  if (status === "error") {
    return (
      <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
        {error ?? "Query failed"}
      </p>
    );
  }

  const columns = rows[0] ? Object.keys(rows[0]) : [];

  return (
    <details className="rounded-lg border border-[#252d3a] bg-[#0c0f14] p-3 text-sm">
      <summary className="cursor-pointer text-[#8b96a8]">
        Generated SQL · {rowCount} row{rowCount === 1 ? "" : "s"}
      </summary>
      <pre className="mt-2 overflow-x-auto rounded-md bg-black/40 p-2 font-mono text-xs text-[#cbd5e1]">
        {sql}
      </pre>
      {rows.length > 0 && (
        <div className="mt-2 max-h-48 overflow-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-[#8b96a8]">
                {columns.map((col) => (
                  <th key={col} className="px-2 py-1 text-left">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 15).map((row, idx) => (
                <tr key={idx} className="border-t border-[#252d3a]">
                  {columns.map((col) => (
                    <td key={col} className="px-2 py-1 tabular-nums">
                      {String(row[col] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}

export function ChatPanel() {
  const [input, setInput] = useState("");
  const { messages, sendMessage, status, error } = useChat<StockUIMessage>();

  const isLoading = status === "streaming" || status === "submitted";

  return (
    <section className="flex min-h-[480px] flex-col rounded-xl border border-[#252d3a] bg-[#12171f] p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-base font-semibold">AI Analyst · Grok</h2>
        <span className="text-xs text-[#8b96a8]">Powered by Vercel AI SDK</span>
      </div>

      <div className="mb-3 flex flex-wrap gap-2">
        {SUGGESTIONS.map((question) => (
          <button
            key={question}
            type="button"
            disabled={isLoading}
            onClick={() => sendMessage({ text: question })}
            className="rounded-full border border-[#252d3a] bg-[#181e28] px-3 py-1 text-xs text-[#8b96a8] transition hover:border-[#3b82f6] hover:text-white disabled:opacity-50"
          >
            {question}
          </button>
        ))}
      </div>

      <div className="flex flex-1 flex-col gap-3 overflow-y-auto rounded-lg border border-[#252d3a] bg-[#0c0f14] p-3">
        {messages.length === 0 && (
          <div className="rounded-lg bg-[#181e28] px-3 py-2 text-sm text-[#8b96a8]">
            Ask anything about your stock data — Grok will write SQL, query
            ClickHouse, and explain the results.
          </div>
        )}

        {messages.map((message) => (
          <div
            key={message.id}
            className={`max-w-[95%] space-y-2 ${message.role === "user" ? "ml-auto" : ""}`}
          >
            {message.parts.map((part, index) => {
              if (part.type === "text") {
                return (
                  <div
                    key={`${message.id}-${index}`}
                    className={`rounded-xl px-3 py-2 text-sm ${
                      message.role === "user"
                        ? "bg-[#3b82f6]/20 text-white"
                        : "bg-[#181e28] text-[#e8edf5]"
                    }`}
                  >
                    {part.text}
                  </div>
                );
              }
              if (part.type === "data-query") {
                return (
                  <QueryResultPart
                    key={`${message.id}-${index}`}
                    part={part}
                  />
                );
              }
              return null;
            })}
          </div>
        ))}

        {isLoading && (
          <div className="text-sm italic text-[#8b96a8]">Grok is thinking…</div>
        )}

        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {error.message}
          </div>
        )}
      </div>

      <form
        className="mt-3 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const text = input.trim();
          if (!text || isLoading) return;
          sendMessage({ text });
          setInput("");
        }}
      >
        <input
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="e.g. Which stock moved the most today?"
          className="flex-1 rounded-lg border border-[#252d3a] bg-[#181e28] px-3 py-2 text-sm outline-none focus:border-[#3b82f6] focus:ring-2 focus:ring-[#3b82f6]/25"
          disabled={isLoading}
        />
        <button
          type="submit"
          disabled={isLoading || !input.trim()}
          className="rounded-lg bg-[#3b82f6] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          Ask
        </button>
      </form>
    </section>
  );
}
