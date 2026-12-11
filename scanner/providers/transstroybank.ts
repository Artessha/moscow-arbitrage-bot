import type { CashDeskRecord, NormalizedQuote, ProviderResult } from "../types";
import { addMinutes, attrOf, fetchOfficialHtml, firstText, parseRate, textOf } from "./html-utils";

export const TRANSSTROYBANK_URL = "https://www.transstroybank.ru/chastnym-klientam/currency-exchange/moskva/";
const PROVIDER = "Трансстройбанк";
const ADAPTER_VERSION = "1.0.0";

// Only addresses manually reviewed as being inside the Third Transport Ring are enabled.
const INSIDE_TTK = new Set([
  "312", "13037", "13822", "15716", "14344", "10453", "14565", "15403",
  "15468", "12963", "14474", "12172", "13334", "15265", "509", "15145",
  "10885", "13238", "12129", "13094", "14479", "14897", "6596", "9436",
]);

function officeBlocks(html: string): string[] {
  const starts = [...html.matchAll(/<div class="currency-table--item"[^>]*data-office-id="\d+"[^>]*>/g)];
  return starts.map((match, index) => html.slice(match.index!, starts[index + 1]?.index ?? html.length));
}

export function parseTransstroybankHtml(html: string, retrievedAt = new Date().toISOString()): ProviderResult & { desks: CashDeskRecord[] } {
  const desks: CashDeskRecord[] = [];
  const quotes: NormalizedQuote[] = [];
  const errors: ProviderResult["errors"] = [];

  for (const block of officeBlocks(html)) {
    const openingTag = block.slice(0, block.indexOf(">") + 1);
    const officeId = attrOf(openingTag, "data-office-id");
    const name = firstText(block, /<h3 class="currency-table--item__header">([\s\S]*?)<\/h3>/i);
    const address = firstText(block, /class="v21-p--address"[^>]*>([\s\S]*?)<\/p>/i);
    if (!officeId || !name || !address) {
      errors.push({ message: "Не удалось прочитать ID, название или адрес кассы Трансстройбанка." });
      continue;
    }

    const deskId = "tsb-" + officeId;
    const desk: CashDeskRecord = {
      id: deskId,
      bankName: PROVIDER,
      branchName: name,
      address,
      zone: INSIDE_TTK.has(officeId) ? "inside_ttk" : "unknown",
      phone: firstText(block, /class="v21-p--phone_link"[^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i),
      openingHours: [...block.matchAll(/class="v21-p--hours_add[^"]*"[^>]*>([\s\S]*?)<\/p>/gi)]
        .map(match => textOf(match[1])).filter(Boolean).join("; ") || null,
      active: true,
    };
    desks.push(desk);

    const rowStart = block.search(/<div class="currency-table--item__exchange_grid[^"]*"[^>]*data-curr="USD"/i);
    const row = rowStart >= 0 ? block.slice(rowStart, block.indexOf("</div>", rowStart) + 6 + 2500) : block;
    // Official labels are from the customer's perspective:
    // "Продать" = client sells USD to bank => bank_buys.
    // "Купить" = client buys USD from bank => bank_sells.
    const bankBuys = parseRate(firstText(row, /class="v21-exchange-table__value--buy-value"[^>]*>([\s\S]*?)<\/span>/i));
    const bankSells = parseRate(firstText(row, /class="v21-exchange-table__value--sell-value"[^>]*>([\s\S]*?)<\/span>/i));
    if (bankBuys === null || bankSells === null) {
      errors.push({ branchId: deskId, message: "USD-курс отсутствует или изменился формат официальной страницы." });
      continue;
    }

    const legs = [
      { operation: "bank_buys" as const, rate: bankBuys, sourceLabel: "Продать (клиент продаёт USD банку)" },
      { operation: "bank_sells" as const, rate: bankSells, sourceLabel: "Купить (клиент покупает USD у банка)" },
    ];
    for (const leg of legs) {
      quotes.push({
        id: deskId + "-USD-" + leg.operation + "-" + retrievedAt,
        branchId: deskId,
        currency: "USD",
        operation: leg.operation,
        rate: leg.rate,
        sourceName: PROVIDER,
        sourceUrl: TRANSSTROYBANK_URL,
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
        notes: "Метка источника: " + leg.sourceLabel + ". Комиссия зависит от типа/серии банкнот. Адаптер v" + ADAPTER_VERSION + ".",
      });
    }
  }

  return { provider: PROVIDER, retrievedAt, desks, quotes, errors };
}

export async function fetchTransstroybank(): Promise<ProviderResult & { desks: CashDeskRecord[] }> {
  const result = await fetchOfficialHtml(TRANSSTROYBANK_URL);
  return parseTransstroybankHtml(result.html, result.retrievedAt);
}
