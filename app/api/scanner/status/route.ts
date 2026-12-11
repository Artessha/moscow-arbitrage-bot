import { NextResponse } from "next/server";
import { getRefreshState, getScannerSnapshot } from "@/scanner/cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  await getScannerSnapshot();
  return NextResponse.json({
    ...getRefreshState(),
    refreshIntervalMs: Number(process.env.SCANNER_REFRESH_INTERVAL_MS) || 5 * 60_000,
  });
}
