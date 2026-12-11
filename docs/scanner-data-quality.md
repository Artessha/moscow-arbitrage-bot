# Scanner data-quality policy

## Eligibility
Only official bank sources, official bank APIs, and fresh human confirmations can create route-eligible quotes. Aggregator data may help discover candidate banks but cannot create a route.

## Direction
- `bank_sells`: the bank sells USD; this is the user's buy leg.
- `bank_buys`: the bank buys USD; this is the user's sell leg.
No direction inversion or fallback is permitted.

## Time
Store `sourcePublishedAt` separately from `retrievedAt`. If the source does not publish an update timestamp, set the former to null and use a deliberately short TTL. Never fabricate a source update timestamp from page retrieval time.

## Branch mapping
A city-level quote is not a branch quote. Route generation requires `branchSpecific=true` and a matching active cash desk record. Unmapped quotes remain diagnostic-only.

## Cash availability
Null/unknown is not available. If a known amount is less than the required amount, reject the route. Phone confirmation should expire quickly and be tied to the exact branch, operation, rate, amount, fee and timestamp.

## Fees and arithmetic
Use integer kopecks internally where possible. Flat fees and per-USD fees are separate. The project default planning allowance is 200 RUB total; provider-specific fees must replace that allowance only when confirmed, never be silently double-counted. The engine currently applies the configured global flat allowance plus explicit provider flat fees, so production wiring must set one of those to zero when it is already included in the other.

## Presentation
Label results as indicative until both legs are phone-confirmed. Show exact source, retrieval time, source update time (if any), fees, amount assumptions and warnings. Never label an unconfirmed candidate a working deal.
