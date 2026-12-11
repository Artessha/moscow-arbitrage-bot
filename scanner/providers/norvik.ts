import type { CashDeskRecord, NormalizedQuote, ProviderResult } from "../types";
import { addMinutes, attrOf, fetchOfficialHtml, firstText, parseMoscowDate, parseRate, textOf } from "./html-utils";

export const NORVIK_URL = "https://norvikbank.ru/retail/currency/usd/";
const PROVIDER = "Норвик Банк";
const ADAPTER_VERSION = "1.0.0";
const INSIDE_TTK = new Set(["1", "2", "4"]);

function officeBlocks(html: string): string[] {
  const starts = [...html.matchAll(/<div class="office-item"[^>]*>/g)];
  return starts.map((match, index) => html.slice(match.index!, starts[index + 1]?.index ?? html.length));
}

function availabilityFrom(block: string): { availability: "available" | "unavailable" | "unknown"; amount: number | null; note: string } {
  const raw = firstText(block, /class="office-item__availability"[^>]*>([\s\S]*?)<\/div>/i) ?? "";
  if (/нет\s+в\s+наличии|отсутствует|недоступн/i.test(raw)) return { availability: "unavailable", amount: null, note: textOf(raw) };
  // "больше 5 000 $" is a lower bound, not proof that the full transaction amount is available.
  if (/USD\s*[–-]\s*больше/i.test(raw)) return { availability: "unknown", amount: null, note: textOf(raw) };
  const exact = raw.match(/USD\s*[–-]\s*(\d[\d\s]*)\s*\$/i);
  if (exact) {
    const amount = Number(exact[1].replace(/\s/g, ""));
    if (Number.isFinite(amount) && amount > 0) return { availability: "available", amount, note: textOf(raw) };
  }
  return { availability: "unknown", amount: null, note: textOf(raw) };
}

export function parseNorvikHtml(html: string, retrievedAt = new Date().toISOString()): ProviderResult & { desks: CashDeskRecord[] } {
  const desks: CashDeskRecord[] = [];
  const quotes: NormalizedQuote[] = [];
  const errors: ProviderResult["errors"] = [];

  for (const block of officeBlocks(html)) {
    const tableStart = block.search(/<div role="table"[^>]*class="office-item-currencies"/i);
    if (tableStart < 0) continue;
    const table = block.slice(tableStart);
    const tableTag = table.slice(0, table.indexOf(">") + 1);
    const officeId = attrOf(tableTag, "data-office-id");
    const name = firstText(block, /<h2 class="office-item__title"[^>]*>([\s\S]*?)<\/h2>/i);
    const address = firstText(block, /class="office-item__address-text"[^>]*>([\s\S]*?)<\/p>/i);
    if (!officeId || !name || !address) {
      errors.push({ message: "Не удалось прочитать ID, название или адрес кассы Норвик Банка." });
      continue;
    }

    const deskId = "norvik-" + officeId;
    const availability = availabilityFrom(block);
    const desk: CashDeskRecord = {
      id: deskId,
      bankName: PROVIDER,
      branchName: name,
      address,
      zone: INSIDE_TTK.has(officeId) ? "inside_ttk" : "unknown",
      phone: null,
      openingHours: firstText(block, /class="office-item__worktime"[^>]*>([\s\S]*?)<\/div>/i),
      active: true,
    };
    if (desk.openingHours) desk.openingHours = textOf(desk.openingHours);
    desks.push(desk);

    const row = table.match(/<div role="row"[^>]*data-currency="USD"[^>]*>[\s\S]*?<\/div>\s*<\/div>/i)?.[0] ?? table;
    // Norvik labels rate-type from the bank's perspective.
    const bankBuys = parseRate(row.match(/data-rate-type="buy"[^>]*data-rate="([^"]+)"/i)?.[1]);
    const bankSells = parseRate(row.match(/data-rate-type="sell"[^>]*data-rate="([^"]+)"/i)?.[1]);
    const publishedRaw = attrOf(tableTag, "data-updated-at")
      ?? attrOf(row.slice(0, row.indexOf(">") + 1), "data-updated-at");
    const sourcePublishedAt = parseMoscowDate(publishedRaw);

    if (bankBuys === null || bankSells === null) {
      errors.push({ branchId: deskId, message: "USD-курс отсутствует или изменился формат официальной страницы." });
      continue;
    }
    if (!sourcePublishedAt) {
      errors.push({ branchId: deskId, message: "Не удалось разобрать время обновления курса; котировки сохраняются с коротким TTL." });
    }

    for (const leg of [
      { operation: "bank_buys" as const, rate: bankBuys },
      { operation: "bank_sells" as const, rate: bankSells },
    ]) {
      quotes.push({
        id: deskId + "-USD-" + leg.operation + "-" + retrievedAt,
        branchId: deskId,
        currency: "USD",
        operation: leg.operation,
        rate: leg.rate,
        sourceName: PROVIDER,
        sourceUrl: NORVIK_URL,
        sourceType: "official_site",
        sourcePublishedAt,
        retrievedAt,
        expiresAt: addMinutes(retrievedAt, 5),
        branchSpecific: true,
        availability: availability.availability,
        availableAmountUsd: availability.amount,
        flatFeeRub: 0,
        flatFeeKnown: false,
        feePerUsd: 0,
        status: "published",
        notes: "Опубликованное наличие: " + (availability.note || "не указано") + ". Требуется подтверждение кассы по телефону. Адаптер v" + ADAPTER_VERSION + ".",
      });
    }
  }

  return { provider: PROVIDER, retrievedAt, desks, quotes, errors };
}

export async function fetchNorvik(): Promise<ProviderResult & { desks: CashDeskRecord[] }> {
  const result = await fetchOfficialHtml(NORVIK_URL);
  return parseNorvikHtml(result.html, result.retrievedAt);
}
