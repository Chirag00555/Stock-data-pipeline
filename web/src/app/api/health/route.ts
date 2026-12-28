import { NextResponse } from "next/server";
import { pingClickHouse } from "@/lib/clickhouse";

export async function GET() {
  const clickhouseOk = await pingClickHouse();
  const hasGroq = Boolean(process.env.GROQ_API_KEY);
  const hasGrok = Boolean(process.env.XAI_API_KEY);

  let provider: "groq" | "grok" | "none" = "none";
  if (hasGroq) {
    provider = "groq";
  } else if (hasGrok) {
    provider = "grok";
  }

  return NextResponse.json({
    status: clickhouseOk && (hasGroq || hasGrok) ? "ok" : "degraded",
    clickhouse: { ok: clickhouseOk },
    grok_configured: hasGroq || hasGrok,
    provider,
  });
}
