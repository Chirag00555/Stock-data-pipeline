import { NextRequest, NextResponse } from "next/server";
import { getLatestPrices } from "@/lib/clickhouse";

export async function GET(req: NextRequest) {
  const limit = Number(req.nextUrl.searchParams.get("limit") ?? "20");
  try {
    const prices = await getLatestPrices(limit);
    return NextResponse.json({ prices });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load prices" },
      { status: 503 },
    );
  }
}
