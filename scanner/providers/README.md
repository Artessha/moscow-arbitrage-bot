# Provider adapters

Implemented live official-site adapters:
- Transstroybank Moscow office directory: exact office ID, branch name/address, USD buy/sell rates, phone and published hours where present. The directory does not expose a reliable per-office quote timestamp, so quotes use retrieval time and a 5-minute TTL.
- Vneshfinbank official branch rates table: three Moscow desks with office-specific USD buy/sell values, addresses, branch phone and hours. No per-branch publication timestamp or cash quantity is exposed; quotes use retrieval time and a 5-minute TTL.
- AKIBANK official Moscow rate block + official Moscow branch page: one published Moscow cash office, bank-perspective buy/sell directions, cash-desk schedule and phone.
- BBR Bank official GraphQL CASH_EXCHANGE rates by Moscow officeId: Pokrovka, Central Office and Nakhimovsky. The bank states USD NexGen notes are available in all offices, but exact amount, fee, phone and branch hours are not exposed by this API.
- Socium Bank official USD table + official contacts page: one Moscow cash office at Leningradsky Prospekt 80, building 16; exchange hours and branch phone verified on the official contacts page. Cash quantity and fee are not published.
- Bank Druzhba official Moscow exchange page: separate USD tables in the Vorontsovsky and Nikolsky office tabs, matched to official branch contacts. Published rates are indicative and may change intraday.
- Expobank official exchange page: separate USD rate tables keyed by `filial_id` and matching Moscow branch cards; page warns that the displayed rate is informational and cash-note commission may apply.
- KAMKOMBANK official reservation API: per-office USD buy/sell rates by address_id for Moscow branches; official office API supplies addresses, coordinates and weekly opening schedules. Cash balance and publication timestamp are not exposed.
- Norvik Bank USD office page: exact office ID, branch name/address, hours, USD rates, office update timestamp, and published cash-availability text. A lower bound such as “more than $5,000” is not treated as proof that a larger transaction is available.

All adapters map rate directions explicitly, preserve source-published time and retrieval time separately, keep availability unconfirmed unless the exact required amount is established, keep fees unknown unless explicitly stated, report parse failures and expire quotes after five minutes.

GET /api/scanner/scan runs nine quote adapters plus three official branch-registry feeds on demand and returns current raw quotes, branch coverage, validation rejections and route candidates. It is not a background scheduler and does not persist snapshots.

## Rate direction rules

- Transstroybank labels are customer actions: “Продать” is the customer selling USD to the bank (bank_buys); “Купить” is the customer buying USD from the bank (bank_sells).
- Norvik labels are bank actions: “Банк покупает” is bank_buys; “Банк продает” is bank_sells.

Do not enable a discovered branch for route generation until its zone has been manually reviewed. The inside_ttk allowlist is deliberately small; all other branches remain unknown.


## Russian Trusted CA

AKIBANK, Expobank and some other Russian bank sites use the official Russian Trusted CA chain. The scanner adds the official Russian Trusted Root CA and Russian Trusted Sub CA to the standard Mozilla roots for these requests only; TLS certificate verification remains enabled. Certificates are from the Gosuslugi portal and their SHA-256 fingerprints are recorded in `russian-ca.ts`. Never disable TLS verification.

- Bank Kazani, Bank Akcept and SDM Bank branch directories are refreshed from the Bank of Russia official branch registry. These desks are directory-only until a live official cash USD rate source is available; no aggregator quotes are substituted.
