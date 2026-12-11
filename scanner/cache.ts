import { supabase } from "@/lib/supabase";
import { buildRoutes, DEFAULT_SCANNER_CONFIG } from "./engine";
import { fetchAllOfficialProviders } from "./providers";
import { estimateBetweenDesks } from "./travel";
import type { CashDeskRecord, NormalizedQuote, RouteCandidate, ScannerConfig } from "./types";

export interface ScannerSnapshot {
  generatedAt: string;
  durationMs: number;
  desks: CashDeskRecord[];
  quotes: NormalizedQuote[];
  providers: Array<{
    provider: string;
    retrievedAt: string;
    desks: number;
    quotes: number;
    errors: { branchId?: string; message: string }[];
  }>;
}

interface RuntimeState {
  snapshot: ScannerSnapshot | null;
  loadedFromStore: boolean;
  refreshPromise: Promise<ScannerSnapshot> | null;
}

declare global {
  // eslint-disable-next-line no-var
  var __moscowArbitrageScanner: RuntimeState | undefined;
}

function state(): RuntimeState {
  if (!globalThis.__moscowArbitrageScanner) {
    globalThis.__moscowArbitrageScanner = {
      snapshot: null,
      loadedFromStore: false,
      refreshPromise: null,
    };
  }
  return globalThis.__moscowArbitrageScanner;
}

async function loadPersistedSnapshot(): Promise<void> {
  const runtime = state();
  if (runtime.loadedFromStore) return;
  runtime.loadedFromStore = true;
  if (!supabase) return;
  try {
    const { data, error } = await supabase
      .from("scanner_snapshots")
      .select("payload")
      .eq("id", "latest")
      .maybeSingle();
    if (!error && data?.payload) runtime.snapshot = data.payload as ScannerSnapshot;
  } catch {
    // The in-process cache remains usable when persistence is not configured.
  }
}

async function persistSnapshot(snapshot: ScannerSnapshot): Promise<void> {
  if (!supabase) return;
  try {
    const { error } = await supabase.from("scanner_snapshots").upsert({
      id: "latest",
      payload: snapshot,
      updated_at: snapshot.generatedAt,
    });
    if (error) console.error("[scanner] snapshot persistence failed:", error.message);
  } catch (error) {
    console.error("[scanner] snapshot persistence failed:", error);
  }
}

export async function getScannerSnapshot(): Promise<ScannerSnapshot | null> {
  await loadPersistedSnapshot();
  return state().snapshot;
}

export async function refreshScannerSnapshot(): Promise<ScannerSnapshot> {
  const runtime = state();
  if (runtime.refreshPromise) return runtime.refreshPromise;

  runtime.refreshPromise = (async () => {
    const startedAt = Date.now();
    const providers = await fetchAllOfficialProviders();
    const snapshot: ScannerSnapshot = {
      generatedAt: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      desks: providers.flatMap(provider => provider.desks),
      quotes: providers.flatMap(provider => provider.quotes),
      providers: providers.map(({ provider, retrievedAt, errors, quotes, desks }) => ({
        provider,
        retrievedAt,
        desks: desks.length,
        quotes: quotes.length,
        errors,
      })),
    };
    runtime.snapshot = snapshot;
    runtime.loadedFromStore = true;
    await persistSnapshot(snapshot);
    return snapshot;
  })();

  try {
    return await runtime.refreshPromise;
  } finally {
    runtime.refreshPromise = null;
  }
}

export function buildSnapshotResponse(
  snapshot: ScannerSnapshot,
  capitalRub = DEFAULT_SCANNER_CONFIG.capitalRub,
  now = Date.now(),
) {
  const config: ScannerConfig = {
    ...DEFAULT_SCANNER_CONFIG,
    capitalRub: Number.isSafeInteger(capitalRub) && capitalRub >= 1_000
      ? capitalRub
      : DEFAULT_SCANNER_CONFIG.capitalRub,
  };
  const result = buildRoutes(snapshot.desks, snapshot.quotes, config, now);
  const addTravelEstimate = (route: RouteCandidate) => ({
    ...route,
    travelEstimate: estimateBetweenDesks(route.buyDesk, route.sellDesk),
  });
  const deskById = new Map(snapshot.desks.map(desk => [desk.id, desk]));
  const routeEligibleQuotes = snapshot.quotes.filter(quote => {
    const desk = deskById.get(quote.branchId);
    return !!desk && config.allowedZones.includes(desk.zone) && Date.parse(quote.expiresAt) > now;
  });
  const freshQuotes = snapshot.quotes.filter(quote => Date.parse(quote.expiresAt) > now);

  return {
    generatedAt: snapshot.generatedAt,
    durationMs: snapshot.durationMs,
    calculationMs: 0,
    config,
    cache: {
      hit: true,
      ageMs: Math.max(0, now - Date.parse(snapshot.generatedAt)),
      persisted: Boolean(supabase),
      refreshInProgress: Boolean(state().refreshPromise),
    },
    coverage: {
      providersAttempted: snapshot.providers.length,
      providersWithData: snapshot.providers.filter(provider => provider.quotes > 0).length,
      cashDesksDiscovered: snapshot.desks.length,
      cashDesksInsideTtkReviewed: snapshot.desks.filter(desk => desk.zone === "inside_ttk").length,
      branchSpecificQuotes: snapshot.quotes.filter(quote => quote.branchSpecific).length,
      routeEligibleQuotes: routeEligibleQuotes.length,
      desksAwaitingZoneReview: snapshot.desks.filter(desk => desk.zone === "unknown").length,
      freshQuotes: freshQuotes.length,
      profitableRoutes: result.routes.length,
    },
    routes: result.routes.map(addTravelEstimate),
    candidateRoutes: result.candidates.map(addTravelEstimate),
    nearMissRoutes: result.candidates.filter(route => route.netProfitRub < config.minProfitRub).map(addTravelEstimate),
    desks: snapshot.desks,
    quotes: snapshot.quotes,
    rejectedQuotes: result.rejectedQuotes,
    providers: snapshot.providers,
  };
}

export function getRefreshState() {
  const runtime = state();
  return {
    generatedAt: runtime.snapshot?.generatedAt ?? null,
    refreshInProgress: Boolean(runtime.refreshPromise),
    persisted: Boolean(supabase),
    providerCount: runtime.snapshot?.providers.length ?? 0,
    quoteCount: runtime.snapshot?.quotes.length ?? 0,
    deskCount: runtime.snapshot?.desks.length ?? 0,
  };
}
