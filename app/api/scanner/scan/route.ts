import { NextResponse } from "next/server";
import { buildRoutes, DEFAULT_SCANNER_CONFIG } from "@/scanner/engine";
import { fetchAllOfficialProviders } from "@/scanner/providers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const startedAt = Date.now();
  const providers = await fetchAllOfficialProviders();
  const desks = providers.flatMap(provider => provider.desks);
  const quotes = providers.flatMap(provider => provider.quotes);
  const result = buildRoutes(desks, quotes, DEFAULT_SCANNER_CONFIG, Date.now());

  return NextResponse.json({
    generatedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    config: DEFAULT_SCANNER_CONFIG,
    coverage: {
      providersAttempted: providers.length,
      providersWithData: providers.filter(provider => provider.quotes.length > 0).length,
      cashDesksDiscovered: desks.length,
      cashDesksInsideTtkReviewed: desks.filter(desk => desk.zone === "inside_ttk").length,
      branchSpecificQuotes: quotes.filter(quote => quote.branchSpecific).length,
      freshQuotes: quotes.filter(quote => Date.parse(quote.expiresAt) > Date.now()).length,
      profitableRoutes: result.routes.length,
    },
    routes: result.routes,
    desks,
    quotes,
    rejectedQuotes: result.rejectedQuotes,
    providers: providers.map(({ provider, retrievedAt, errors, quotes: providerQuotes, desks: providerDesks }) => ({
      provider,
      retrievedAt,
      desks: providerDesks.length,
      quotes: providerQuotes.length,
      errors,
    })),
  }, {
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}
