# Verified official-source candidates

Research snapshot: 2026-12-11. The sources below are not interchangeable: only adapters that establish a branch-specific quote can feed route calculation.

## 1. Transstroybank — Moscow cash exchange offices

- Official city listing: https://www.transstroybank.ru/chastnym-klientam/currency-exchange/moskva/
- Evidence: the official directory lists individual Moscow offices with stable office IDs, addresses, USD values, phone numbers and working hours.
- Direction mapping: the labels describe the customer's action. "Продать" means the customer sells USD to the bank, so this is bank_buys. "Купить" means the customer buys USD from the bank, so this is bank_sells.
- Timestamp: no reliable per-office publication timestamp is exposed in the directory response. The adapter records retrieval time and expires quotes after five minutes.
- Fees: official pages describe fees by banknote type and denomination. The current adapter leaves fees unknown; no fee-free assumption is made.
- Availability: the directory tells customers to confirm the required amount in advance. A posted rate does not mean cash is available.
- Branch identity: use the bank's data-office-id, not a guessed address match.

## 2. Norvik Bank — Moscow office-specific USD page

- Official USD page: https://norvikbank.ru/retail/currency/usd/
- Evidence: the page lists individual Moscow offices, addresses, working hours, USD rates, update timestamps and published availability text.
- Direction mapping: "Банк покупает" is bank_buys; "Банк продаёт" is bank_sells.
- Timestamp: parse the office table's data-updated-at value separately from retrieval time; five-minute quote TTL.
- Availability: "больше 5 000 $" is only a lower bound. It does not prove that the full amount needed for a 600,000 RUB operation is available, so the adapter keeps availability unknown.
- Branch identity: use the stable office ID from the USD office table.

## 3. Vneshfinbank — Moscow branch rates table

- Official rates page: https://www.vfbank.ru/rates/all/
- Official contacts and hours: https://www.vfbank.ru/o-banke/kontakty/moskva/
- Evidence: the official rates table exposes separate Moscow rows for Central, Ryazansky and Mitino, including address and USD purchase/sale values.
- Direction mapping: the bank-side table headings "покупка" and "продажа" map to bank_buys and bank_sells.
- Branch identity: match the exact official address to the reviewed internal branch registry. Unknown new addresses are reported as errors rather than guessed.
- Timestamp and availability: the rates table does not expose a branch-level publication timestamp or cash quantity. The adapter uses retrieval time, a five-minute TTL and unknown availability.
- Hours and phone: branch details are taken from the bank's official contacts page. Cash availability still requires a call.

## Sources researched but not route-enabled

- Expobank: official office selector indicates that rates can differ by office. A server-fetchable office-specific data path has not yet been verified, so it remains a candidate.
- Kamkombank: official USD pages describe cash exchange and offices, but the currently verified page does not provide an office-bound quote table.
- Akibank: the official page exposes city-level rates, not a verified rate for each cash desk.
- Bank Kazani: official pages expose Moscow office information and general currency rates, but the retrieved official content does not bind USD rates to each Moscow cash desk.
- Druzhba: the official site exposes a Moscow-level rate and branch contacts, but not a verified per-office USD quote.

These sources may help discover branches, but city-level rates and aggregator quotes are not eligible for route calculation.

## Adapter acceptance checklist

1. Fetch only the official HTTPS source; record retrieval time and source URL.
2. Parse every office independently. Missing rates are errors, never zero rates.
3. Preserve source labels and map rate directions explicitly.
4. Verify exact branch identity before emitting a quote.
5. Keep source-published time separate from retrieval time.
6. Never infer availability from a displayed rate.
7. Keep fees unknown unless the exact applicable fee is disclosed.
8. Reject unexpected page structure, duplicate office IDs and non-finite rates.
9. Keep per-branch errors without discarding successful branches.
10. Keep a short TTL when no publication timestamp is available.

## Implemented adapter status

Three server-side adapters are active: Transstroybank, Norvik Bank and Vneshfinbank. They emit branch-specific published quotes, not phone-confirmed quotes. Unknown commissions and unconfirmed cash status remain warnings and must be resolved before execution.


## КАМКОМБАНК — подключён

- Официальные курсы по кассам: https://backbron.kamkombank.ru/v1/currency/exchange
- Официальный список касс, адресов, координат и графиков: https://backbron.kamkombank.ru/v1/order/address-list?currentHour=12&city=1
- `buy` в JSON — покупка USD банком у клиента (`bank_buys`); `sell` — продажа USD банком клиенту (`bank_sells`).
- Московские кассы фильтруются по `address_id`; неизвестные координаты не попадают в маршрутные зоны. Внутри ТТК включены только вручную проверенные адреса; остальные офисы с координатами размечаются как TTK-to-MKAD.
- Остаток USD и время публикации не предоставляются. Котировки живут 5 минут, наличие и итоговые условия требуют подтверждения.


## АКИБАНК — подключён

- Курсы: https://www.akibank.ru/all-courses/
- Московский офис №7: https://www.akibank.ru/bank-branches/moscow/
- На официальной странице один московский кассовый офис; московский блок курса привязан к нему. «Покупка» = банк покупает USD (`bank_buys`), «Продажа» = банк продаёт USD (`bank_sells`).
- Время публикации курса указано только датой, поэтому `sourcePublishedAt` остаётся null. Остаток наличных и комиссии для московского офиса требуют подтверждения.

## Экспобанк — подключён

- Официальная страница: https://www.expobank.ru/service/exchange/
- USD-таблицы содержат `data-filial-id`; справочник офисов содержит соответствующие названия, адреса и графики.
- Первый столбец «Покупаем — вы продаёте валюту банку» = `bank_buys`; второй «Продаём — вы покупаете валюту у банка» = `bank_sells`.
- Страница называет курсы справочными и отдельно предупреждает, что комиссия при покупке банком USD зависит от серии банкнот. Точный курс/комиссию нужно подтвердить в кассе.

## Проверка TLS

Официальные Russian Trusted Root CA и Russian Trusted Sub CA получены с `https://gu-st.ru/content/lending/russian_trusted_root_ca_pem.crt` и `https://gu-st.ru/content/lending/russian_trusted_sub_ca_pem.crt`. Проверены subject/issuer, срок действия и SHA-256 fingerprints; см. `russian-ca.ts`. Текущий intermediate истекает 06.03.2027 и должен быть обновлён до этой даты. Проверка TLS не отключается.


## Банк Дружба — подключён

- Московские курсы по офисам: https://bankd.ru/chastnym-litsam/obmen-valyuty/?city=2140&spb=N
- Официальные контакты Москвы: https://bankd.ru/contacts/?city=2140
- Вкладка «Воронцовский» содержит отдельную USD-таблицу для кассы на Воронцовской, 4, стр. 1; вкладка «Никольский» — отдельную таблицу для Никольской, 19–21/1.
- В обеих таблицах «Покупка» = банк покупает USD (`bank_buys`), «Продажа» = банк продаёт USD (`bank_sells`).
- Банк прямо указывает, что курс справочный и может меняться в течение дня; точный курс и наличие подтверждать по телефону.


## ББР Банк — подключён

- Официальная страница Москвы: https://bbr.ru/moskva
- Официальный GraphQL endpoint: https://bbr.ru/graphql/
- officesWithRates(citySlug="moskva") возвращает офисы; rates(rateType:CASH_EXCHANGE, citySlug:"moskva", officeId:<id>) возвращает отдельные наличные курсы по офису. Подключены офисы id 2 (Покровка), 5 (Центральный офис), 37 (Нахимовский проспект).
- buyRate = банк покупает USD у клиента (bank_buys); sellRate = банк продаёт USD клиенту (bank_sells). actualAt сохраняется как время публикации по московскому времени.
- Официальная московская страница заявляет наличие USD банкнот серии NexGen во всех офисах, но точное количество не публикуется. availability=unknown, связки не исключаются. Комиссия, телефон и график не возвращаются найденным API и остаются на уточнение.
- TLS использует официальный Russian Trusted Sub CA; запрос выполняется с проверкой сертификата и официальной цепочкой доверия.


## Реестры отделений — Банк России

- Банк Казани: https://www.cbr.ru/finorg/foinfo/branches/?id=1315037840643 — из официального реестра загружаются 10 московских подразделений. Банк также официально указывает, что физлица могут проводить валютно-обменные операции в офисах; адреса/актуальность проверяются по реестру.
- Банк Акцепт: https://www.cbr.ru/finorg/foinfo/branches/?id=1315037839678 — подтверждён московский филиал по адресу 115184, Москва, ул. Пятницкая, 76, помещение 1/2. Это отличается от некоторых сторонних справочников; в базе используется адрес регулятора.
- СДМ-Банк: https://www.cbr.ru/finorg/foinfo/branches/?id=1315037838564 — загружаются московские подразделения из реестра. Официальный наличный курс заявлен применимым к московским офисам, но антибот-защита пока не позволяет получать курс напрямую серверным сканером.
- Реестровые записи пополняют каталог касс, но сами по себе не создают котировки и не создают маршруты.
