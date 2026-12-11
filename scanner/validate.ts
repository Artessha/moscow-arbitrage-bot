import type { CashDeskRecord, NormalizedQuote, ScannerConfig } from "./types";

export interface QuoteRejection { quoteId: string; reason: string }

export function validateQuote(
  quote: NormalizedQuote,
  desk: CashDeskRecord | undefined,
  config: ScannerConfig,
  now = Date.now()
): string | null {
  if (!desk || !desk.active) return "unknown_or_inactive_branch";
  if (!quote.branchSpecific) return "not_branch_specific";
  if (quote.currency !== "USD") return "unsupported_currency";
  if (!Number.isFinite(quote.rate) || quote.rate <= 0) return "invalid_rate";
  if (!Number.isFinite(quote.flatFeeRub) || quote.flatFeeRub < 0 ||
      !Number.isFinite(quote.feePerUsd) || quote.feePerUsd < 0) return "invalid_fee";
  const retrieved = Date.parse(quote.retrievedAt);
  const expires = Date.parse(quote.expiresAt);
  if (!Number.isFinite(retrieved) || !Number.isFinite(expires)) return "invalid_timestamp";
  if (retrieved > now + config.maxFutureSkewMs) return "retrieval_time_in_future";
  if (now - retrieved > config.maxQuoteAgeMs) return "stale_quote";
  if (expires <= now) return "expired_quote";
  if (!quote.sourceUrl || !quote.sourceName) return "missing_provenance";
  if (quote.sourceType === "aggregator") return "aggregator_not_eligible_for_route";
  if (quote.status === "expired" || quote.status === "rejected") return "quote_not_active";
  if (quote.availableAmountUsd !== null &&
      (!Number.isFinite(quote.availableAmountUsd) || quote.availableAmountUsd < 0)) return "invalid_available_amount";
  return null;
}

export function partitionQuotes(
  quotes: NormalizedQuote[],
  desks: CashDeskRecord[],
  config: ScannerConfig,
  now = Date.now()
): { accepted: NormalizedQuote[]; rejected: QuoteRejection[] } {
  const byId = new Map(desks.map(d => [d.id, d]));
  const accepted: NormalizedQuote[] = [];
  const rejected: QuoteRejection[] = [];
  for (const q of quotes) {
    const reason = validateQuote(q, byId.get(q.branchId), config, now);
    if (reason) rejected.push({ quoteId: q.id, reason });
    else accepted.push(q);
  }
  return { accepted, rejected };
}
