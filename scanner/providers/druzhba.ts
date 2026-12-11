import type { CashDeskRecord, NormalizedQuote, ProviderResult } from "../types";
import { addMinutes, fetchOfficialHtml, parseRate, textOf } from "./html-utils";

export const DRUZHBA_RATES_URL = "https://bankd.ru/chastnym-litsam/obmen-valyuty/?city=2140&spb=N";
export const DRUZHBA_CONTACTS_URL = "https://bankd.ru/contacts/?city=2140";
const PROVIDER = "Банк Дружба";
const ADAPTER_VERSION = "1.0.0";

interface BranchDefinition { tabId: string; id: string; name: string; address: string; phone: string; zone: CashDeskRecord["zone"] }
const BRANCHES: BranchDefinition[] = [
  {
    tabId: "1", id: "druzhba-vorontsovsky", name: "Московский филиал «Воронцовский»",
    address: "109044, г. Москва, ул. Воронцовская, д. 4, стр. 1", phone: "+7 (495) 419-28-13", zone: "inside_ttk",
  },
  {
    tabId: "2", id: "druzhba-nikolsky", name: "Дополнительный офис «Никольский»",
    address: "109012, г. Москва, ул. Никольская, д. 19-21/1", phone: "+7 (495) 646-72-13", zone: "inside_ttk",
  },
];

export function parseDruzhbaHtml(
  html: string,
  contactsHtml: string,
  retrievedAt = new Date().toISOString(),
): ProviderResult & { desks: CashDeskRecord[] } {
  const errors: ProviderResult["errors"] = [];
  const desks: CashDeskRecord[] = [];
  const quotes: NormalizedQuote[] = [];
  const markers = [...html.matchAll(/<div class="tab(?:\s+tab--hidden)?" data-id="(\d+)"[^>]*>/gi)];
  const contactsText = textOf(contactsHtml);

  for (const branch of BRANCHES) {
    const markerIndex = markers.findIndex(marker => marker[1] === branch.tabId);
    if (markerIndex < 0) {
      errors.push({ branchId: branch.id, message: "На официальной странице обмена не найден блок курса соответствующей московской кассы." });
      continue;
    }
    const marker = markers[markerIndex];
    const block = html.slice(marker.index!, markers[markerIndex + 1]?.index ?? html.length);
    const usdRow = [...block.matchAll(/<tr>([\s\S]*?)<\/tr>/gi)]
      .map(match => match[1]).find(row => /<span>\s*USD\s*<\/span>/i.test(row));
    const prices = usdRow
      ? [...usdRow.matchAll(/<span class="body__price">([\s\S]*?)<\/span>/gi)].map(match => parseRate(textOf(match[1]))).filter((value): value is number => value !== null)
      : [];
    if (prices.length < 2) {
      errors.push({ branchId: branch.id, message: "Не удалось разобрать пару USD «Покупка/Продажа» для московского офиса." });
      continue;
    }

    const schedule = branch.tabId === "1"
      ? "Пн–Чт 09:30–17:30; Пт 09:30–16:30; Сб, Вс — выходной"
      : "Ежедневно 10:00–21:00";
    const officialContactCheck = branch.tabId === "1"
      ? /Воронцовская[\s\S]{0,180}419-28-13/i.test(contactsText)
      : /Никольский[\s\S]{0,180}646-72-13/i.test(contactsText);
    if (!officialContactCheck) {
      errors.push({ branchId: branch.id, message: "Контакт московской кассы не подтверждён на официальной странице контактов." });
      continue;
    }

    const desk: CashDeskRecord = {
      id: branch.id,
      bankName: PROVIDER,
      branchName: branch.name,
      address: branch.address,
      zone: branch.zone,
      phone: branch.phone,
      openingHours: schedule,
      active: true,
    };
    desks.push(desk);

    // The branch tabs label the columns "Покупка" and "Продажа" from the
    // bank's perspective: bank buys USD from the customer, then sells USD.
    for (const leg of [
      { operation: "bank_buys" as const, rate: prices[0] },
      { operation: "bank_sells" as const, rate: prices[1] },
    ]) {
      quotes.push({
        id: desk.id + "-USD-" + leg.operation + "-" + retrievedAt,
        branchId: desk.id,
        currency: "USD",
        operation: leg.operation,
        rate: leg.rate,
        sourceName: PROVIDER,
        sourceUrl: DRUZHBA_RATES_URL,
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
        notes: "Официальная страница показывает отдельную USD-таблицу для вкладки конкретного офиса. Банк предупреждает, что курс справочный и может меняться в течение дня; уточнить сумму и курс по телефону. Адаптер v" + ADAPTER_VERSION + ".",
      });
    }
  }

  if (desks.length === 0 && errors.length === 0) errors.push({ message: "Официальная страница Банка Дружба не вернула московские кассы." });
  return { provider: PROVIDER, retrievedAt, desks, quotes, errors };
}

export async function fetchDruzhba(): Promise<ProviderResult & { desks: CashDeskRecord[] }> {
  const [rates, contacts] = await Promise.all([
    fetchOfficialHtml(DRUZHBA_RATES_URL),
    fetchOfficialHtml(DRUZHBA_CONTACTS_URL),
  ]);
  return parseDruzhbaHtml(rates.html, contacts.html, rates.retrievedAt);
}
