import type { CashDesk, Quote, Deal } from "./types";

export const FLAT_FEE_RUB = 200;
export const DEFAULT_CAPITAL_RUB = 600_000;

export function tierFor(profit: number): "3–5 тыс. ₽" | "5–8 тыс. ₽" | "8 тыс. ₽+" | null {
  if (profit < 3000) return null;
  if (profit < 5000) return "3–5 тыс. ₽";
  if (profit < 8000) return "5–8 тыс. ₽";
  return "8 тыс. ₽+";
}

export function scanDeals(
  desks: CashDesk[], quotes: Quote[], capitalRub: number, now = Date.now()
): Deal[] {
  const deskById = new Map(desks.map(d => [d.id, d]));
  const fresh = quotes.filter(q =>
    q.is_branch_specific &&
    Number.isFinite(q.bank_buys) && q.bank_buys > 0 &&
    Number.isFinite(q.bank_sells) && q.bank_sells > 0 &&
    now - new Date(q.observed_at).getTime() <= 30 * 60 * 1000 &&
    now >= new Date(q.observed_at).getTime()
  );
  const results: Deal[] = [];
  for (const buy of fresh) {
    const buyDesk = deskById.get(buy.cash_desk_id);
    if (!buyDesk || buyDesk.zone === "unknown") continue;
    const usd = Math.floor(capitalRub / buy.bank_sells);
    if (usd <= 0) continue;
    for (const sell of fresh) {
      if (sell.cash_desk_id === buy.cash_desk_id) continue;
      const sellDesk = deskById.get(sell.cash_desk_id);
      if (!sellDesk || sellDesk.zone === "unknown") continue;
      const rublesSpent = usd * buy.bank_sells;
      const rublesReceived = usd * sell.bank_buys;
      const netProfit = rublesReceived - rublesSpent - FLAT_FEE_RUB;
      if (netProfit <= 0 || !tierFor(netProfit)) continue;
      results.push({ buyDesk, sellDesk, buyRate: buy.bank_sells, sellRate: sell.bank_buys, usd, rublesSpent, rublesReceived, netProfit });
    }
  }
  return results.sort((a,b) => b.netProfit - a.netProfit);
}
