import type { CashDeskRecord, ProviderResult } from "../types";
import { fetchNorvik } from "./norvik";
import { fetchTransstroybank } from "./transstroybank";

export interface ScannerProviderResult extends ProviderResult {
  desks: CashDeskRecord[];
}

export async function fetchAllOfficialProviders(): Promise<ScannerProviderResult[]> {
  const providers = await Promise.allSettled([fetchTransstroybank(), fetchNorvik()]);
  return providers.map((result, index) => {
    const fallbackName = index === 0 ? "Трансстройбанк" : "Норвик Банк";
    if (result.status === "fulfilled") return result.value;
    return {
      provider: fallbackName,
      retrievedAt: new Date().toISOString(),
      desks: [],
      quotes: [],
      errors: [{ message: result.reason instanceof Error ? result.reason.message : String(result.reason) }],
    };
  });
}
