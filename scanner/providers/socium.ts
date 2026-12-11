import type { CashDeskRecord, NormalizedQuote, ProviderResult } from "../types";
import { addMinutes, fetchOfficialHtml, parseRate, textOf } from "./html-utils";

export const SOCIUM_RATES_URL = "https://socium-bank.ru/exchange/";
export const SOCIUM_CONTACTS_URL = "https://socium-bank.ru/contacts/";
const PROVIDER = "Социум-Банк";
const ADAPTER_VERSION = "1.0.0";

export function parseSociumHtml(
  ratesHtml: string,
  contactsHtml: string,
  retrievedAt = new Date().toISOString(),
): ProviderResult & { desks: CashDeskRecord[] } {
  const errors: ProviderResult["errors"] = [];
  const desks: CashDeskRecord[] = [];
  const quotes: NormalizedQuote[] = [];
  const rows = [...ratesHtml.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)];
  const usdRow = rows.map(match => match[1]).find(row => /<b>\s*USD\s*<\/b>/i.test(row));
  const cells = usdRow ? [...usdRow.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(match => textOf(match[1])) : [];
  const bankBuys = parseRate(cells[2]);
  const bankSells = parseRate(cells[3]);
  if (bankBuys === null || bankSells === null) {
    return { provider: PROVIDER, retrievedAt, desks, quotes, errors: [{ message: "Не удалось разобрать USD-строку официальной таблицы Социум-Банка." }] };
  }

  const contactsText = textOf(contactsHtml);
  const officialAddress = /125190,?\s*г\.\s*Москва,?\s*Ленинградский\s*(?:проспект|просп\.|пр\.)?,?\s*д\.\s*80,?\s*к\.\s*16/i.test(contactsText);
  const officialPhone = /783-55-47/.test(contactsText);
  const officialHours = /Валютно-обменные операции\s*Пн\s*-\s*Пт:\s*9:30-17:45/i.test(contactsText);
  if (!officialAddress || !officialPhone || !officialHours) {
    return { provider: PROVIDER, retrievedAt, desks, quotes, errors: [{ message: "Официальная страница контактов не подтвердила адрес, телефон и график валютной кассы Социум-Банка." }] };
  }

  const desk: CashDeskRecord = {
    id: "socium-moscow-main",
    bankName: PROVIDER,
    branchName: "Головной офис",
    address: "125190, г. Москва, Ленинградский проспект, д. 80, корп. 16",
    zone: "ttk_to_mkad",
    latitude: 55.807744,
    longitude: 37.50875,
    phone: "+7 (495) 783-55-47",
    openingHours: "Валютно-обменные операции: Пн–Пт 09:30–17:45; Сб, Вс — выходные",
    active: true,
  };
  desks.push(desk);

  // The official page labels columns from the bank perspective: Покупка = bank_buys,
  // Продажа = bank_sells. Availability is deliberately not a gate.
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
      sourceUrl: SOCIUM_RATES_URL,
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
      notes: "Официальная таблица USD «Покупка/Продажа» сопоставлена с единственным опубликованным московским валютным офисом. Курс справочный; точное наличие суммы и комиссии не опубликованы. Уточнить по телефону. Адаптер v" + ADAPTER_VERSION + ".",
    });
  }
  return { provider: PROVIDER, retrievedAt, desks, quotes, errors };
}

export async function fetchSocium(): Promise<ProviderResult & { desks: CashDeskRecord[] }> {
  const [rates, contacts] = await Promise.all([
    fetchOfficialHtml(SOCIUM_RATES_URL),
    fetchOfficialHtml(SOCIUM_CONTACTS_URL),
  ]);
  return parseSociumHtml(rates.html, contacts.html, rates.retrievedAt);
}
