import { NextResponse } from "next/server";
import { getOverview } from "@/lib/clickhouse";

export async function GET() {
  try {
    return NextResponse.json(await getOverview());
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Overview failed" },
      { status: 503 },
    );
  }
}
