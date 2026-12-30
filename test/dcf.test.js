import test from 'node:test';
import assert from 'node:assert/strict';
import { dcf, growthFor, growthRange, valuationFor } from '../public/shared/dcf.js';
import { countShares, parseFinancials, parseMoney } from '../lib/financials.js';
import { demoMarket } from '../public/shared/demo.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
const base = { start: 100, growth: 0.03, discount: 0.1, longRun: 0.03, cash: 50, debt: 20, shares: 10 };

test('steady growth gives the textbook growing-perpetuity value', () => {
  const r = dcf(base);
  near(r.tenYears + r.later, 103 / 0.07);
  near(r.perShare, (103 / 0.07 + 30) / 10);
});

test('growth holds for five years, then slides to the long-run rate', () => {
  let flow = 100, sum = 0;
  [0.13, 0.13, 0.13, 0.13, 0.13, 0.11, 0.09, 0.07, 0.05, 0.03].forEach((g, i) => { flow *= 1 + g; sum += flow / 1.1 ** (i + 1); });
  near(dcf({ ...base, growth: 0.13 }).tenYears, sum);
});

test('the graphs use the same yearly figures, and the growth range holds the guess', () => {
  const r = dcf(base);
  near(r.years.reduce((n, y) => n + y.today, 0), r.tenYears);
  assert.equal(r.years.length, 10); near(r.years[0].flow, 103);
  for (const [g, need] of [[0.077, 0.188], [0.05, 0.85], [-0.05, -0.15], [0.2, null], [-0.6, null]]) {
    const { at, values } = growthRange(g, need);
    near(values[at], g); assert.ok(values.length > 5 && values.length < 60, `${values.length}`);
  }
});

test('inputs with no answer give null, and the implied growth matches the price', () => {
  for (const bad of [{ start: -5 }, { start: NaN }, { shares: 0 }, { discount: 0.035 }]) assert.equal(dcf({ ...base, ...bad }).perShare, null);
  const g = growthFor(300, base);
  near(dcf({ ...base, growth: g }).perShare, 300);
  assert.equal(growthFor(1e9, base), null);
});

test('the newest report wins, and stale interest is dropped', () => {
  const row = (type, ...vals) => ({ meta: { type: [type] }, [type]: vals.map(([asOfDate, raw]) => ({ asOfDate, currencyCode: 'USD', reportedValue: { raw } })) });
  const f = parseFinancials({ timeseries: { result: [row('trailingFreeCashFlow', ['2025-06-30', -7]), row('annualFreeCashFlow', ['2024-12-31', 4], ['2025-12-31', 5]), row('annualInterestExpense', ['2022-12-31', 9]), row('quarterlyOrdinarySharesNumber', ['2026-09-30', 10]), { meta: { type: ['annualTotalDebt'] } }] } });
  assert.deepEqual(f.latest, { date: '2025-12-31', value: 5 });
  assert.equal(f.interest, null); assert.equal(f.debt, null); assert.equal(f.currency, 'USD');
});

test('share counts follow splits and US-listed foreign shares', () => {
  const on = { date: '2026-06-30', value: 1000 }, split = [{ t: Date.parse('2026-08-01'), ratio: 4 }, { t: Date.parse('2026-01-01'), ratio: 2 }];
  assert.deepEqual(countShares(on, split, 10, null), { shares: 4000, sharesChecked: false });
  assert.deepEqual(countShares(on, [], 10, 5000), { shares: 500, sharesChecked: true });
  assert.deepEqual(countShares(on, [], 10, 10_300), { shares: 1000, sharesChecked: true });
  assert.equal(parseMoney('$3.51T'), 3.51e12); assert.equal(parseMoney('-'), null);
});

test('funds, banks and other currencies are turned down', async () => {
  const v = await demoMarket.valuation('BRWN');
  assert.ok(dcf(v).perShare > 0 && v.discount >= 0.06 && v.discount <= 0.15);
  await assert.rejects(demoMarket.valuation('MKT'), /single companies/);
  await assert.rejects(demoMarket.valuation('HARB'), /banks/);
  assert.throws(() => valuationFor({ type: 'EQUITY', currency: 'USD', price: 1 }, { currency: 'TWD', latest: { value: 1 }, shares: 1, revenue: [] }, [], [], 0.04), /reports in TWD/);
});
