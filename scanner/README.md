# Cash FX Scanner

Independent scanner subsystem for Moscow cash USD/RUB arbitrage. It is intentionally isolated from the Telegram bot and Mini App.

## Pipeline

1. Provider adapters retrieve source data.
2. Normalizers convert it into operation-specific quotes.
3. Validator rejects malformed, stale, future-dated, expired, or non-branch-specific quotes.
4. Scanner matches a bank selling USD (user buys USD) with another bank buying USD (user sells USD).
5. Results carry provenance and confidence; an indicative quote is never presented as a verified cash-desk deal.

## Important semantics

- `bank_sells`: the cash desk sells USD to the customer — BUY leg.
- `bank_buys`: the cash desk buys USD from the customer — SELL leg.
- Never reverse these directions.
- Retrieval time and source-published update time are different fields.
- A city-wide quote cannot be assigned to a branch without evidence.
- Cash availability is unknown unless the source or a human confirmation explicitly states it.
- Phone confirmation is NOT a condition for displaying a route. Publish preliminary route calculations from fresh eligible quotes; the executor is responsible for calling both cash desks and checking rate, cash amount and fees before acting.
- Phone/on-site confirmation may upgrade route confidence, but it must never gate route discovery or display.
- Flat fees apply once per transaction; per-unit fees are separate.

Provider-specific scrapers belong in `scanner/providers/`. Each adapter must document its official URL, parsing assumptions, branch mapping, timestamp semantics, TTL and known limitations.
