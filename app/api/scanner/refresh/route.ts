import { NextResponse } from "next/server";
import { refreshScannerSnapshot } from "@/scanner/cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const secret = process.env.SCANNER_REFRESH_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "SCANNER_REFRESH_SECRET is not configured" }, { status: 503 });
  }
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
    request.headers.get("x-scanner-secret");
  if (supplied !== secret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const snapshot = await refreshScannerSnapshot();
    return NextResponse.json({
      ok: true,
      generatedAt: snapshot.generatedAt,
      durationMs: snapshot.durationMs,
      providers: snapshot.providers.length,
      desks: snapshot.desks.length,
      quotes: snapshot.quotes.length,
      providerErrors: snapshot.providers.reduce((sum, provider) => sum + provider.errors.length, 0),
    });
  } catch (error) {
    return NextResponse.json({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    }, { status: 500 });
  }
}
