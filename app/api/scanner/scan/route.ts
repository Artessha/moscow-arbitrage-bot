import { NextResponse } from "next/server";
import { buildRoutes, DEFAULT_SCANNER_CONFIG } from "@/scanner/engine";
import { fetchAllOfficialProviders } from "@/scanner/providers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: Request) {
  const startedAt = Date.now();
  const url = new URL(request.url);
  const requestedCapital = Number(url.searchParams.get("capital") ?? DEFAULT_SCANNER_CONFIG.capitalRub);
  const capitalRub = Number.isSafeInteger(requestedCapital) && requestedCapital >= 1_000
    ? requestedCapital
    : DEFAULT_SCANNER_CONFIG.capitalRub;
  const config = { ...DEFAULT_SCANNER_CONFIG, capitalRub };

  const providers = await fetchAllOfficialProviders();
  const desks = providers.flatMap(provider => provider.desks);
  const quotes = providers.flatMap(provider => provider.quotes);
  const result = buildRoutes(desks, quotes, config, Date.now());
  const deskById = new Map(desks.map(desk => [desk.id, desk]));
  const routeEligibleQuotes = quotes.filter(quote => {
    const desk = deskById.get(quote.branchId);
    return !!desk && config.allowedZones.includes(desk.zone) && Date.parse(quote.expiresAt) > Date.now();
  });

  return NextResponse.json({
    generatedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    config,
    coverage: {
      providersAttempted: providers.length,
      providersWithData: providers.filter(provider => provider.quotes.length > 0).length,
      cashDesksDiscovered: desks.length,
      cashDesksInsideTtkReviewed: desks.filter(desk => desk.zone === "inside_ttk").length,
      branchSpecificQuotes: quotes.filter(quote => quote.branchSpecific).length,
      routeEligibleQuotes: routeEligibleQuotes.length,
      desksAwaitingZoneReview: desks.filter(desk => desk.zone === "unknown").length,
      freshQuotes: quotes.filter(quote => Date.parse(quote.expiresAt) > Date.now()).length,
      profitableRoutes: result.routes.length,
    },
    routes: result.routes,
    // Positive preliminary opportunities below the configured threshold are
    // returned separately for transparency; they are not labeled qualifying.
    candidateRoutes: result.candidates,
    nearMissRoutes: result.candidates.filter(route => route.netProfitRub < config.minProfitRub),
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
