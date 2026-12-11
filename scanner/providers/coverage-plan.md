# Moscow bank coverage plan

Updated: 2026-12-11.

## Goal
Maximize coverage of Moscow physical cash desks for USD/RUB, including small banks and less prominent exchange offices. Coverage is measured by verified cash desks, not bank names or city-wide indicative rates.

## Discovery vs execution
- Catalog entries are discovery targets, not active providers.
- Aggregators may reveal candidate banks, branches and unusual rates. They are never accepted as quote provenance for an executable route.
- Official bank pages/APIs are preferred. A bank with no public rate may be included in the branch directory and checked by phone, labelled phone-only.
- Route eligibility requires exact cash desk, rate direction, timestamp, fees and availability rules.

## Source statuses
| Status | Meaning |
| --- | --- |
| official_branch_rates | Official source visibly publishes office-level rates; adapter and fixtures still required. |
| official_office_selector | Official source has an office selector/list; selected-office binding must be proven. |
| official_city_rates_only | Official city-level rate exists but cannot be used as a branch quote. |
| source_to_verify | Candidate discovered; official source and cash-desk availability need investigation. |

## Initial candidate universe
Small and specialist banks: Bank Kazani, Druzhba, Akcept, SDM Bank, BBR Bank, Vneshfinbank, Akibank, Professional Bank, Socium Bank, Zhivago Bank, Solid Bank, Primorye, Lanta-Bank, Realist Bank, Ketovsky Commercial Bank, Agros.

Office-source candidates: Transstroybank, Norvik Bank, Expobank, Kamkombank.

Large networks: Avangard, Fora-Bank, Alfa-Bank, PSB, Sovcombank, MTS Bank, VTB, Gazprombank, Rosselkhozbank, Sberbank, Zenit, Absolut Bank, Uralsib, Raiffeisenbank, Bank Intesa, SBI Bank.

## Verified official discoveries (2026-12-11)
- Socium Bank: official USD rate table, one Moscow cash office, contact phone and cash-exchange hours verified; adapter active, cash quantity remains unknown and therefore does not suppress routes.
- BBR Bank: official GraphQL API now queried per officeId for three Moscow cash offices; emits separate USD cash quotes. Bank states USD NexGen notes are available in all offices; exact cash amount and fees remain unknown, which does not suppress routes.
- SDM Bank: official cash USD rates apply to Moscow/MO/regional offices; exact cash quantity is not required for inclusion. Server access currently returns an anti-bot page, so CBR-registered Moscow branches are loaded into the directory but quotes remain disabled until a stable official feed is available.
- Bank Kazani: 10 Moscow offices loaded from the Bank of Russia official branch register. The bank confirms FX operations in its offices; its own live branch-rate endpoint remains unreachable from the scanner environment.
- Bank Akcept: the Bank of Russia registry confirms one Moscow branch at Pyatnitskaya 76; official live Moscow cash rates are not currently published/accessible, so no aggregator rate is used.

## Adapter rollout
1. Build a directory of Moscow branches and mark which branches actually exchange cash USD.
2. Investigate official page/API responses for each bank; record canonical branch ID and source URL.
3. Build one adapter per bank (or share one only where the data contract is genuinely identical).
4. Save sanitized HTML/JSON fixtures and parser tests.
5. Verify BUY/SELL direction using the bank's own wording.
6. Verify branch identity and quote timestamp; reject city-wide rates for branch-level routes.
7. Parse denomination-specific fees. Never assume "no fee" from a missing field.
8. Keep availability unknown unless an exact branch explicitly publishes a quantity or a person confirms it.
9. Add phone-confirmation tasks for banks with no usable public rate.
10. Measure banks researched, verified sources, active adapters and verified cash desks separately.

## Non-negotiable route semantics
- Bank sells USD to customer = user's buy leg (bank_sells).
- Bank buys USD from customer = user's sell leg (bank_buys).
- A quote is not a reservation.
- A route is not confirmed until both exact cash desks and the required amount are confirmed.
- Never create a profitable route from an aggregator-only quote.
