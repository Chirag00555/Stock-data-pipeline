import { NextRequest, NextResponse } from "next/server";
import { getRecentTrades } from "@/lib/clickhouse";

export async function GET(req: NextRequest) {
  const limit = Number(req.nextUrl.searchParams.get("limit") ?? "25");
  try {
    const trades = await getRecentTrades(limit);
    return NextResponse.json({ trades });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load trades" },
      { status: 503 },
    );
  }
}
