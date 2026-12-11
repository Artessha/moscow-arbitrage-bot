import type { CashDeskRecord, NormalizedQuote, RouteCandidate, ScannerConfig } from "./types";
import { partitionQuotes } from "./validate";

export const DEFAULT_SCANNER_CONFIG: ScannerConfig = {
  capitalRub: 600_000,
  flatFeeRub: 200,
  minProfitRub: 3_000,
  maxQuoteAgeMs: 15 * 60_000,
  maxFutureSkewMs: 60_000,
  allowedZones: ["inside_ttk", "ttk_to_mkad"],
};

export function buildRoutes(
  desks: CashDeskRecord[],
  quotes: NormalizedQuote[],
  config: ScannerConfig = DEFAULT_SCANNER_CONFIG,
  now = Date.now()
): { routes: RouteCandidate[]; candidates: RouteCandidate[]; rejectedQuotes: ReturnType<typeof partitionQuotes>["rejected"] } {
  if (!Number.isSafeInteger(config.capitalRub) || config.capitalRub < 1_000) {
    throw new Error("capitalRub must be a safe integer >= 1000");
  }
  if (!Number.isFinite(config.flatFeeRub) || config.flatFeeRub < 0) {
    throw new Error("flatFeeRub must be a finite non-negative number");
  }
  const { accepted, rejected } = partitionQuotes(quotes, desks, config, now);
  const deskById = new Map(desks.map(d => [d.id, d]));
  const latest = new Map<string, NormalizedQuote>();
  for (const q of accepted) {
    const key = q.branchId + ":" + q.operation;
    const prev = latest.get(key);
    if (!prev || Date.parse(q.retrievedAt) > Date.parse(prev.retrievedAt)) latest.set(key, q);
  }

  const buys = [...latest.values()].filter(q => q.operation === "bank_sells");
  const sells = [...latest.values()].filter(q => q.operation === "bank_buys");
  const routes: RouteCandidate[] = [];

  for (const buyQuote of buys) for (const sellQuote of sells) {
    if (buyQuote.branchId === sellQuote.branchId) continue;
    const buyDesk = deskById.get(buyQuote.branchId)!;
    const sellDesk = deskById.get(sellQuote.branchId)!;
    if (!config.allowedZones.includes(buyDesk.zone) || !config.allowedZones.includes(sellDesk.zone)) continue;

    // Physical cash exchange is modeled in whole USD banknotes.
    const usdAmount = Math.floor(config.capitalRub / buyQuote.rate);
    if (usdAmount <= 0) continue;
    if (buyQuote.availableAmountUsd !== null && buyQuote.availableAmountUsd < usdAmount) continue;
    if (sellQuote.availableAmountUsd !== null && sellQuote.availableAmountUsd < usdAmount) continue;

    const grossReturnRub = Math.floor(usdAmount * sellQuote.rate * 100) / 100;
    // Confirmed branch fees replace the planning allowance only when both legs
    // explicitly disclose their flat fee. Otherwise retain one route-level reserve.
    const bothFlatFeesKnown = buyQuote.flatFeeKnown === true && sellQuote.flatFeeKnown === true;
    const confirmedFlatFees = (buyQuote.flatFeeKnown ? buyQuote.flatFeeRub : 0) +
      (sellQuote.flatFeeKnown ? sellQuote.flatFeeRub : 0);
    const flatFeesRub = bothFlatFeesKnown ? confirmedFlatFees : config.flatFeeRub + confirmedFlatFees;
    const perUsdFeesRub = usdAmount * (buyQuote.feePerUsd + sellQuote.feePerUsd);
    const feesRub = flatFeesRub + perUsdFeesRub;
    const capitalUsedRub = Math.floor(usdAmount * buyQuote.rate * 100) / 100;
    // Whole-dollar purchases leave the unused RUB balance with the operator.
    const netProfitRub = Math.floor((grossReturnRub - capitalUsedRub - feesRub) * 100) / 100;
    // Keep every positive route for diagnostics; the user-facing qualifying
    // list is filtered by minProfitRub only after all calculations are done.
    if (netProfitRub <= 0) continue;

    const bothOnsite = buyQuote.status === "onsite_confirmed" && sellQuote.status === "onsite_confirmed";
    const bothPhone = ["phone_confirmed", "onsite_confirmed"].includes(buyQuote.status) &&
      ["phone_confirmed", "onsite_confirmed"].includes(sellQuote.status);
    const availabilityConfirmed = buyQuote.availability === "available" && sellQuote.availability === "available";
    const warnings: string[] = [];
    if (!bothPhone) warnings.push("Перед выездом исполнитель самостоятельно проверяет курс и наличие наличных по телефону.");
    if (!availabilityConfirmed) warnings.push("Наличие нужной суммы наличных не подтверждено.");
    if (buyQuote.sourcePublishedAt === null || sellQuote.sourcePublishedAt === null) {
      warnings.push("Один или оба источника не публикуют время обновления курса; указано время получения данных.");
    }
    if (!bothFlatFeesKnown) {
      warnings.push("Как минимум одна комиссия не подтверждена; учтён общий резерв комиссии 200 ₽.");
    }

    routes.push({
      buyDesk, sellDesk, buyQuote, sellQuote, capitalRub: config.capitalRub,
      usdAmount, buyRate: buyQuote.rate, sellRate: sellQuote.rate,
      grossReturnRub, feesRub, netProfitRub,
      profitTier: netProfitRub < 5_000 ? "3_5" : netProfitRub < 8_000 ? "5_8" : "8_plus",
      roiPct: netProfitRub / config.capitalRub * 100,
      confidence: bothOnsite ? "onsite_confirmed" : bothPhone ? "phone_confirmed" : "indicative",
      availability: availabilityConfirmed ? "confirmed" :
        buyQuote.availability === "unavailable" || sellQuote.availability === "unavailable" ? "insufficient" : "unconfirmed",
      warnings,
    });
  }
  const candidates = routes.sort((a, b) => b.netProfitRub - a.netProfitRub);
  return {
    routes: candidates.filter(route => route.netProfitRub >= config.minProfitRub),
    candidates,
    rejectedQuotes: rejected,
  };
}
