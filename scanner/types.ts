export type QuoteOperation = "bank_buys" | "bank_sells";
export type QuoteStatus = "published" | "phone_confirmed" | "onsite_confirmed" | "expired" | "rejected";
export type CashAvailability = "available" | "unavailable" | "unknown";

export interface CashDeskRecord {
  id: string;
  bankName: string;
  branchName: string;
  address: string;
  zone: "inside_ttk" | "ttk_to_mkad" | "outside_mkad" | "unknown";
  phone?: string | null;
  openingHours?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  active: boolean;
}

export interface NormalizedQuote {
  id: string;
  branchId: string;
  currency: "USD";
  operation: QuoteOperation;
  rate: number;
  sourceName: string;
  sourceUrl: string;
  sourceType: "official_site" | "official_api" | "phone" | "onsite" | "aggregator";
  sourcePublishedAt: string | null;
  retrievedAt: string;
  expiresAt: string;
  branchSpecific: boolean;
  availability: CashAvailability;
  availableAmountUsd: number | null;
  flatFeeRub: number;
  /** True only when the source explicitly states this branch flat fee, including zero. */
  flatFeeKnown?: boolean;
  feePerUsd: number;
  status: QuoteStatus;
  notes?: string | null;
}

export interface ScannerConfig {
  capitalRub: number;
  /** One total-route planning allowance, used when at least one leg fee is unknown. */
  flatFeeRub: number;
  minProfitRub: number;
  maxQuoteAgeMs: number;
  maxFutureSkewMs: number;
  allowedZones: CashDeskRecord["zone"][];
}

export interface RouteCandidate {
  buyDesk: CashDeskRecord;
  sellDesk: CashDeskRecord;
  buyQuote: NormalizedQuote;
  sellQuote: NormalizedQuote;
  capitalRub: number;
  usdAmount: number;
  buyRate: number;
  sellRate: number;
  grossReturnRub: number;
  feesRub: number;
  netProfitRub: number;
  profitTier: "3_5" | "5_8" | "8_plus";
  roiPct: number;
  confidence: "indicative" | "phone_confirmed" | "onsite_confirmed";
  availability: "confirmed" | "unconfirmed" | "insufficient";
  warnings: string[];
}

export interface ProviderResult {
  provider: string;
  retrievedAt: string;
  quotes: NormalizedQuote[];
  errors: { branchId?: string; message: string }[];
}
