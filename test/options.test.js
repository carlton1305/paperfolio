import test from 'node:test';
import assert from 'node:assert/strict';
import { newAccount, restart, summarize, trade, undoRestart } from '../public/shared/engine.js';
import { chainFor, closeOf, makeId, optionsToCheck, parseId, summarizeOptions, tradeOption, updateOptions } from '../public/shared/options.js';
import { createApi } from '../public/shared/api.js';
import { demoMarket } from '../public/shared/demo.js';
import { estimateOptions, expiriesFrom, fairValue } from '../public/shared/pricing.js';

const HOUR = 3_600_000, DAY = 24 * HOUR, EXPIRY = '2027-01-15', START = Date.UTC(2026, 11, 21, 15), END = closeOf(EXPIRY);
const stock = { symbol: 'ABC', name: 'Abc', price: 100, currency: 'USD', type: 'EQUITY' };
const contract = (type, strike, bid, ask, extra = {}) => ({ id: makeId('ABC', EXPIRY, type, strike), type, strike, expiry: EXPIRY, bid, ask, last: ask, prevClose: bid, ...extra });
const call = contract('call', 100, 1.9, 2), put = contract('put', 100, 2.9, 3);
const day = (t, c) => ({ t, o: c, h: c, l: c, c, v: 1 });
const own = (a) => Object.values(a.options);

test('contract names and closing times', () => {
  assert.equal(makeId('AAPL', '2027-01-15', 'call', 252.5), 'AAPL270115C00252500');
  assert.deepEqual(parseId('AAPL270115P00252500'), { root: 'AAPL', expiry: '2027-01-15', type: 'put', strike: 252.5 });
  for (const bad of ['', null, 'AAPL', '__proto__', 'AAPL270115X00252500']) assert.throws(() => parseId(bad));
  assert.equal(new Date(closeOf('2027-01-15')).toISOString(), '2027-01-15T21:00:00.000Z');
  assert.equal(new Date(closeOf('2027-07-16')).toISOString(), '2027-07-16T20:00:00.000Z');
});

test('buys at the ask, sells at the bid, 100 shares a contract', () => {
  const a = newAccount(1000);
  tradeOption(a, stock, call, { side: 'buy', contracts: 3 }, START);
  assert.equal(a.cash, 40000);
  const s = tradeOption(a, stock, call, { side: 'sell', contracts: 1 }, START);
  assert.deepEqual([s.amount, s.gain], [19000, -1000]);
  tradeOption(a, stock, call, { side: 'sell', all: true }, START);
  assert.deepEqual(a.options, {}); assert.equal(a.cash, 97000);
});

test('refuses bad option orders without touching the account', () => {
  const a = newAccount(1000); tradeOption(a, stock, call, { side: 'buy', contracts: 1 }, START);
  const before = JSON.stringify(a);
  for (const [c, order, now] of [
    [call, { side: 'buy', contracts: 5 }], [call, { side: 'buy', contracts: 0.5 }], [call, { side: 'buy', contracts: -1 }], [call, { side: 'buy', contracts: 'x' }], [call, { side: 'buy', all: true }], [call, {}],
    [call, { side: 'sell', contracts: 2 }], [put, { side: 'sell', contracts: 1 }], [put, { side: 'sell', all: true }],
    [{ ...call, ask: 0 }, { side: 'buy', contracts: 1 }], [{ ...call, bid: 0 }, { side: 'sell', contracts: 1 }], [call, { side: 'sell', contracts: 1 }, END],
  ]) assert.throws(() => tradeOption(a, stock, c, order, now ?? START), { name: 'Error' });
  assert.throws(() => tradeOption(a, { ...stock, currency: 'CAD' }, call, { side: 'buy', contracts: 1 }, START));
  assert.equal(JSON.stringify(a), before);
});

test('expired contracts are paid out once, from that day\'s close', () => {
  const a = newAccount(1000);
  tradeOption(a, stock, call, { side: 'buy', contracts: 1 }, START); tradeOption(a, stock, put, { side: 'buy', contracts: 1 }, START);
  const points = [day(END - DAY, 90), day(END - 6.5 * HOUR, 107.5), day(END + 3 * DAY, 200)];
  assert.deepEqual(optionsToCheck(a, START + HOUR), []);
  updateOptions(a, 'ABC', { points, splits: [] }, END + 60_000);
  assert.equal(own(a).length, 2, 'waits for the close to be in');
  updateOptions(a, 'ABC', { points: points.slice(0, 1), splits: [] }, END + 2 * HOUR);
  assert.equal(own(a).length, 2, 'waits when the day is missing');
  updateOptions(a, 'ABC', { points, splits: [] }, END + 5 * DAY); updateOptions(a, 'ABC', { points, splits: [] }, END + 6 * DAY);
  assert.deepEqual(a.options, {}); assert.equal(a.cash, 50000 + 75000);
  assert.deepEqual(a.trades.slice(-2).map((t) => [t.side, t.amount, t.gain]), [['expire', 75000, 55000], ['expire', 0, -30000]]);
});

test('an expiry on a holiday uses the day before', () => {
  const a = newAccount(1000); tradeOption(a, stock, call, { side: 'buy', contracts: 1 }, START);
  updateOptions(a, 'ABC', { points: [day(END - DAY, 103), day(END + 3 * DAY, 200)], splits: [] }, END + 5 * DAY);
  assert.equal(a.trades.at(-1).amount, 30000);
});

test('splits keep the payout the same, before or after expiry', () => {
  const pay = (splits, close) => {
    const a = newAccount(1000); tradeOption(a, stock, call, { side: 'buy', contracts: 1 }, START);
    updateOptions(a, 'ABC', { points: [day(END - 6.5 * HOUR, close)], splits }, END + 5 * DAY);
    return a.trades.at(-1).amount;
  };
  assert.equal(pay([], 110), 100000);
  assert.equal(pay([{ t: START + DAY, ratio: 4 }], 27.5), 100000, '4 for 1 while held');
  assert.equal(pay([{ t: START + DAY, ratio: 1.5 }], 110 / 1.5), 100000, '3 for 2 while held');
  assert.equal(pay([{ t: START + DAY, ratio: 0.1 }], 1100), 100000, 'reverse split while held');
  assert.equal(pay([{ t: END + DAY, ratio: 4 }], 27.5), 100000, 'split after expiry restates the close');
  assert.equal(pay([{ t: START - DAY, ratio: 4 }], 110), 100000, 'split before buying');
  const a = newAccount(1000); tradeOption(a, stock, call, { side: 'buy', contracts: 1 }, START);
  updateOptions(a, 'ABC', { points: [], splits: [{ t: START + DAY, ratio: 4 }] }, START + 2 * DAY);
  assert.deepEqual([own(a)[0].contracts, own(a)[0].strike, Object.keys(a.options)[0]], [4, 25, 'ABC270115C00025000']);
});

test('value uses the middle price, then the stock price, then what was paid', () => {
  const a = newAccount(1000); tradeOption(a, stock, call, { side: 'buy', contracts: 1 }, START);
  const value = (quotes, chains) => { const s = summarize(a, quotes, summarizeOptions(a, quotes, chains)); return [s.options[0].value, s.value, s.complete]; };
  assert.deepEqual(value({}, { ABC: new Map([[call.id, call]]) }), [19500, 99500, true]);
  assert.deepEqual(value({}, { ABC: new Map([[call.id, { ...call, bid: 0, ask: 0.02, last: 9 }]]) }), [100, 80100, true]);
  assert.deepEqual(value({ ABC: { price: 104 } }, { ABC: new Map() }), [40000, 120000, true]);
  assert.deepEqual(value({ ABC: { price: 104 } }, {}), [20000, 100000, false]);
});

test('an account from before puts and calls still works, resets and undoes', () => {
  const a = newAccount(1000); delete a.options;
  trade(a, stock, { side: 'buy', shares: 1 });
  assert.deepEqual(summarizeOptions(a, {}, {}), []); assert.deepEqual(optionsToCheck(a), []);
  restart(a, 500); delete a.past[0].options; // saved by the older version
  tradeOption(a, stock, call, { side: 'buy', contracts: 1 }, START);
  undoRestart(a, a.past[0].at);
  assert.deepEqual(a.options, {}); assert.equal(a.holdings.ABC.shares, 1);
  tradeOption(a, stock, call, { side: 'buy', contracts: 1 }, START); restart(a, 500);
  assert.deepEqual(a.options, {});
  undoRestart(a, a.past[0].at); assert.equal(own(a)[0].contracts, 1);
});

test('estimates follow the formula and stay sellable after leaving the list', () => {
  assert.ok(Math.abs(fairValue('call', 100, 100, 1, 0.2).value - 9.925) < 0.01); // textbook value at 4% interest
  assert.ok(Math.abs(fairValue('put', 100, 100, 1, 0.2).value - 6.004) < 0.01);
  const closes = Array.from({ length: 300 }, (_, i) => 100 * (1 + 0.01 * (i % 2))), at = (price) => estimateOptions({ ...stock, symbol: 'BRK-B', price, prevClose: price }, closes, START);
  const chain = at(100);
  for (const c of chain.contracts) assert.ok(c.bid >= 0 && c.ask > c.bid && c.chance >= 0 && c.chance <= 1 && c.ask >= Math.max(0, c.type === 'call' ? 100 - c.strike : c.strike - 100), c.id);
  const view = chainFor(chain, 'BRK-B', undefined, START);
  assert.deepEqual([view.expiry, view.expiries.length, view.rows[0].strike], ['2027-01-15', expiriesFrom(START).length, 60]);
  const id = 'BRKB270115C00100000', later = at(300);
  assert.equal(later.byId.has(id), false); assert.ok(later.byId.get(id).bid > 190);
  assert.equal(later.byId.get('ABC270115C00100000'), undefined); assert.equal(later.byId.get('BRKB261218C00100000'), undefined);
  assert.throws(() => estimateOptions({ ...stock, currency: 'CAD' }, closes)); assert.throws(() => estimateOptions(stock, closes.slice(0, 5)));
});

test('expiry dates are Fridays, or Thursdays when the market is closed', () => {
  const list = expiriesFrom(Date.UTC(2026, 11, 26));
  assert.deepEqual(list.slice(0, 5), ['2026-12-31', '2027-01-08', '2027-01-15', '2027-01-22', '2027-02-19']);
  assert.ok(list.includes('2027-06-17')); // Juneteenth 2027 is a Saturday, so that Friday is closed
  assert.ok(expiriesFrom(Date.UTC(2027, 2, 22)).includes('2027-03-25')); // Good Friday is March 26
  assert.equal(expiriesFrom(closeOf('2027-01-08'))[0], '2027-01-15');
});

test('through the site: choose, buy, see it in the portfolio, sell', async () => {
  const handle = createApi(demoMarket), a = newAccount(100_000);
  const { body: chain } = await handle('GET', '/api/options/BRWN', {}, {}, null), c = chain.rows[Math.floor(chain.rows.length / 2)].call;
  const bought = (await handle('POST', '/api/trade-option', {}, { symbol: 'BRWN', id: c.id, side: 'buy', contracts: 2 }, a)).body.portfolio;
  assert.equal(bought.options[0].contracts, 2); assert.equal(bought.holdings.length, 0); assert.ok(bought.complete);
  assert.equal(bought.value, bought.cash + bought.options[0].value);
  await assert.rejects(handle('POST', '/api/trade-option', {}, { symbol: 'VOLT', id: c.id, side: 'buy', contracts: 1 }, a));
  await assert.rejects(handle('POST', '/api/trade-option', {}, { symbol: 'BRWN', id: c.id.slice(0, -8) + '00001000', side: 'buy', contracts: 1 }, a), /not listed/);
  const sold = (await handle('POST', '/api/trade-option', {}, { symbol: 'BRWN', id: c.id, side: 'sell', all: true }, a)).body.portfolio;
  assert.deepEqual(sold.options, []); assert.equal(sold.trades.length, 2);
});
