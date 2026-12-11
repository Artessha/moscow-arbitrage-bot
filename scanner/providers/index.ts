import type { CashDeskRecord, ProviderResult } from "../types";
import { fetchNorvik } from "./norvik";
import { fetchKamkombank } from "./kamkombank";
import { fetchAkibank } from "./akibank";
import { fetchExpobank } from "./expobank";
import { fetchDruzhba } from "./druzhba";
import { fetchSocium } from "./socium";
import { fetchBbr } from "./bbr";
import { fetchBankKazaniRegistry, fetchAkceptRegistry, fetchSdmRegistry } from "./branch-registries";
import { fetchTransstroybank } from "./transstroybank";
import { fetchVneshfinbank } from "./vneshfinbank";

export interface ScannerProviderResult extends ProviderResult {
  desks: CashDeskRecord[];
}

export async function fetchAllOfficialProviders(): Promise<ScannerProviderResult[]> {
  const tasks = [
    { name: "Трансстройбанк", run: fetchTransstroybank },
    { name: "Норвик Банк", run: fetchNorvik },
    { name: "Внешфинбанк", run: fetchVneshfinbank },
    { name: "КАМКОМБАНК", run: fetchKamkombank },
    { name: "АКИБАНК", run: fetchAkibank },
    { name: "Экспобанк", run: fetchExpobank },
    { name: "Банк Дружба", run: fetchDruzhba },
    { name: "Социум-Банк", run: fetchSocium },
    { name: "ББР Банк", run: fetchBbr },
    { name: "Банк Казани — реестр отделений", run: fetchBankKazaniRegistry },
    { name: "Банк Акцепт — реестр отделений", run: fetchAkceptRegistry },
    { name: "СДМ-Банк — реестр отделений", run: fetchSdmRegistry },
  ];
  const providers = await Promise.allSettled(tasks.map(task => task.run()));
  return providers.map((result, index) => {
    const fallbackName = tasks[index]?.name ?? "Банк";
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
