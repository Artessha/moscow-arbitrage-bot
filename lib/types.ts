export type CashDesk = {
  id: string; bank_name: string; branch_name: string; address: string;
  zone: "inside_ttk" | "ttk_to_mkad" | "outside_mkad" | "unknown";
  phone: string | null; opening_hours: string | null;
};
export type Quote = {
  id: string; cash_desk_id: string; bank_buys: number; bank_sells: number;
  source_name: string; source_url: string | null; observed_at: string;
  cash_available: boolean | null; is_branch_specific: boolean;
};
export type Deal = {
  buyDesk: CashDesk; sellDesk: CashDesk; buyRate: number; sellRate: number;
  usd: number; rublesSpent: number; rublesReceived: number; netProfit: number;
};
