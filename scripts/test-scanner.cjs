const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ts = require('typescript');

const sourceRoot = path.resolve(__dirname, '..', 'scanner');
const outputRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'moscow-scanner-test-'));
for (const file of ['types.ts', 'validate.ts', 'engine.ts']) {
  const source = fs.readFileSync(path.join(sourceRoot, file), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  fs.writeFileSync(path.join(outputRoot, file.replace(/\.ts$/, '.js')), compiled);
}

const { buildRoutes } = require(path.join(outputRoot, 'engine.js'));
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

fs.rmSync(outputRoot, { recursive: true, force: true });
console.log('Scanner tests passed: direction, phone-independent eligibility, informational cash availability, crossed-spread guard, capital-sensitive profit tiers, threshold diagnostics.');
