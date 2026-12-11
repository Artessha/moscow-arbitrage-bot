# Scanner data-quality policy

## Source priority
1. Official bank API or official branch page is the default quote source for route discovery.
2. Direct phone confirmation and on-site confirmation may be recorded as additional execution evidence and may upgrade confidence.
3. Aggregators are discovery-only and never eligible to generate a route.

## Direction semantics
- `bank_sells`: the bank sells USD to the customer; this is the user's BUY leg.
- `bank_buys`: the bank buys USD from the customer; this is the user's SELL leg.
- Preserve original bank labels in adapter diagnostics. Never infer direction from a column position alone.

## Branch identity
Every quote must resolve to one active internal cash-desk record. City-wide quotes cannot be copied to every branch. Branch mapping must use a stable source office identifier or a manually reviewed exact mapping.

## Time semantics
Store source-published update time and retrieval time separately. Initial target TTL for official branch pages is 5 minutes unless the adapter has evidence supporting a different value. A quote without a source timestamp may be used only with a stricter adapter TTL and an explicit warning.

## Availability
A published rate does not prove that the branch has the required cash. Availability remains unknown unless the exact branch explicitly publishes an amount or a human confirms it. Published availability is not equivalent to phone confirmation. Unknown availability is a warning, not a reason to suppress an otherwise valid rate-based route, unless the source explicitly states that cash is unavailable or publishes an amount below the required transaction size.

## Fees
- Default planning allowance: 200 RUB for the entire route, never 200 RUB per USD.
- If both legs explicitly disclose their flat fee, use the sum of those confirmed fees instead of the default allowance.
- If at least one leg's flat fee is unknown, add confirmed flat fee(s) plus one route-level 200 RUB allowance.
- Per-USD fees are calculated separately.
- Banknote-series and denomination-specific fees must be represented explicitly; otherwise the fee is unknown.

## Physical USD amount
The default cash model uses whole USD banknotes: `floor(capitalRub / buyRate)`. Do not calculate fractional cents for a physical cash route. A different denomination model requires documented branch-specific evidence.

## Route confidence
A route based only on fresh published quotes is indicative and MUST still be displayed when it passes the profitability and data-quality filters. Phone confirmation is not a scanner prerequisite and must not gate course publication or route output; the executor is responsible for calling the branches and checking the actual rate, cash amount and fees. Phone-confirmed and on-site-confirmed statuses may be recorded as additional evidence for both exact cash desks. Availability is tracked separately from quote confidence.
