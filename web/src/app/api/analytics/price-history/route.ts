import { NextRequest, NextResponse } from "next/server";
import { getPriceHistory } from "@/lib/clickhouse";

export async function GET(req: NextRequest) {
  const symbol = req.nextUrl.searchParams.get("symbol");
  const limit = Number(req.nextUrl.searchParams.get("limit") ?? "100");

  if (!symbol) {
    return NextResponse.json({ error: "symbol is required" }, { status: 400 });
  }

  try {
    const history = await getPriceHistory(symbol, limit);
    return NextResponse.json({ symbol: symbol.toUpperCase(), history });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load history" },
      { status: 503 },
    );
  }
}
