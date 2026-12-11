const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ts = require('typescript');

const sourceRoot = path.resolve(__dirname, '..', 'scanner');
const outputRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'moscow-scanner-test-'));
fs.mkdirSync(path.join(outputRoot, 'providers'), { recursive: true });
for (const file of ['types.ts', 'validate.ts', 'engine.ts']) {
  const source = fs.readFileSync(path.join(sourceRoot, file), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  fs.writeFileSync(path.join(outputRoot, file.replace(/\.ts$/, '.js')), compiled);
}

const { buildRoutes } = require(path.join(outputRoot, 'engine.js'));

for (const file of ['html-utils.ts', 'russian-ca.ts', 'kamkombank.ts', 'akibank.ts', 'expobank.ts', 'druzhba.ts', 'socium.ts', 'bbr.ts', 'branch-registries.ts']) {
  const source = fs.readFileSync(path.join(sourceRoot, 'providers', file), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  fs.writeFileSync(path.join(outputRoot, 'providers', file.replace(/\.ts$/, '.js')), compiled);
}
const { parseKamkombankData } = require(path.join(outputRoot, 'providers', 'kamkombank.js'));
const { parseAkibankHtml } = require(path.join(outputRoot, 'providers', 'akibank.js'));
const { parseExpobankHtml } = require(path.join(outputRoot, 'providers', 'expobank.js'));
const { parseDruzhbaHtml } = require(path.join(outputRoot, 'providers', 'druzhba.js'));
const { parseSociumHtml } = require(path.join(outputRoot, 'providers', 'socium.js'));
const { parseBbrData } = require(path.join(outputRoot, 'providers', 'bbr.js'));
const { parseBankBranchRegistry } = require(path.join(outputRoot, 'providers', 'branch-registries.js'));
const now = Date.now();
const timestamp = new Date(now).toISOString();
const desks = [
  { id: 'A', bankName: 'Bank A', branchName: 'A', address: 'A, Moscow', zone: 'inside_ttk', active: true },
  { id: 'B', bankName: 'Bank B', branchName: 'B', address: 'B, Moscow', zone: 'inside_ttk', active: true },
];
const quote = (branchId, operation, rate) => ({
  id: `${branchId}-${operation}`, branchId, currency: 'USD', operation, rate,
  sourceName: 'official test fixture', sourceUrl: 'https://example.com/rates',
  sourceType: 'official_site', sourcePublishedAt: timestamp, retrievedAt: timestamp,
  expiresAt: new Date(now + 300_000).toISOString(), branchSpecific: true,
  availability: 'unknown', availableAmountUsd: null, flatFeeRub: 0,
  flatFeeKnown: false, feePerUsd: 0, status: 'published',
});
const config = {
  capitalRub: 600_000, flatFeeRub: 200, minProfitRub: 3_000,
  maxQuoteAgeMs: 900_000, maxFutureSkewMs: 60_000,
  allowedZones: ['inside_ttk', 'ttk_to_mkad'],
};

// Bank A sells USD at 82; Bank B buys USD at 83.
// A correct route must buy via bank_sells and sell via bank_buys.
const valid = buildRoutes(desks, [
  quote('A', 'bank_sells', 82), quote('A', 'bank_buys', 81),
  quote('B', 'bank_sells', 84), quote('B', 'bank_buys', 83),
], config, now);
assert.equal(valid.routes.length, 1);
assert.equal(valid.candidates[0].profitTier, "5_8");
assert.equal(valid.candidates[0].buyRate, 82);
assert.equal(valid.candidates[0].sellRate, 83);
assert.equal(valid.candidates[0].confidence, 'indicative');
assert.ok(valid.candidates[0].warnings.some(w => w.includes('самостоятельно')));

// Phone confirmation is not an eligibility gate; published rates still yield a route.
assert.equal(valid.candidates.length, 1);

// Missing published cash balance is informational, not a route eligibility gate.
const unknownCash = buildRoutes(desks, [
  quote('A', 'bank_sells', 82), quote('A', 'bank_buys', 81),
  quote('B', 'bank_sells', 84), quote('B', 'bank_buys', 83),
], config, now);
assert.equal(unknownCash.routes.length, 1);
assert.ok(unknownCash.candidates[0].warnings.some(w => w.includes('не публикует подтверждённый остаток')));

// A known amount below the requested capital also remains visible with a warning.
const limitedCashQuotes = [
  quote('A', 'bank_sells', 82), quote('A', 'bank_buys', 81),
  quote('B', 'bank_sells', 84), quote('B', 'bank_buys', 83),
];
limitedCashQuotes[0].availability = 'available';
limitedCashQuotes[0].availableAmountUsd = 100;
limitedCashQuotes[3].availability = 'available';
limitedCashQuotes[3].availableAmountUsd = 100;
const limitedCash = buildRoutes(desks, limitedCashQuotes, config, now);
assert.equal(limitedCash.routes.length, 1);
assert.ok(limitedCash.candidates[0].warnings.some(w => w.includes('остаток меньше расчётного объёма')));

// An explicit "unavailable" status is still a hard stop, not merely missing data.
const explicitlyUnavailable = [
  quote('A', 'bank_sells', 82), quote('A', 'bank_buys', 81),
  quote('B', 'bank_sells', 84), quote('B', 'bank_buys', 83),
];
explicitlyUnavailable[0].availability = 'unavailable';
assert.equal(buildRoutes(desks, explicitlyUnavailable, config, now).candidates.length, 0);

// Different branches of the same bank are not a valid buy/sell route.
const sameBankDesks = [
  { id: 'S1', bankName: 'Same Bank', branchName: 'Branch 1', address: 'A, Moscow', zone: 'inside_ttk', active: true },
  { id: 'S2', bankName: 'Same Bank', branchName: 'Branch 2', address: 'B, Moscow', zone: 'inside_ttk', active: true },
];
const sameBankOnly = buildRoutes(sameBankDesks, [
  quote('S1', 'bank_sells', 82), quote('S1', 'bank_buys', 81),
  quote('S2', 'bank_sells', 84), quote('S2', 'bank_buys', 83),
], config, now);
assert.equal(sameBankOnly.candidates.length, 0);

// Banknote-series commission caveats must be surfaced as route warnings.
const commissionCaveatQuotes = [
  quote('A', 'bank_sells', 82), quote('A', 'bank_buys', 81),
  quote('B', 'bank_sells', 84), quote('B', 'bank_buys', 83),
];
commissionCaveatQuotes[3].notes = 'Комиссия при сдаче USD зависит от серии банкнот.';
const commissionCaveat = buildRoutes(desks, commissionCaveatQuotes, config, now);
assert.ok(commissionCaveat.candidates[0].warnings.some(w => w.includes('резерв 200 ₽ может быть недостаточен')));

// A crossed spread is rejected instead of being presented as a possible arbitrage.
const crossed = buildRoutes(desks, [
  quote('A', 'bank_sells', 82), quote('A', 'bank_buys', 84),
  quote('B', 'bank_sells', 85), quote('B', 'bank_buys', 83),
], config, now);
assert.equal(crossed.candidates.length, 0);
assert.ok(crossed.rejectedQuotes.some(x => x.reason === 'crossed_bank_spread_possible_rate_direction_error'));

// Capital changes the USD amount and recalculates net profit and its tier.
const largerCapital = buildRoutes(desks, [
  quote('A', 'bank_sells', 82), quote('A', 'bank_buys', 81),
  quote('B', 'bank_sells', 84), quote('B', 'bank_buys', 83),
], { ...config, capitalRub: 700_000 }, now);
assert.ok(largerCapital.candidates[0].netProfitRub > valid.candidates[0].netProfitRub);
assert.equal(largerCapital.candidates[0].profitTier, "8_plus");
assert.equal(largerCapital.candidates[0].capitalRub, 700_000);

// Positive but sub-threshold routes remain available as diagnostics, not qualifying routes.
const belowThreshold = buildRoutes(desks, [
  quote('A', 'bank_sells', 82), quote('A', 'bank_buys', 81),
  quote('B', 'bank_sells', 84), quote('B', 'bank_buys', 82.3),
], config, now);
assert.equal(belowThreshold.routes.length, 0);
assert.ok(belowThreshold.candidates.length > 0);
assert.ok(belowThreshold.candidates[0].netProfitRub < config.minProfitRub);


// KAMKOMBANK official API: buy is the bank buying USD from the customer;
// sell is the bank selling USD to the customer. Branch IDs remain distinct.
const kamRetrievedAt = new Date(now).toISOString();
const kam = parseKamkombankData({
  date: '11.12.2026',
  result: [
    { address_id: 10532, address: 'Москва, ул.Тверская, 6', currencies: [{ currency_name: 'Доллар США', buy: '82.70', sell: '82.99' }] },
    { address_id: 10531, address: 'Москва, пр.Победы, 2', currencies: [{ currency_name: 'Доллар США', buy: '82.70', sell: '82.99' }] },
    { address_id: 10562, address: 'Санкт-Петербург, Комендантский пр-кт, 21', currencies: [{ currency_name: 'Доллар США', buy: '82.70', sell: '82.99' }] },
  ],
}, [
  { id: 10532, address_name: 'м. Тверская, ул. Тверская, д.6', city: 'Москва', lat: '55.761523', lon: '37.610727', schedules: [{ weekday: 'Понедельник', is_work_day: true, work_hours: { opening_hour: '09:00', closing_hour: '22:00' } }] },
  { id: 10531, address_name: 'м. Парк Победы, пл. Победы, д.2', city: 'Москва', lat: '55.737689', lon: '37.521165', schedules: [{ weekday: 'Понедельник', is_work_day: true, work_hours: { opening_hour: '09:00', closing_hour: '22:00' } }] },
], kamRetrievedAt);
assert.equal(kam.desks.length, 2);
assert.equal(kam.quotes.length, 4);
assert.equal(kam.quotes.find(q => q.branchId === 'kamkom-10532' && q.operation === 'bank_buys').rate, 82.7);
assert.equal(kam.quotes.find(q => q.branchId === 'kamkom-10532' && q.operation === 'bank_sells').rate, 82.99);
assert.equal(kam.quotes[0].sourceType, 'official_api');
assert.equal(kam.quotes[0].branchSpecific, true);
assert.equal(kam.desks.find(d => d.id === 'kamkom-10532').zone, 'inside_ttk');
assert.equal(kam.desks.find(d => d.id === 'kamkom-10531').zone, 'ttk_to_mkad');
assert.match(kam.desks.find(d => d.id === 'kamkom-10532').openingHours, /Пн 09:00–22:00/);


// AKIBANK: official Moscow rate block is paired with the bank's sole published
// Moscow cash office. Purchase/sale are interpreted from the bank perspective.
const aki = parseAkibankHtml(
  '<div class="col-md-4"><h4>г.Москва</h4><div class="footer-currency"><div class="thead"><div class="th currency-date">на 11.12.2026</div><div class="th">USD</div><div class="th">EUR</div><div class="th">CNY</div></div><div class="tbody-row"><div class="td">Покупка</div><div class="td"><span>84.10</span></div></div><div class="tbody-row"><div class="td">Продажа</div><div class="td"><span>85.00</span></div></div></div></div><div class="col-md-4"><h4>г.Уфа</h4></div>',
  '<h2>Дополнительный офис №7 ПАО «АКИБАНК» в г. Москва</h2><table><tr><td>Адрес</td><td>129110, г. Москва, ул. Б. Переяславская, д. 46, стр. 2</td></tr><tr><td>Телефон</td><td>8-800-100-2542</td></tr><tr><td><p>Режим работы</p></td><td><p>Пн–Чт: 09:00–18:00 (касса 09.30–17.00); Пт: 09:00–17:00 (касса 09.30–16.00); Перерыв: 13:00–13:45; Сб, Вс – выходные</p></td></tr></table>',
  kamRetrievedAt,
);
assert.equal(aki.desks.length, 1);
assert.equal(aki.quotes.find(q => q.operation === 'bank_buys').rate, 84.1);
assert.equal(aki.quotes.find(q => q.operation === 'bank_sells').rate, 85);
assert.equal(aki.desks[0].phone, '8-800-100-2542');
assert.match(aki.desks[0].openingHours, /касса 09.30–17.00/);

// Expobank: office-specific filial_id tables, with explicit customer-perspective
// labels in the source. Never reverse the two USD columns.
const expo = parseExpobankHtml(`
<div class="b-exchangefilial _current" data-role="exchange.bycity.filial.current"><div data-role="exchange.bycity.filial.current.name">ДО «Бизнес-центр Павелецкий»</div><div data-role="exchange.bycity.filial.current.address">115035, г. Москва, Космодамианская наб., д. 52, стр. 5</div><div data-role="exchange.bycity.filial.current.worktime">пн–пт 09:30 — 18:30</div></div>
<table class="b-exchangerates__table" data-role="exchange.bycity.filial.rates" data-filial-id="1001197" style=""><tr class="_currency" data-currency="USD"><td><span class="b-exchangerates__rate">83.50</span></td><td><span class="b-exchangerates__rate">84.70</span></td></tr></table>
<table class="b-exchangerates__table" data-role="exchange.bycity.filial.rates" data-filial-id="1001198" style="display:none;"><tr class="_currency" data-currency="USD"><td><span class="b-exchangerates__rate">83.40</span></td><td><span class="b-exchangerates__rate">84.60</span></td></tr></table>
<div id="exchange-filial-modal"><div class="b-exchangefilial " data-filial-id="1001198"><div data-role="exchange.bycity.filial.name">ДО «Тверской»</div><div data-role="exchange.bycity.filial.address">125047, г. Москва, ул. 1-я Тверская-Ямская д. 28</div><div data-role="exchange.bycity.filial.worktime">пн–пт 09:00 — 19:00</div></div></div>
`, kamRetrievedAt);
assert.equal(expo.desks.length, 2);
assert.equal(expo.quotes.find(q => q.branchId === 'expobank-1001197' && q.operation === 'bank_buys').rate, 83.5);
assert.equal(expo.quotes.find(q => q.branchId === 'expobank-1001197' && q.operation === 'bank_sells').rate, 84.7);
assert.equal(expo.desks.find(d => d.id === 'expobank-1001198').zone, 'inside_ttk');
assert.equal(expo.desks.find(d => d.id === 'expobank-1001198').address, '125047, г. Москва, ул. 1-я Тверская-Ямская д. 28');


// Bank Druzhba publishes separate USD tables in two Moscow office tabs.
const druzhba = parseDruzhbaHtml(`
<div class="nav"><a data-id="1">Воронцовский</a><a data-id="2">Никольский</a></div>
<div class="tab" data-id="1"><p>Понедельник-четверг: с 09:30 до 17:30</p><p>Курс актуален на 11.12.2026</p><table>
<tr><td class="body__currency"><span>CNY</span><span>156</span></td><td><span class="body__price">12.30</span></td><td><span class="body__price">0.00</span></td></tr>
<tr><td class="body__currency"><span>EUR</span><span>978</span></td><td><span class="body__price">91.00</span></td><td><span class="body__price">94.20</span></td></tr>
<tr><td class="body__currency"><span>USD</span><span>840</span></td><td><span class="body__price">83.00</span></td><td><span class="body__price">86.00</span></td></tr></table></div>
<div class="tab tab--hidden" data-id="2"><p>Ежедневно с 10:00 до 21:00</p><p>Курс актуален на 11.12.2026</p><table>
<tr><td class="body__currency"><span>CNY</span><span>156</span></td><td><span class="body__price">12.00</span></td><td><span class="body__price">13.00</span></td></tr>
<tr><td class="body__currency"><span>USD</span><span>840</span></td><td><span class="body__price">82.90</span></td><td><span class="body__price">85.90</span></td></tr></table></div>
`, 'Московский филиал 109044, г. Москва, ул. Воронцовская, д. 4, стр. 1 тел.: 8 (495) 419-28-13 Дополнительный офис Никольский 109012, г. Москва, ул. Никольская, д. 19-21/1 тел.: 8 (495) 646-72-13', kamRetrievedAt);
assert.equal(druzhba.desks.length, 2);
assert.equal(druzhba.quotes.find(q => q.branchId === 'druzhba-vorontsovsky' && q.operation === 'bank_buys').rate, 83);
assert.equal(druzhba.quotes.find(q => q.branchId === 'druzhba-vorontsovsky' && q.operation === 'bank_sells').rate, 86);
assert.equal(druzhba.quotes.find(q => q.branchId === 'druzhba-nikolsky' && q.operation === 'bank_buys').rate, 82.9);
assert.equal(druzhba.desks.find(d => d.id === 'druzhba-nikolsky').phone, '+7 (495) 646-72-13');


// Socium Bank: official USD table plus official Moscow cash-office contact details.
const socium = parseSociumHtml(
  '<table><tr><td><b>USD</b></td><td></td><td class="currency-buy">83.51 ₽</td><td class="currency-sell">84.69 ₽</td></tr></table>',
  '<div>Юридический/фактический адрес: 125190, г. Москва, Ленинградский пр., д. 80, к. 16</div><div>Валютно-обменные операции<br>Пн - Пт: 9:30-17:45</div><a href="tel:+74957835547">+7 (495) 783-55-47</a>',
  kamRetrievedAt,
);
assert.equal(socium.desks.length, 1);
assert.equal(socium.quotes.find(q => q.operation === 'bank_buys').rate, 83.51);
assert.equal(socium.quotes.find(q => q.operation === 'bank_sells').rate, 84.69);
assert.equal(socium.quotes[0].availability, 'unknown');
assert.equal(socium.desks[0].phone, '+7 (495) 783-55-47');
assert.match(socium.desks[0].openingHours, /09:30–17:45/);


// BBR Bank: the official API provides a separate cash USD query per Moscow officeId.
const bbr = parseBbrData(
  [
    { id: 2, name: 'Дополнительный офис «Покровка»', address: 'г. Москва, Покровский бульвар, д. 4/17с1', latitude: 55.757972, longitude: 37.645905, servicingForIndividuals: [{ startDayOfWeek: 'MONDAY', endDayOfWeek: 'FRIDAY', startTime: '1970-01-01 09:00:00', endTime: '1970-01-01 18:00:00' }], contacts: [{ name: 'телефон', phoneNumber: '+74953639162' }] },
    { id: 5, name: 'Центральный офис', address: 'г. Москва, пер. 1-й Николощеповский, д. 6с1' },
    { id: 37, name: 'Дополнительный офис «Нахимовский проспект»', address: 'г. Москва, ул. Одесская, д. 2' },
  ],
  [2, 5, 37].map(officeId => ({ officeId, actualAt: '2026-12-11 17:43:00', rates: [{ id: 22907, rateType: 'CASH_EXCHANGE', fromCurrency: { code: 'USD' }, toCurrency: { code: 'RUB' }, buyRate: 83.3, sellRate: 84.7, lot: 1 }] })),
  kamRetrievedAt,
);
assert.equal(bbr.desks.length, 3);
assert.equal(bbr.quotes.length, 6);
assert.equal(bbr.quotes.find(q => q.branchId === 'bbr-2' && q.operation === 'bank_buys').rate, 83.3);
assert.equal(bbr.quotes.find(q => q.branchId === 'bbr-2' && q.operation === 'bank_sells').rate, 84.7);
assert.equal(bbr.quotes.find(q => q.branchId === 'bbr-2').sourcePublishedAt, new Date('2026-12-11T17:43:00+03:00').toISOString());
assert.equal(bbr.quotes[0].availability, 'unknown');
assert.equal(bbr.quotes.every(q => q.branchSpecific), true);
assert.equal(bbr.desks.find(d => d.id === 'bbr-37').zone, 'ttk_to_mkad');
assert.equal(bbr.desks.find(d => d.id === 'bbr-2').phone, '+74953639162');
assert.equal(bbr.desks.find(d => d.id === 'bbr-2').openingHours, 'Пн–Пт 09:00–18:00');
assert.equal(bbr.desks.find(d => d.id === 'bbr-2').latitude, 55.757972);


// Official Bank of Russia branch registry feeds enrich directories without inventing rates.
const kazaniRegistry = parseBankBranchRegistry('bankKazani', `
<table><tr><td>708/0/47</td><td>Большая Дмитровка</td><td>Доп офис</td><td>125009, ГОРОД МОСКВА, УЛ. БОЛЬШАЯ ДМИТРОВКА, Д.16, КОРПУС 1</td><td>13.07.2026</td></tr>
<tr><td>708/0/43</td><td>Мичуринский</td><td>Доп офис</td><td>119192, Г. МОСКВА, МИЧУРИНСКИЙ ПРОСПЕКТ, Д. 34</td><td>13.01.2025</td></tr></table>`, kamRetrievedAt);
assert.equal(kazaniRegistry.desks.length, 2);
assert.equal(kazaniRegistry.desks.find(d => d.branchName === 'Большая Дмитровка').zone, 'inside_ttk');
assert.equal(kazaniRegistry.desks.find(d => d.branchName === 'Мичуринский').zone, 'ttk_to_mkad');
assert.equal(kazaniRegistry.quotes.length, 0);
const akceptRegistry = parseBankBranchRegistry('akcept', '<tr><td>2</td><td>Московский</td><td>Филиал</td><td>115184, ГОРОД МОСКВА, УЛИЦА ПЯТНИЦКАЯ, ДОМ 76</td><td>22.09.2009</td></tr>', kamRetrievedAt);
assert.equal(akceptRegistry.desks.length, 1);
assert.equal(akceptRegistry.desks[0].zone, 'inside_ttk');
assert.equal(akceptRegistry.quotes.length, 0);
const sdmRegistry = parseBankBranchRegistry('sdm', '<tr><td>1637/0/107</td><td>Китай-город</td><td>Доп офис</td><td>101000, Г. МОСКВА, ЛУБЯНСКИЙ ПР., Д. 19</td><td>29.07.2020</td></tr>', kamRetrievedAt);
assert.equal(sdmRegistry.desks.length, 1);
assert.equal(sdmRegistry.desks[0].zone, 'inside_ttk');
assert.equal(sdmRegistry.quotes.length, 0);

fs.rmSync(outputRoot, { recursive: true, force: true });
console.log('Scanner tests passed: direction, phone-independent eligibility, informational cash availability, crossed-spread guard, capital-sensitive profit tiers, threshold diagnostics, same-bank route exclusion, banknote commission warnings, KAMKOMBANK API parsing, AKIBANK official Moscow parsing, Expobank branch tables, Bank Druzhba Moscow branch tabs, Socium Bank Moscow office, BBR Bank per-office GraphQL quotes, Bank of Russia branch registries for Kazani/Akcept/SDM, and rate directions.');
