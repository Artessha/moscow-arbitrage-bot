import { request as httpsRequest, Agent } from "node:https";
import { rootCertificates } from "node:tls";
import { RUSSIAN_TRUSTED_ROOT_CA, RUSSIAN_TRUSTED_SUB_CA } from "./russian-ca";
import type { CashDeskRecord, NormalizedQuote, ProviderResult } from "../types";
import { addMinutes } from "./html-utils";

export const BBR_GRAPHQL_URL = "https://bbr.ru/graphql/";
const PROVIDER = "ББР Банк";
const trustedAgent = new Agent({ ca: [...rootCertificates, RUSSIAN_TRUSTED_ROOT_CA, RUSSIAN_TRUSTED_SUB_CA], keepAlive: true });

const OFFICES_QUERY = `query getOfficesWithRates($citySlug: String!) {
  officesWithRates(citySlug: $citySlug) { id name shortName address latitude longitude enabled servicingForIndividuals { startDayOfWeek endDayOfWeek startTime endTime } contacts { name phoneNumber } }
}`;
const RATES_QUERY = `query getRates($rateType: RateTypeEnum, $citySlug: String, $officeId: Int) {
  rates(noPagination: true, rateType: $rateType, citySlug: $citySlug, officeId: $officeId) {
    actualAt elements { id rateType fromCurrency { code } toCurrency { code } buyRate sellRate lot }
  }
}`;

type BbrOffice = { id: number; name: string; shortName?: string | null; address: string; latitude?: number | null; longitude?: number | null; enabled?: boolean; servicingForIndividuals?: { startDayOfWeek: string; endDayOfWeek?: string | null; startTime: string; endTime: string }[]; contacts?: { name?: string | null; phoneNumber: string }[] };
type BbrRate = { id: number; rateType: string; fromCurrency?: { code?: string }; toCurrency?: { code?: string }; buyRate: number; sellRate: number; lot?: number };
type GraphqlEnvelope<T> = { data?: T; errors?: { message?: string }[] };

function postGraphql<T>(query: string, variables: Record<string, string | number>): Promise<T> {
  const body = JSON.stringify({ query, variables });
  return new Promise((resolve, reject) => {
    const request = httpsRequest(BBR_GRAPHQL_URL, {
      method: "POST",
      agent: trustedAgent,
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        "user-agent": "MoscowArbitrageBot/1.0 (+official-source cash quote monitoring)",
        "content-length": Buffer.byteLength(body),
      },
    }, response => {
      const chunks: Buffer[] = [];
      response.on("data", chunk => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
      response.on("error", reject);
      response.on("end", () => {
        const raw = Buffer.concat(chunks).toString("utf8");
        if ((response.statusCode ?? 0) !== 200) return reject(new Error("BBR official GraphQL returned HTTP " + response.statusCode));
        try {
          const parsed = JSON.parse(raw) as GraphqlEnvelope<T>;
          if (parsed.errors?.length) return reject(new Error("BBR GraphQL: " + parsed.errors.map(error => error.message ?? "unknown error").join("; ")));
          if (!parsed.data) return reject(new Error("BBR GraphQL response has no data"));
          resolve(parsed.data);
        } catch (error) {
          reject(error instanceof Error ? error : new Error(String(error)));
        }
      });
    });
    request.setTimeout(20_000, () => request.destroy(new Error("BBR GraphQL request timed out")));
    request.on("error", reject);
    request.end(body);
  });
}

function formatBbrHours(office: BbrOffice): string | null {
  const dayNames: Record<string, string> = { MONDAY: "Пн", TUESDAY: "Вт", WEDNESDAY: "Ср", THURSDAY: "Чт", FRIDAY: "Пт", SATURDAY: "Сб", SUNDAY: "Вс" };
  const entries = office.servicingForIndividuals ?? [];
  if (!entries.length) return null;
  const unique = new Set<string>();
  for (const entry of entries) {
    const start = entry.startTime.match(/(\d{2}:\d{2})/)?.[1];
    const end = entry.endTime.match(/(\d{2}:\d{2})/)?.[1];
    if (!start || !end) continue;
    const first = dayNames[entry.startDayOfWeek] ?? entry.startDayOfWeek;
    const last = entry.endDayOfWeek ? dayNames[entry.endDayOfWeek] ?? entry.endDayOfWeek : first;
    unique.add(`${first}${last !== first ? "–" + last : ""} ${start}–${end}`);
  }
  return unique.size ? [...unique].join("; ") : null;
}

function parseBbrTimestamp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return null;
  const [, year, month, day, hour, minute, second = "00"] = match;
  const iso = `${year}-${month}-${day}T${hour}:${minute}:${second}+03:00`;
  return Number.isFinite(Date.parse(iso)) ? new Date(iso).toISOString() : null;
}

export function parseBbrData(
  offices: BbrOffice[],
  ratesByOffice: { officeId: number; actualAt?: string | null; rates: BbrRate[] }[],
  retrievedAt = new Date().toISOString(),
): ProviderResult & { desks: CashDeskRecord[] } {
  const desks: CashDeskRecord[] = [];
  const quotes: NormalizedQuote[] = [];
  const errors: ProviderResult["errors"] = [];
  const knownZones: Record<number, CashDeskRecord["zone"]> = { 2: "inside_ttk", 5: "inside_ttk", 37: "ttk_to_mkad" };
  const allowedOfficeIds = new Set([2, 5, 37]);

  for (const office of offices) {
    if (!allowedOfficeIds.has(office.id)) continue;
    if (!office.address || !/Москва/i.test(office.address)) {
      errors.push({ branchId: String(office.id), message: "BBR office address is missing or not Moscow; office excluded." });
      continue;
    }
    const deskId = `bbr-${office.id}`;
    const desk: CashDeskRecord = {
      id: deskId,
      bankName: PROVIDER,
      branchName: office.name,
      address: office.address,
      zone: knownZones[office.id],
      phone: office.contacts?.find(contact => contact.phoneNumber)?.phoneNumber ?? null,
      openingHours: formatBbrHours(office),
      latitude: typeof office.latitude === "number" ? office.latitude : null,
      longitude: typeof office.longitude === "number" ? office.longitude : null,
      active: office.enabled !== false,
    };
    desks.push(desk);

    const branchRates = ratesByOffice.find(item => item.officeId === office.id);
    const usd = branchRates?.rates.find(rate => rate.rateType === "CASH_EXCHANGE" && rate.fromCurrency?.code === "USD" && rate.toCurrency?.code === "RUB");
    if (!usd || !Number.isFinite(usd.buyRate) || !Number.isFinite(usd.sellRate) || usd.buyRate <= 0 || usd.sellRate <= 0 || usd.buyRate >= usd.sellRate) {
      errors.push({ branchId: deskId, message: "BBR official office-specific USD cash rate is missing or invalid." });
      continue;
    }
    const publishedAt = parseBbrTimestamp(branchRates?.actualAt);
    for (const leg of [
      { operation: "bank_buys" as const, rate: usd.buyRate },
      { operation: "bank_sells" as const, rate: usd.sellRate },
    ]) {
      quotes.push({
        id: `${deskId}-USD-${leg.operation}-${retrievedAt}`,
        branchId: deskId,
        currency: "USD",
        operation: leg.operation,
        rate: leg.rate,
        sourceName: PROVIDER,
        sourceUrl: BBR_GRAPHQL_URL,
        sourceType: "official_api",
        sourcePublishedAt: publishedAt,
        retrievedAt,
        expiresAt: addMinutes(publishedAt ?? retrievedAt, 5),
        branchSpecific: true,
        availability: "unknown",
        availableAmountUsd: null,
        flatFeeRub: 0,
        flatFeeKnown: false,
        feePerUsd: 0,
        status: "published",
        notes: "Официальный GraphQL-запрос CASH_EXCHANGE выполнен с officeId=" + office.id + ". Банк заявляет наличие USD банкнот серии NexGen во всех офисах, но точный остаток и применимость к нужной сумме не подтверждены. Комиссия не опубликована; уточнить в кассе. Покупка = банк покупает USD, продажа = банк продаёт USD.",
      });
    }
  }
  return { provider: PROVIDER, retrievedAt, desks, quotes, errors };
}

export async function fetchBbr(): Promise<ProviderResult & { desks: CashDeskRecord[] }> {
  const retrievedAt = new Date().toISOString();
  const officeData = await postGraphql<{ officesWithRates?: BbrOffice[] }>(OFFICES_QUERY, { citySlug: "moskva" });
  const offices = officeData.officesWithRates ?? [];
  if (!offices.length) throw new Error("BBR official API returned no Moscow offices with exchange rates.");
  const ratesByOffice = await Promise.all(offices.filter(office => [2, 5, 37].includes(office.id)).map(async office => {
    const data = await postGraphql<{ rates?: { actualAt?: string | null; elements?: BbrRate[] } }>(RATES_QUERY, {
      rateType: "CASH_EXCHANGE",
      citySlug: "moskva",
      officeId: office.id,
    });
    return { officeId: office.id, actualAt: data.rates?.actualAt ?? null, rates: data.rates?.elements ?? [] };
  }));
  return parseBbrData(offices, ratesByOffice, retrievedAt);
}
