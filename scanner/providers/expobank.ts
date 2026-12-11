import type { CashDeskRecord, NormalizedQuote, ProviderResult } from "../types";
import { addMinutes, fetchOfficialHtmlWithRussianCa, parseRate, textOf } from "./html-utils";

export const EXPOBANK_URL = "https://www.expobank.ru/service/exchange/";
const PROVIDER = "Экспобанк";
const ADAPTER_VERSION = "1.0.0";

interface ExpoOffice { id: string; name: string; address: string; hours: string; zone: CashDeskRecord["zone"] }
const ZONES: Record<string, CashDeskRecord["zone"]> = {
  "1001196": "ttk_to_mkad", // Профсоюзная, 7/12
  "1001197": "inside_ttk",  // Бизнес-центр «Павелецкий»
  "1001198": "inside_ttk",  // 1-я Тверская-Ямская, 28
  "1001200": "ttk_to_mkad", // Русаковская, 29
};

function field(block: string, role: string): string | null {
  const escaped = role.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = block.match(new RegExp('data-role="' + escaped + '"[^>]*>([\\s\\S]*?)<\\/div>', "i"));
  return match ? textOf(match[1]) : null;
}

function parseRateTables(html: string): Map<string, { bankBuys: number; bankSells: number }> {
  const result = new Map<string, { bankBuys: number; bankSells: number }>();
  const tables = [...html.matchAll(/<table class="b-exchangerates__table"[^>]*data-filial-id="(\d+)"[^>]*>([\s\S]*?)<\/table>/gi)];
  for (const table of tables) {
    const usdRow = table[2].match(/<tr class="_currency" data-currency="USD">([\s\S]*?)<\/tr>/i)?.[1];
    if (!usdRow) continue;
    const values = [...usdRow.matchAll(/<span class="b-exchangerates__rate">([\s\S]*?)<\/span>/gi)]
      .map(match => parseRate(textOf(match[1]))).filter((value): value is number => value !== null);
    if (values.length >= 2) result.set(table[1], { bankBuys: values[0], bankSells: values[1] });
  }
  return result;
}

export function parseExpobankHtml(html: string, retrievedAt = new Date().toISOString()): ProviderResult & { desks: CashDeskRecord[] } {
  const errors: ProviderResult["errors"] = [];
  const desks: CashDeskRecord[] = [];
  const quotes: NormalizedQuote[] = [];
  const ratesById = parseRateTables(html);
  const offices = new Map<string, ExpoOffice>();

  const modalStart = html.indexOf('id="exchange-filial-modal"');
  if (modalStart >= 0) {
    const modal = html.slice(modalStart);
    const markers = [...modal.matchAll(/<div class="b-exchangefilial(?:\s+[^\"]*)?"[^>]*data-filial-id="(\d+)"[^>]*>/gi)];
    markers.forEach((marker, index) => {
      const id = marker[1];
      const block = modal.slice(marker.index!, markers[index + 1]?.index ?? modal.length);
      const name = field(block, "exchange.bycity.filial.name");
      const address = field(block, "exchange.bycity.filial.address");
      const hours = field(block, "exchange.bycity.filial.worktime");
      if (name && address && hours) offices.set(id, { id, name, address, hours, zone: ZONES[id] ?? "unknown" });
    });
  }

  // The currently selected office is rendered above the modal and may not be
  // repeated in the office chooser. Link it to the one visible rate table.
  const visibleTable = [...html.matchAll(/<table class="b-exchangerates__table"[^>]*data-filial-id="(\d+)"[^>]*>/gi)]
    .find(match => !/display\s*:\s*none/i.test(match[0]));
  if (visibleTable) {
    const id = visibleTable[1];
    if (!offices.has(id)) {
      const name = field(html, "exchange.bycity.filial.current.name");
      const address = field(html, "exchange.bycity.filial.current.address");
      const hours = field(html, "exchange.bycity.filial.current.worktime");
      if (name && address && hours) offices.set(id, { id, name, address, hours, zone: ZONES[id] ?? "unknown" });
    }
  }

  for (const [id, office] of offices) {
    const rates = ratesById.get(id);
    if (!rates) {
      errors.push({ branchId: "expobank-" + id, message: "Для офиса Экспобанка отсутствует USD-таблица с привязкой к filial_id." });
      continue;
    }
    const desk: CashDeskRecord = {
      id: "expobank-" + id,
      bankName: PROVIDER,
      branchName: office.name,
      address: office.address,
      zone: office.zone,
      phone: null,
      openingHours: office.hours,
      active: true,
    };
    desks.push(desk);

    // Official table headers explicitly say: "Покупаем — вы продаёте валюту банку"
    // then "Продаём — вы покупаете валюту у банка".
    for (const leg of [
      { operation: "bank_buys" as const, rate: rates.bankBuys },
      { operation: "bank_sells" as const, rate: rates.bankSells },
    ]) {
      quotes.push({
        id: desk.id + "-USD-" + leg.operation + "-" + retrievedAt,
        branchId: desk.id,
        currency: "USD",
        operation: leg.operation,
        rate: leg.rate,
        sourceName: PROVIDER,
        sourceUrl: EXPOBANK_URL,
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
        notes: "Официальная таблица Экспобанка привязана к выбранному офису. Банк предупреждает, что курс справочный и может отличаться в конкретной кассе; при сдаче USD комиссия может зависеть от серии банкнот. Подтвердить точный курс и комиссию перед поездкой. Адаптер v" + ADAPTER_VERSION + ".",
      });
    }
  }

  if (desks.length === 0 && errors.length === 0) {
    errors.push({ message: "На официальной странице Экспобанка не удалось найти офисы и связанные с ними USD-таблицы." });
  }
  return { provider: PROVIDER, retrievedAt, desks, quotes, errors };
}

export async function fetchExpobank(): Promise<ProviderResult & { desks: CashDeskRecord[] }> {
  const result = await fetchOfficialHtmlWithRussianCa(EXPOBANK_URL);
  return parseExpobankHtml(result.html, result.retrievedAt);
}
