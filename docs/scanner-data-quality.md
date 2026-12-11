# Scanner data-quality policy

## Source priority
1. Official bank API or official branch page.
2. Direct phone confirmation from the exact cash desk.
3. On-site confirmation.
4. Aggregators are discovery-only and never eligible to generate an executable route.

## Direction semantics
- `bank_sells`: the bank sells USD to the customer; this is the user's BUY leg.
- `bank_buys`: the bank buys USD from the customer; this is the user's SELL leg.
- Preserve the original bank labels in adapter diagnostics. Never infer direction from a column position alone.

## Branch identity
Every quote must resolve to one active internal cash-desk record. City-wide quotes cannot be copied to every branch. Branch mapping must use a stable source office identifier or a manually reviewed exact mapping.

## Time semantics
Store source-published update time and retrieval time separately. Initial target TTL for official branch pages is 5 minutes unless the adapter has evidence supporting a different value. A quote without a source timestamp may be used only with a stricter adapter TTL and an explicit warning.

## Availability
A published rate does not prove that the branch has the required cash. Availability remains unknown unless the exact branch explicitly publishes an amount or a human confirms it. Published availability is not equivalent to phone confirmation.

## Fees
- The default planning allowance is 200 RUB for the entire route, never 200 RUB per USD.
- If both legs explicitly disclose their flat fee, the scanner uses the sum of those two confirmed fees instead of the default allowance.
- If at least one leg's flat fee is unknown, the scanner adds the confirmed flat fee(s) plus one route-level 200 RUB allowance for the unknown fee exposure.
- Per-USD fees are calculated separately.
- Banknote-series and denomination-specific fees must be represented explicitly; if the adapter cannot calculate them for the actual banknote mix, the fee is unknown.

## Physical USD amount
The default cash model uses whole USD banknotes. The amount is floored to an integer USD amount: `floor(capitalRub / buyRate)`. Do not calculate fractional cents for a physical cash route. A future branch-specific rule may allow a different denomination model only when documented.

## Route confidence
A route based only on published quotes is indicative. Phone-confirmed and on-site-confirmed statuses require human confirmation for both exact cash desks. Availability is tracked separately from quote confidence.
