# Verified official-source candidates

Research snapshot: 2026-12-11. These are source candidates, not live adapters. No quote is eligible for the scanner until parsing, branch identity, direction mapping, and timestamp behavior have been tested against the live page.

## 1. Transstroybank — Moscow cash exchange offices

- Official city listing: https://transstroybank.ru/chastnym-klientam/currency-exchange/moskva/
- Official branch page example: https://transstroybank.ru/chastnym-klientam/currency-exchange/moskva/do-mini-ofis-belorusskaya/
- Evidence observed: the official Moscow directory lists individual offices with addresses, phone, working hours and USD values. The directory response does not expose a reliable per-office quote update timestamp.
- Direction mapping: "Продать" = bank sells USD to customer = our BUY leg = `bank_sells`. "Купить" = bank buys USD from customer = our SELL leg = `bank_buys`.
- Fees: official pages state that additional fees may apply and describe fees by banknote type and denomination. The adapter must calculate fees for the actual banknote mix; otherwise mark the fee unknown.
- Availability: pages instruct customers to confirm the required amount in advance. Do not mark USD available based only on a displayed rate.
- TTL: initial target 5 minutes; capture displayed update time separately from retrieval time.
- Branch mapping: use the bank's canonical office slug/URL as source key and map it to an internal cash_desk ID through reviewed mapping.

## 2. Norvik Bank — Moscow office-specific currency page

- Official USD page: https://norvikbank.ru/retail/currency/usd/
- Official currency landing page: https://norvikbank.ru/retail/currency/
- Evidence observed: the page lists individual Moscow offices, addresses, working hours, branch-specific USD rate tables, update timestamps, and cash-availability statements. A phone number is provided for checking/reserving currency.
- Direction mapping: "Банк покупает" = bank buys USD from customer = our SELL leg = `bank_buys`. "Банк продает" = bank sells USD to customer = our BUY leg = `bank_sells`.
- Availability: normalize only an explicit office-level availability statement. Published availability is not phone confirmation.
- TTL: initial target 5 minutes; capture displayed update timestamp separately.
- Branch mapping: use a stable office identifier from the page/link where possible. Otherwise use exact address + office name and require manual review.

## Adapter acceptance checklist

1. Fetch only the official HTTPS source; record HTTP status, retrieval time, source URL, and adapter version.
2. Parse every office independently. Missing rates are errors, never zero rates.
3. Preserve source labels and map them using the direction rules above.
4. Verify exact branch identity before emitting a quote.
5. Keep source update time separate from retrieval time.
6. Never infer availability from a displayed rate.
7. Parse fees and denomination conditions; otherwise set `flatFeeKnown=false`.
8. Reject unexpected page structure, duplicate office IDs, non-finite rates, and stale timestamps.
9. Keep per-branch errors in ProviderResult.errors without discarding successful branches.
10. Add fixture-based parser tests using saved, sanitized HTML before enabling scheduled collection.

## Not yet verified

- Whether either site exposes a stable public JSON endpoint.
- Whether dynamic content requires a browser renderer.
- Whether rates are in server HTML or loaded after hydration.
- Whether published availability is fresh enough for a 600,000 RUB operation.
- Whether all displayed office rates apply to the user's banknote series and transaction size.

Until these questions are tested, these institutions are source candidates only, not active automated providers.

## Adapter implementation notes — 2026-12-11

Two server-side adapters are implemented against live official HTML:
- Transstroybank: exact office ID from data-office-id, USD row values, branch address, shared phone and hours. The source labels “Продать” / “Купить” describe the customer's action, so “Продать” maps to bank_buys and “Купить” maps to bank_sells. No per-office source timestamp is exposed in the directory response; use retrieval time and 5-minute TTL.
- Norvik: exact office ID from the USD office table, explicit bank-side data-rate-type values, branch update timestamp, address, hours and availability text. data-rate-type=buy maps to bank_buys; sell maps to bank_sells. “Больше 5 000 $” is a lower bound and is not sufficient to certify a 7,000+ USD operation.

All three providers emit branch-specific published quotes, not phone-confirmed quotes. Unknown commissions and unconfirmed cash status remain visible warnings and must be resolved before execution.

- Vneshfinbank: official rates table exposes separate Moscow branch rows for Central, Ryazansky and Mitino. Table headings are bank-side purchase and sale, mapped to bank_buys and bank_sells respectively. Branch addresses are matched to a reviewed internal desk registry; unrecognized new addresses are emitted as errors, not guessed. Publication time and cash availability are not present in the table, so retrieval time and a 5-minute TTL are used.
