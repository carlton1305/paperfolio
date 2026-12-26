import test from 'node:test';
import assert from 'node:assert/strict';
import { newAccount, addFunds, trade, applySplits, summarize } from '../public/shared/engine.js';
import * as ind from '../public/shared/indicators.js';
import { parseRss, parseFinviz, mergeNews } from '../lib/news.js';
import { parseChart, withLatestDay } from '../lib/market.js';

const q = (price, extra = {}) => ({ symbol: 'ABC', name: 'Abc', price, prevClose: price, currency: 'USD', type: 'EQUITY', ...extra });

test('buy, part sell and sell all keep every cent', () => {
  const a = newAccount(1000);
  trade(a, q(33.33), { side: 'buy', dollars: 500 });
  assert.equal(a.cash, 50000);
  const s = trade(a, q(40), { side: 'sell', shares: 5 });
  assert.equal(s.amount, 20000);
  trade(a, q(40), { side: 'sell', all: true });
  assert.deepEqual(a.holdings, {});
  const gains = a.trades.reduce((n, t) => n + (t.gain ?? 0), 0);
  assert.equal(a.cash, a.deposited + gains);
});

test('refuses bad orders without touching the account', () => {
  const a = newAccount(100), before = JSON.stringify(a);
  for (const [quote, order] of [
    [q(10), { side: 'buy', shares: 11 }], [q(10), { side: 'sell', shares: 1 }], [q(10), { side: 'sell', all: true }],
    [q(10), { side: 'buy', shares: -1 }], [q(10), { side: 'buy', shares: 'x' }], [q(10), { side: 'buy', dollars: Infinity }],
    [q(10), { side: 'short', shares: 1 }], [q(10, { currency: 'GBP' }), { side: 'buy', shares: 1 }], [q(10, { type: 'INDEX' }), { side: 'buy', shares: 1 }], [q(undefined), { side: 'buy', shares: 1 }],
  ]) assert.throws(() => trade(a, quote, order));
  assert.equal(JSON.stringify(a), before);
  assert.throws(() => addFunds(a, 1e9)); assert.throws(() => newAccount(0));
});

test('added money is not counted as profit', () => {
  const a = newAccount(1000); addFunds(a, 500);
  assert.equal(summarize(a, {}).gain, 0);
});

test('a split changes shares, not cost, and applies once', () => {
  const a = newAccount(1000); trade(a, q(100), { side: 'buy', shares: 2 }, 1000);
  const splits = [{ t: 500, ratio: 3 }, { t: 2000, ratio: 10 }];
  applySplits(a, 'ABC', splits, 3000); applySplits(a, 'ABC', splits, 4000);
  assert.equal(a.holdings.ABC.shares, 20); assert.equal(a.holdings.ABC.cost, 20000);
});

test('indicators', () => {
  assert.deepEqual(ind.sma([1, 2, 3, 4], 2), [null, 1.5, 2.5, 3.5]);
  const up = Array.from({ length: 60 }, (_, i) => 100 + i);
  assert.equal(ind.rsi(up).at(-1), 100);
  assert.equal(ind.rsi(Array(30).fill(5)).at(-1), 50);
  assert.equal(ind.macd(up).line.length, 60);
  assert.ok(Math.abs(ind.maxDrawdown([10, 20, 5, 30]) + 0.75) < 1e-12);
  const wave = Array.from({ length: 80 }, (_, i) => 100 + 5 * Math.sin(i));
  assert.ok(Math.abs(ind.beta(wave, wave) - 1) < 1e-9);
  // Wilder's published example (first RSI value about 70.5)
  const w = [44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.1, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28];
  assert.ok(Math.abs(ind.rsi(w).at(-1) - 70.5) < 0.2);
});

test('news parsing, merging and unsafe links', () => {
  const rss = `<rss><item><title><![CDATA[Acme &amp; Co surges - Reuters]]></title><link>https://a.com/1</link><source url="x">Reuters</source><pubDate>Tue, 22 Dec 2026 10:00:00 GMT</pubDate></item><item><title>Bad</title><link>javascript:alert(1)</link></item></rss>`;
  const items = parseRss(rss, 'Google News');
  assert.equal(items.length, 1); assert.equal(items[0].title, 'Acme & Co surges');
  const html = `<table class="x snapshot-table2"><tr><td>P/E</td><td><b>31.2</b></td><td>Market Cap</td><td><b>3.1T</b></td></tr></table>
  <table id="news-table"><tr><td>Dec-21-26 04:30PM</td><td><a class="tab-link-news" href="https://b.com/2">Acme cuts jobs</a><span>(Bloomberg)</span></td></tr><tr><td>09:00AM</td><td><a href="/news/5">Acme &amp; Co surges!</a><span>(Finviz)</span></td></tr></table>`;
  const f = parseFinviz(html);
  assert.deepEqual(f.stats, [['Market value', '$3.1T'], ['P/E', '31.2']]);
  assert.equal(new Date(f.news[0].time).toISOString(), '2026-12-21T21:30:00.000Z');
  assert.equal(f.news[1].url, 'https://finviz.com/news/5');
  const merged = mergeNews([items, f.news]);
  assert.equal(merged.length, 2); assert.equal(merged[1].tone, 'negative');
});

test('chart parsing drops empty bars and reports unknown tickers', () => {
  const c = parseChart({ chart: { result: [{ meta: {}, timestamp: [1, 2], indicators: { quote: [{ open: [1, null], high: [1, null], low: [1, null], close: [1, null], volume: [5, null] }] }, events: { splits: { 1: { date: 1, numerator: 4, denominator: 1 } } } }] } }, 'A');
  assert.equal(c.points.length, 1); assert.equal(c.splits[0].ratio, 4);
  assert.throws(() => parseChart({ chart: { result: null, error: { code: 'Not Found' } } }, 'ZZZ'), /ZZZ/);
});

test('weekly prices line up by week even when stamped on different days', () => {
  const mon = Date.UTC(2026, 11, 14), day = 86_400_000, p = (t, c) => ({ t, c });
  const a = ind.alignDays([[p(mon, 1), p(mon + 7 * day, 2)], [p(mon + 6 * day, 5), p(mon + 8 * day, 6)]], ind.weekKey);
  assert.deepEqual(a.closes, [[1, 2], [5, 6]]);
});

test('a missing newest day is added from the live price, once', () => {
  const day = 86_400_000, t = Date.UTC(2026, 11, 21, 14, 30), points = [{ t, o: 1, h: 1, l: 1, c: 10, v: 1 }];
  const meta = { regularMarketTime: (t + day + 6.5 * 3_600_000) / 1000, regularMarketPrice: 9, gmtoffset: -18000 };
  assert.deepEqual(withLatestDay({ meta, points, splits: [] }).points.map((p) => p.c), [10, 9]);
  assert.equal(withLatestDay({ meta: { ...meta, regularMarketTime: t / 1000 + 6.5 * 3600 }, points, splits: [] }).points.length, 1);
});
