import type { CashDeskRecord, ProviderResult } from "../types";
import { fetchOfficialHtml, textOf } from "./html-utils";

const CBR_BANKS = {
  bankKazani: { name: "Банк Казани", url: "https://www.cbr.ru/finorg/foinfo/branches/?id=1315037840643" },
  akcept: { name: "Банк Акцепт", url: "https://www.cbr.ru/finorg/foinfo/branches/?id=1315037839678" },
  sdm: { name: "СДМ-Банк", url: "https://www.cbr.ru/finorg/foinfo/branches/?id=1315037838564" },
} as const;

type RegistryBank = keyof typeof CBR_BANKS;
type RegistryRow = { code: string; name: string; address: string };

export function parseCbrBranchRegistry(html: string): RegistryRow[] {
  const rows: RegistryRow[] = [];
  for (const rowMatch of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...rowMatch[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(cell => textOf(cell[1]));
    if (cells.length < 4) continue;
    const [code, name, , address] = cells;
    if (!/Москва/i.test(address)) continue;
    rows.push({ code: code.trim(), name: name.trim().replace(/^"|"$/g, ""), address: address.trim() });
  }
  return rows;
}

function zoneFor(bank: RegistryBank, row: RegistryRow): CashDeskRecord["zone"] {
  if (bank === "bankKazani") {
    const code = row.code.split("/").at(-1);
    if (["47", "42", "39", "46"].includes(code ?? "")) return "inside_ttk";
    if (["43", "33", "35", "37", "41"].includes(code ?? "")) return "ttk_to_mkad";
    return "unknown"; // Ulitsa 1905 Goda is retained until its TTK boundary classification is reviewed.
  }
  if (bank === "akcept") return /ПЯТНИЦКАЯ/i.test(row.address) ? "inside_ttk" : "unknown";
  if (bank === "sdm") {
    if (/ЛУБЯНСКИЙ|ЗЕМЛЯНОЙ ВАЛ|ШАРИКОПОДШИПНИКОВСКАЯ/i.test(row.address)) return "inside_ttk";
    if (/ЛЕНИНГРАДСКИЙ ПРОСПЕКТ|ВОЛОКОЛАМСКОЕ ШОССЕ|ВАРШАВСКОЕ ШОССЕ/i.test(row.address)) return "ttk_to_mkad";
    if (/ЗЕЛЕНОГРАД|МИТИНО|ЗЕЛЕНОГРАДСКОЕ/i.test(row.address + " " + row.name)) return "outside_mkad";
    return "unknown";
  }
  return "unknown";
}

export function parseBankBranchRegistry(bank: RegistryBank, html: string, retrievedAt = new Date().toISOString()): ProviderResult & { desks: CashDeskRecord[] } {
  const config = CBR_BANKS[bank];
  const rows = parseCbrBranchRegistry(html);
  const desks: CashDeskRecord[] = rows.map((row, index) => ({
    id: `${bank}-cbr-${row.code.replace(/[^a-zA-Z0-9]+/g, "-") || index}`,
    bankName: config.name,
    branchName: row.name || row.code,
    address: row.address,
    zone: zoneFor(bank, row),
    phone: null,
    openingHours: null,
    active: true,
  }));
  return {
    provider: config.name + " — реестр отделений",
    retrievedAt,
    desks,
    quotes: [],
    errors: desks.length ? [] : [{ message: "Банк России не вернул московские подразделения для " + config.name }],
  };
}

async function fetchRegistry(bank: RegistryBank): Promise<ProviderResult & { desks: CashDeskRecord[] }> {
  const config = CBR_BANKS[bank];
  const result = await fetchOfficialHtml(config.url);
  return parseBankBranchRegistry(bank, result.html, result.retrievedAt);
}

export const fetchBankKazaniRegistry = () => fetchRegistry("bankKazani");
export const fetchAkceptRegistry = () => fetchRegistry("akcept");
export const fetchSdmRegistry = () => fetchRegistry("sdm");
