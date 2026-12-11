import { NextResponse } from "next/server";
import { DEFAULT_SCANNER_CONFIG } from "@/scanner/engine";
import {
  buildSnapshotResponse,
  getScannerSnapshot,
  refreshScannerSnapshot,
} from "@/scanner/cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const DEFAULT_REFRESH_INTERVAL_MS = 5 * 60_000;

export async function GET(request: Request) {
  const startedAt = Date.now();
  const url = new URL(request.url);
  const requestedCapital = Number(url.searchParams.get("capital") ?? DEFAULT_SCANNER_CONFIG.capitalRub);
  const capitalRub = Number.isSafeInteger(requestedCapital) && requestedCapital >= 1_000
    ? requestedCapital
    : DEFAULT_SCANNER_CONFIG.capitalRub;
  const refreshNow = url.searchParams.get("refresh") === "1";
  const refreshInterval = Number(process.env.SCANNER_REFRESH_INTERVAL_MS) || DEFAULT_REFRESH_INTERVAL_MS;

  let snapshot = refreshNow ? await refreshScannerSnapshot() : await getScannerSnapshot();
  if (!snapshot) {
    snapshot = await refreshScannerSnapshot();
  } else {
    const ageMs = Date.now() - Date.parse(snapshot.generatedAt);
    if (ageMs >= refreshInterval) {
      // Serve the last known snapshot immediately; refresh happens in the background.
      void refreshScannerSnapshot().catch(error => console.error("[scanner] background refresh failed:", error));
    }
  }

  const response = buildSnapshotResponse(snapshot, capitalRub);
  response.calculationMs = Date.now() - startedAt;
  response.cache = {
    ...response.cache,
    hit: !refreshNow,
    refreshInProgress: response.cache.refreshInProgress || (!refreshNow &&
      Date.now() - Date.parse(snapshot.generatedAt) >= refreshInterval),
  };

  return NextResponse.json(response, {
    headers: {
      "Cache-Control": "no-store, max-age=0",
      "X-Scanner-Cache": refreshNow ? "refreshed" : "hit",
    },
  });
}
