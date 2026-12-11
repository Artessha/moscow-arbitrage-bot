# Verified official-source candidates

Research snapshot: 2026-12-11. These are source candidates, not live adapters. No quote is eligible for the scanner until parsing, branch identity, direction mapping, and timestamp behavior have been tested against the live page.

## 1. Transstroybank — Moscow cash exchange offices

- Official city listing: https://transstroybank.ru/chastnym-klientam/currency-exchange/moskva/
- Official branch page example: https://transstroybank.ru/chastnym-klientam/currency-exchange/moskva/do-mini-ofis-belorusskaya/
- Evidence observed: the bank lists many individual Moscow offices; office pages expose address, phone, working hours, USD "Продать" and "Купить" values, and a displayed quote update time.
- Direction mapping: "Продать" = bank sells USD to customer = our BUY leg = `bank_sells`. "Купить" = bank buys USD from customer = our SELL leg = `bank_buys`.
- Important: do not confuse the bank's action labels with the user's action labels.
- Fees: official page states that additional fees may apply. It also describes fees by banknote type and denomination. The adapter must parse the current tariff page and calculate the fee for the actual banknote mix; if this cannot be established, mark fee as unknown and retain the route-level planning allowance.
- Availability: pages instruct customers to confirm the required amount in advance. Do not mark USD as available based only on the presence of a rate.
- TTL: use a short TTL (initial target 5 minutes) and capture the page's displayed update time separately from retrieval time.
- Branch mapping: use the bank's canonical office slug/URL as the source branch key; map it to an internal cash_desk ID through a reviewed mapping table. Never match by bank name alone.

## 2. Norvik Bank — Moscow office-specific currency page

- Official USD page: https://norvikbank.ru/retail/currency/usd/
- Official currency landing page: https://norvikbank.ru/retail/currency/
- Evidence observed: the page lists individual Moscow offices, addresses, working hours, a branch-specific USD rate table, an update timestamp, and a cash-availability statement. It also provides a phone number for checking/reserving currency.
- Direction mapping: "Банк покупает" = bank buys USD from customer = our SELL leg = `bank_buys`. "Банк продает" = bank sells USD to customer = our BUY leg = `bank_sells`.
- Availability: only normalize an explicit office-level availability statement. If the page says an amount is available, retain the exact stated amount and the source timestamp; still label it as published, not phone-confirmed.
- TTL: initial target 5 minutes; capture the displayed update timestamp separately.
- Branch mapping: use a stable office identifier from the page/link where possible. If the page exposes no stable identifier, create a reviewed mapping using the exact address + office name and flag it for manual review.

## Adapter acceptance checklist

An adapter must pass all checks before it is enabled in production:

1. Fetch only the official HTTPS source; record HTTP status, retrieval time, source URL, and adapter version.
2. Parse every office independently. A missing office or missing rate is an error, never a zero rate.
3. Preserve source labels and map them using the direction rules above.
4. Verify a branch-specific address and stable mapping before emitting a quote.
5. Parse source update time when present; never substitute retrieval time into sourcePublishedAt.
6. Do not infer availability from a rate being displayed.
7. Parse fees and denomination conditions; otherwise set flatFeeKnown=false and add a clear note.
8. Reject unexpected page structure, duplicate office IDs, non-finite rates, and stale timestamps.
9. Keep failed branches and parser errors in ProviderResult.errors without discarding successful branches.
10. Add fixture-based parser tests using saved, sanitized HTML before enabling scheduled collection.

## Not yet verified

- Whether either site exposes a stable public JSON endpoint suitable for a supported adapter.
- Whether dynamic content requires a browser renderer.
- Whether quote values are rendered in server HTML or loaded after page hydration.
- Whether displayed branch availability is sufficiently fresh for a 600,000 RUB operation.
- Whether all displayed office rates apply to the user's banknote series and transaction size.

Until these questions are tested, these institutions are verified source candidates only, not active automated providers.
