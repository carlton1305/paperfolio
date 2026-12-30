// Made-up companies with made-up prices, for the preview and for `npm run demo`.
import { UserError } from './engine.js';
import { estimateOptions } from './pricing.js';
import { tone } from './tone.js';
import { valuationFor } from './dcf.js';

const DAY = 86_400_000;
const COMPANIES = [
  // symbol, name, start price, yearly drift, yearly volatility, link to the market, type, sector
  ['MKT', 'Whole Market Fund', 240, 0.10, 0.15, 1, 'ETF', 'Index fund'],
  ['BRWN', 'Brown Kettle Coffee', 38, 0.17, 0.27, 0.9, 'EQUITY', 'Restaurants'],
  ['VOLT', 'Voltway Motors', 60, 0.22, 0.52, 1.7, 'EQUITY', 'Car makers'],
  ['PIXL', 'Pixelforge Games', 85, 0.05, 0.40, 1.3, 'EQUITY', 'Video games'],
  ['ORBT', 'Orbit Chipworks', 48, 0.34, 0.45, 1.6, 'EQUITY', 'Semiconductors'],
  ['HARB', 'Harbor National Bank', 52, 0.08, 0.24, 1.0, 'EQUITY', 'Banks'],
  ['LEAF', 'Leafline Grocers', 71, 0.06, 0.18, 0.5, 'EQUITY', 'Food stores'],
  ['MEND', 'Mendwell Health', 110, 0.09, 0.26, 0.6, 'EQUITY', 'Drug makers'],
  ['SKYP', 'Skypath Airlines', 44, -0.04, 0.42, 1.4, 'EQUITY', 'Airlines'],
];

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const normal = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const hash = (s) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;

const EPOCH = Date.UTC(2020, 0, 1, 21);
const cache = new Map();
function daily(symbol) {
  const today = Math.floor((Date.now() - EPOCH) / DAY);
  const hit = cache.get(symbol);
  if (hit?.today === today) return hit.points;
  const [, , start, drift, vol, link] = COMPANIES.find((c) => c[0] === symbol);
  const points = [];
  let price = start;
  for (let d = 0; d <= today; d++) {
    const t = EPOCH + d * DAY, wd = new Date(t).getUTCDay();
    if (wd === 0 || wd === 6) continue;
    const m = normal(rng(d * 7919 + 13)), r = rng(hash(symbol) + d * 104729);
    const own = Math.sqrt(Math.max(vol ** 2 - (link * 0.15) ** 2, 0));
    const change = (drift - vol ** 2 / 2) / 252 + (link * 0.15 * m + own * normal(r)) / Math.sqrt(252);
    const o = price * (1 + (r() - 0.5) * 0.006);
    price *= Math.exp(change);
    const spread = (vol / 40) * r();
    points.push({ t, o, h: Math.max(o, price) * (1 + spread), l: Math.min(o, price) * (1 - spread), c: price, v: Math.round((2 + 6 * r() + Math.abs(change) * 120) * 1e6) });
  }
  cache.set(symbol, { today, points });
  return points;
}

function intraday(symbol, days, stepMin) {
  const d = daily(symbol), out = [];
  for (let k = days; k >= 1; k--) {
    const from = d.at(-k - 1).c, to = d.at(-k).c, n = Math.floor(390 / stepMin), r = rng(hash(symbol) + d.at(-k).t / DAY);
    const walk = [0];
    for (let i = 1; i <= n; i++) walk.push(walk[i - 1] + normal(r));
    for (let i = 0; i <= n; i++) {
      const bridge = walk[i] - (walk[n] * i) / n;
      const c = (from + ((to - from) * i) / n) * (1 + bridge * 0.0012);
      out.push({ t: d.at(-k).t - (n - i) * stepMin * 60_000, o: c, h: c, l: c, c, v: Math.round((0.5 + r()) * 1e5) });
    }
  }
  return out;
}

function company(symbol) {
  const c = COMPANIES.find((x) => x[0] === symbol);
  if (!c) throw new UserError(`No stock called ${symbol} in the sample market.`, 404);
  return c;
}

export const demoMarket = {
  demo: true, benchmark: 'MKT', popular: COMPANIES.map((c) => c[0]),
  daily,
  async quote(symbol) {
    const [, name, , , , , type] = company(symbol);
    const d = daily(symbol), last = d.at(-1), year = d.slice(-252);
    const wiggle = 1 + 0.0015 * Math.sin(Date.now() / 40_000 + hash(symbol));
    return {
      symbol, name, type, currency: 'USD', exchange: 'Sample market', price: Math.round(last.c * wiggle * 100) / 100,
      prevClose: d.at(-2).c, time: Date.now(), open: true, dayHigh: last.h, dayLow: last.l, volume: last.v,
      yearHigh: Math.max(...year.map((p) => p.h)), yearLow: Math.min(...year.map((p) => p.l)),
    };
  },
  async history(symbol, range) {
    company(symbol);
    const d = daily(symbol);
    const weekly = (years) => () => d.slice(-261 * years).filter((_, i) => i % 5 === 4);
    const points = { '1D': () => intraday(symbol, 1, 5), '5D': () => intraday(symbol, 5, 30), '2Y': () => d.slice(-504), '5Y': weekly(5), '10Y': weekly(10), '20Y': weekly(20) }[range]();
    return { points, splits: [] };
  },
  async options(symbol) { return estimateOptions(await this.quote(symbol), daily(symbol).map((p) => p.c)); },
  async search(q) {
    const s = q.toLowerCase();
    return COMPANIES.filter((c) => s && (c[0].toLowerCase().startsWith(s) || c[1].toLowerCase().includes(s)))
      .map((c) => ({ symbol: c[0], name: c[1], exchange: 'Sample market', type: c[6] }));
  },
  async news(symbol) {
    const [, name] = company(symbol), up = daily(symbol).at(-1).c > daily(symbol).at(-22).c;
    const titles = [
      up ? `${name} shares climb after a strong month` : `${name} shares fall as buyers step back`,
      `${name} sets a date for its next earnings report`,
      `Analyst upgrades ${name}, citing steady growth`,
      `What to watch at ${name} this quarter`,
      `${name} warns of higher supply costs next year`,
      `Three questions investors are asking about ${name}`,
    ];
    return {
      failed: [],
      items: titles.map((title, i) => ({ title, url: null, source: ['Sample Wire', 'Example Business Daily', 'Placeholder Post'][i % 3], time: Date.now() - (i * 9 + 2) * 3_600_000, summary: '', via: 'Sample', about: true, tone: tone(title) })),
    };
  },
  async valuation(symbol) {
    const c = company(symbol), quote = await this.quote(symbol), r = rng(hash(symbol) + 7), shares = Math.round(2e8 + r() * 9e8), year = new Date().getUTCFullYear();
    const growth = 0.02 + r() * 0.12, now = c[3] < 0 ? -4e8 : shares * quote.price * (0.03 + r() * 0.04), past = (v) => [3, 2, 1, 0].map((n) => ({ date: `${year - 1 - n}-12-31`, value: v / (1 + growth) ** n }));
    const accounts = { currency: 'USD', sector: c[7] === 'Banks' ? 'Financial Services' : c[7], industry: c[7], flows: past(now), revenue: past(Math.abs(now) * 8), latest: past(now).at(-1), interest: now > 0 ? now * 0.05 : 5e7, tax: 0.21, cash: Math.abs(now) * 1.5, debt: Math.abs(now) * 1.2, shares, sharesChecked: true };
    return valuationFor(quote, accounts, daily(symbol).slice(-504), daily('MKT').slice(-504), 0.045);
  },
  async stats(symbol) {
    const c = company(symbol), r = rng(hash(symbol)), price = daily(symbol).at(-1).c, pe = 11 + r() * 30;
    if (c[6] === 'ETF') return { source: 'Sample data', rows: [['Category', c[7]], ['Yearly fee', '0.05%']] };
    return { source: 'Sample data', rows: [['Sector', c[7]], ['Market value', `$${(4 + r() * 90).toFixed(1)}B`], ['P/E', pe.toFixed(1)], ['Earnings per share', `$${(price / pe).toFixed(2)}`], ['Dividend yield', `${(r() * 3).toFixed(2)}%`], ['Profit margin', `${(4 + r() * 22).toFixed(1)}%`], ['Debt / equity', (r() * 1.6).toFixed(2)]] };
  },
};
