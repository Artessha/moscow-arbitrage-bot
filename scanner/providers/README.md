# Provider adapters

Add one adapter per institution/source. Do not write a generic scraper that guesses branch mapping.

Each adapter must:
- use an official bank URL/API wherever available;
- identify an exact cash desk using a stable bank branch identifier or a manually reviewed mapping;
- preserve the bank's own BUY/SELL labels and map them to `bank_buys` / `bank_sells`;
- distinguish source-published update time from retrieval time;
- record a short TTL when no publication timestamp exists;
- report parsing failures per branch without silently returning zero rates;
- never mark cash as available unless the source explicitly states it;
- include source URL and adapter version in its output.

Candidate first adapters to implement after source verification: Transstroybank, Norvik Bank, Kamkombank, Vneshfinbank, Avangard, Energobank. These are implementation targets, not a claim that current quotes or cash availability have been verified.
