import type { CashDeskRecord, NormalizedQuote, ProviderResult } from "../types";
import { addMinutes, fetchOfficialHtml, parseRate, textOf } from "./html-utils";

export const VNESHFIBANK_URL = "https://www.vfbank.ru/rates/all/";
const PROVIDER = "Внешфинбанк";
const ADAPTER_VERSION = "1.0.0";

const BRANCHES: Record<string, { id: string; zone: CashDeskRecord["zone"]; phone: string; hours: string }> = {
  "ул. Пятницкая, д.55/25, стр.4": {
    id: "vf-central",
    zone: "inside_ttk",
    phone: "+7 (495) 256-80-20",
    hours: "Пн–Пт 9:15–20:00; Сб 10:00–20:00; Вс 10:00–18:30",
  },
  "Рязанский проспект, дом 77": {
    id: "vf-ryazansky",
    zone: "ttk_to_mkad",
    phone: "+7 (495) 256-80-20",
    hours: "Пн–Пт 09:30–20:00; Сб 10:00–20:00; Вс 10:00–18:30; перерыв 14:00–14:30",
  },
  "ул. Митинская д.25": {
    id: "vf-mitino",
    zone: "outside_mkad",
    phone: "+7 (495) 256-80-20",
    hours: "Пн–Пт 09:30–20:00; Сб 10:00–20:00; Вс 10:00–18:30",
  },
};

function cellsOf(row: string): string[] {
  return [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(match => textOf(match[1]));
}

export function parseVneshfinbankHtml(html: string, retrievedAt = new Date().toISOString()): ProviderResult & { desks: CashDeskRecord[] } {
  const desks: CashDeskRecord[] = [];
  const quotes: NormalizedQuote[] = [];
  const errors: ProviderResult["errors"] = [];
  const tbody = html.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i)?.[1] ?? "";
  const rows = [...tbody.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)];

  for (const match of rows) {
    const cells = cellsOf(match[1]);
    if (cells.length < 5 || cells[1].trim().toLowerCase() !== "москва") continue;
    const branchName = cells[0];
    const address = cells[2];
    const branch = Object.entries(BRANCHES).find(([addressKey]) => address.toLowerCase().includes(addressKey.toLowerCase()));
    if (!branch) {
      errors.push({ message: "Обнаружена новая московская касса Внешфинбанка без проверенного ID/зоны: " + address });
      continue;
    }

    // The official USD columns are ordered "покупка" then "продажа"
    // from the bank's perspective: bank_buys, then bank_sells.
    const bankBuys = parseRate(cells[3]);
    const bankSells = parseRate(cells[4]);
    if (bankBuys === null || bankSells === null) {
      errors.push({ branchId: branch[1].id, message: "USD-курс отсутствует или изменился формат таблицы Внешфинбанка." });
      continue;
    }

    const desk: CashDeskRecord = {
      id: branch[1].id,
      bankName: PROVIDER,
      branchName,
      address,
      zone: branch[1].zone,
      phone: branch[1].phone,
      openingHours: branch[1].hours,
      active: true,
    };
    desks.push(desk);

    for (const leg of [
      { operation: "bank_buys" as const, rate: bankBuys },
      { operation: "bank_sells" as const, rate: bankSells },
    ]) {
      quotes.push({
        id: desk.id + "-USD-" + leg.operation + "-" + retrievedAt,
        branchId: desk.id,
        currency: "USD",
        operation: leg.operation,
        rate: leg.rate,
        sourceName: PROVIDER,
        sourceUrl: VNESHFIBANK_URL,
        sourceType: "official_site",
        sourcePublishedAt: null,
        retrievedAt,
        expiresAt: addMinutes(retrievedAt, 5),
        branchSpecific: true,
        availability: "unknown",
        availableAmountUsd: null,
        flatFeeRub: 0,
        flatFeeKnown: false,
        feePerUsd: 0,
        status: "published",
        notes: "Официальная таблица отделений: покупка банком = bank_buys; продажа банком = bank_sells. Комиссия и наличие не указаны. Адаптер v" + ADAPTER_VERSION + ".",
      });
    }
  }

  if (desks.length === 0 && errors.length === 0) {
    errors.push({ message: "В официальной таблице не найдены московские отделения; проверьте структуру страницы." });
  }
  return { provider: PROVIDER, retrievedAt, desks, quotes, errors };
}

export async function fetchVneshfinbank(): Promise<ProviderResult & { desks: CashDeskRecord[] }> {
  const result = await fetchOfficialHtml(VNESHFIBANK_URL);
  return parseVneshfinbankHtml(result.html, result.retrievedAt);
}
