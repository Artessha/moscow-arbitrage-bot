# Provider adapters

Implemented live official-site adapters:
- Transstroybank Moscow office directory: exact office ID, branch name/address, USD buy/sell rates, phone and published hours where present. The directory does not expose a reliable per-office quote timestamp, so quotes use retrieval time and a 5-minute TTL.
- Vneshfinbank official branch rates table: three Moscow desks with office-specific USD buy/sell values, addresses, branch phone and hours. No per-branch publication timestamp or cash quantity is exposed; quotes use retrieval time and a 5-minute TTL.
- KAMKOMBANK official reservation API: per-office USD buy/sell rates by address_id for Moscow branches; official office API supplies addresses, coordinates and weekly opening schedules. Cash balance and publication timestamp are not exposed.
- Norvik Bank USD office page: exact office ID, branch name/address, hours, USD rates, office update timestamp, and published cash-availability text. A lower bound such as “more than $5,000” is not treated as proof that a larger transaction is available.

All adapters map rate directions explicitly, preserve source-published time and retrieval time separately, keep availability unconfirmed unless the exact required amount is established, keep fees unknown unless explicitly stated, report parse failures and expire quotes after five minutes.

GET /api/scanner/scan runs all four adapters on demand and returns current raw quotes, branch coverage, validation rejections and route candidates. It is not a background scheduler and does not persist snapshots.

## Rate direction rules

- Transstroybank labels are customer actions: “Продать” is the customer selling USD to the bank (bank_buys); “Купить” is the customer buying USD from the bank (bank_sells).
- Norvik labels are bank actions: “Банк покупает” is bank_buys; “Банк продает” is bank_sells.

Do not enable a discovered branch for route generation until its zone has been manually reviewed. The inside_ttk allowlist is deliberately small; all other branches remain unknown.
