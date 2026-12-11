import type { CashDeskRecord, NormalizedQuote, ProviderResult } from "../types";
import { addMinutes, fetchOfficialHtmlWithRussianCa, firstText, parseRate, textOf } from "./html-utils";

export const AKIBANK_RATES_URL = "https://www.akibank.ru/all-courses/";
export const AKIBANK_MOSCOW_BRANCH_URL = "https://www.akibank.ru/bank-branches/moscow/";
const PROVIDER = "АКИБАНК";
const ADAPTER_VERSION = "1.0.0";

export function parseAkibankHtml(
  ratesHtml: string,
  branchHtml: string,
  retrievedAt = new Date().toISOString(),
): ProviderResult & { desks: CashDeskRecord[] } {
  const errors: ProviderResult["errors"] = [];
  const desks: CashDeskRecord[] = [];
  const quotes: NormalizedQuote[] = [];

  const cityStart = ratesHtml.search(/<h4[^>]*>\s*г\.\s*Москва\s*<\/h4>/i);
  if (cityStart < 0) {
    return { provider: PROVIDER, retrievedAt, desks, quotes, errors: [{ message: "На официальной странице АКИБАНКА не найден блок курса для Москвы." }] };
  }
  const afterCity = ratesHtml.slice(cityStart);
  const nextCity = afterCity.slice(1).search(/<div class="col-md-4">/i);
  const cityBlock = nextCity >= 0 ? afterCity.slice(0, nextCity + 1) : afterCity;
  const cityText = textOf(cityBlock);
  const buyMatch = cityText.match(/Покупка\s+([\d.,]+)/i);
  const sellMatch = cityText.match(/Продажа\s+([\d.,]+)/i);
  const bankBuys = parseRate(buyMatch?.[1]);
  const bankSells = parseRate(sellMatch?.[1]);
  if (bankBuys === null || bankSells === null) {
    return { provider: PROVIDER, retrievedAt, desks, quotes, errors: [{ message: "Не удалось разобрать USD-покупку/продажу в официальном московском блоке АКИБАНКА." }] };
  }

  const branchName = firstText(branchHtml, /<h2[^>]*>([\s\S]*?АКИБАНК[\s\S]*?)<\/h2>/i);
  const address = firstText(branchHtml, /<td>\s*Адрес[\s\S]*?<\/td>\s*<td>([\s\S]*?)<\/td>/i);
  const phone = firstText(branchHtml, /<td>\s*Телефон\s*<\/td>\s*<td>([\s\S]*?)<\/td>/i);
  const hours = firstText(branchHtml, /<td>\s*<p>\s*Режим работы\s*<\/p>\s*<\/td>\s*<td>\s*<p>([\s\S]*?)<\/p>/i);
  if (!branchName || !address || !hours) {
    return { provider: PROVIDER, retrievedAt, desks, quotes, errors: [{ message: "Не удалось подтвердить адрес и кассовый график московского офиса АКИБАНКА на официальной странице." }] };
  }

  const desk: CashDeskRecord = {
    id: "akibank-moscow-7",
    bankName: PROVIDER,
    branchName,
    address,
    zone: "ttk_to_mkad",
    phone: phone ? textOf(phone) : null,
    openingHours: textOf(hours),
    active: true,
  };
  desks.push(desk);

  // On the bank's Moscow rate block, "Покупка" is the bank buying USD;
  // "Продажа" is the bank selling USD. Moscow has one published cash office.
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
      sourceUrl: AKIBANK_RATES_URL,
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
      notes: "Официальный московский курс сопоставлен с единственным опубликованным московским кассовым офисом АКИБАНКА. Время публикации и остаток наличных не указаны; уточнить курс и сумму в кассе. Адаптер v" + ADAPTER_VERSION + ".",
    });
  }
  return { provider: PROVIDER, retrievedAt, desks, quotes, errors };
}

export async function fetchAkibank(): Promise<ProviderResult & { desks: CashDeskRecord[] }> {
  const [rates, branch] = await Promise.all([
    fetchOfficialHtmlWithRussianCa(AKIBANK_RATES_URL),
    fetchOfficialHtmlWithRussianCa(AKIBANK_MOSCOW_BRANCH_URL),
  ]);
  return parseAkibankHtml(rates.html, branch.html, rates.retrievedAt);
}
