import type { CashDeskRecord, NormalizedQuote, ProviderResult } from "../types";
import { addMinutes, parseRate } from "./html-utils";

export const KAMKOMBANK_EXCHANGE_URL = "https://backbron.kamkombank.ru/v1/currency/exchange";
export const KAMKOMBANK_OFFICES_URL = "https://backbron.kamkombank.ru/v1/order/address-list";
const PROVIDER = "КАМКОМБАНК";
const ADAPTER_VERSION = "1.0.0";

interface KamCurrency { currency_name?: string; buy?: string | number; sell?: string | number }
interface KamExchangeRow { address?: string; address_id?: number; currencies?: KamCurrency[] }
interface KamExchangeResponse { date?: string; result?: KamExchangeRow[] }
interface KamSchedule { weekday?: string; is_work_day?: boolean; work_hours?: { opening_hour?: string; closing_hour?: string } }
interface KamOffice { id?: number; address_name?: string; city?: string; schedules?: KamSchedule[]; lat?: string; lon?: string }

// Only manually reviewed offices are classified inside the TTK. The remaining
// Moscow offices with coordinates are treated as the outer TTK-to-MKAD zone.
const INSIDE_TTK = new Set(["10530", "10532", "10543", "10548", "10552", "10559", "10560"]);
const MOSCOW_OFFICE_IDS = new Set([
  "10528", "10529", "10530", "10531", "10532", "10533", "10534", "10535", "10536",
  "10537", "10538", "10539", "10540", "10541", "10542", "10543", "10544", "10545",
  "10546", "10547", "10548", "10549", "10550", "10551", "10552", "10553", "10554",
  "10555", "10556", "10557", "10558", "10559", "10560", "10561", "10609",
]);
const WEEKDAY_SHORT: Record<string, string> = {
  "Понедельник": "Пн", "Вторник": "Вт", "Среда": "Ср", "Четверг": "Чт",
  "Пятница": "Пт", "Суббота": "Сб", "Воскресенье": "Вс",
};

function openingHours(schedules: KamSchedule[] | undefined): string | null {
  if (!schedules?.length) return null;
  const lines = schedules.map(item => {
    const day = WEEKDAY_SHORT[item.weekday ?? ""];
    if (!day) return null;
    if (!item.is_work_day || !item.work_hours?.opening_hour || !item.work_hours?.closing_hour) return day + " — выходной";
    return day + " " + item.work_hours.opening_hour + "–" + item.work_hours.closing_hour;
  }).filter((line): line is string => !!line);
  return lines.length ? lines.join("; ") : null;
}

export function parseKamkombankData(
  exchange: KamExchangeResponse,
  offices: KamOffice[],
  retrievedAt = new Date().toISOString(),
): ProviderResult & { desks: CashDeskRecord[] } {
  const officeById = new Map(offices.filter(o => typeof o.id === "number").map(o => [String(o.id), o]));
  const desks: CashDeskRecord[] = [];
  const quotes: NormalizedQuote[] = [];
  const errors: ProviderResult["errors"] = [];

  for (const row of exchange.result ?? []) {
    const id = String(row.address_id ?? "");
    if (!MOSCOW_OFFICE_IDS.has(id) || !row.address?.startsWith("Москва")) continue;
    const office = officeById.get(id);
    if (!office) {
      errors.push({ branchId: "kamkom-" + id, message: "Нет официального расписания/координат кассы в address-list API." });
      continue;
    }
    const usd = row.currencies?.find(currency => currency.currency_name === "Доллар США");
    const bankBuys = parseRate(usd?.buy == null ? null : String(usd.buy));
    const bankSells = parseRate(usd?.sell == null ? null : String(usd.sell));
    const deskId = "kamkom-" + id;
    const lat = office.lat == null ? null : Number(office.lat);
    const lon = office.lon == null ? null : Number(office.lon);
    const hasCoordinates = Number.isFinite(lat) && Number.isFinite(lon);
    const desk: CashDeskRecord = {
      id: deskId,
      bankName: PROVIDER,
      branchName: office.address_name ?? row.address,
      address: row.address,
      zone: !hasCoordinates ? "unknown" : INSIDE_TTK.has(id) ? "inside_ttk" : "ttk_to_mkad",
      phone: null,
      openingHours: openingHours(office.schedules),
      latitude: hasCoordinates ? lat : null,
      longitude: hasCoordinates ? lon : null,
      active: true,
    };
    desks.push(desk);

    if (bankBuys === null || bankSells === null) {
      errors.push({ branchId: deskId, message: "В официальном API отсутствует корректная пара USD buy/sell." });
      continue;
    }

    // API semantics are bank-perspective: buy = bank buys USD from the client;
    // sell = bank sells USD to the client. Never reverse these fields.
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
        sourceUrl: KAMKOMBANK_EXCHANGE_URL,
        sourceType: "official_api",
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
        notes: "Официальный API КАМКОМБАНКА: курс привязан к address_id конкретного офиса. Время публикации и остаток наличных не раскрыты; наличие, итоговый курс и возможную комиссию подтвердить в кассе. Адаптер v" + ADAPTER_VERSION + ".",
      });
    }
  }

  if (desks.length === 0 && errors.length === 0) {
    errors.push({ message: "Официальный API КАМКОМБАНКА не вернул московские кассы; проверьте формат ответа." });
  }
  return { provider: PROVIDER, retrievedAt, desks, quotes, errors };
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: {
      "user-agent": "MoscowArbitrageBot/1.0 (+official-source cash quote monitoring)",
      accept: "application/json",
      origin: "https://bron.kamkombank.ru",
      referer: "https://bron.kamkombank.ru/",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(25_000),
  });
  if (!response.ok) throw new Error("Official API returned HTTP " + response.status + ": " + url);
  return response.json() as Promise<T>;
}

export async function fetchKamkombank(): Promise<ProviderResult & { desks: CashDeskRecord[] }> {
  const hour = Number(new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Moscow", hour: "2-digit", hourCycle: "h23",
  }).format(new Date()));
  const [exchange, offices] = await Promise.all([
    fetchJson<KamExchangeResponse>(KAMKOMBANK_EXCHANGE_URL),
    fetchJson<KamOffice[]>(KAMKOMBANK_OFFICES_URL + "?currentHour=" + hour + "&city=1"),
  ]);
  return parseKamkombankData(exchange, offices, new Date().toISOString());
}
