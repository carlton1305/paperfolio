// Estimated prices for puts and calls. Real ones need a paid or signed-up data service, so these come from the
// Black-Scholes formula, using the stock's price and how much it has moved lately. Dividends and earnings dates are left out.
import { UserError } from './engine.js';
import { volatility } from './indicators.js';
import { closeOf, makeId, nyDate, parseId, rootOf } from './options.js';

const DAY = 86_400_000, RATE = 0.04;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const round2 = (n) => Math.round(n * 100) / 100;

/** Chance that a normal variable is below x. */
export function bell(x) {
  const t = 1 / (1 + 0.2316419 * Math.abs(x)), tail = 0.3989422804 * Math.exp((-x * x) / 2) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x > 0 ? 1 - tail : tail;
}
export function fairValue(type, price, strike, years, vol) {
  const d1 = (Math.log(price / strike) + (RATE + (vol * vol) / 2) * years) / (vol * Math.sqrt(years)), d2 = d1 - vol * Math.sqrt(years), later = strike * Math.exp(-RATE * years);
  if (type === 'call') return { value: price * bell(d1) - later * bell(d2), chance: bell(d2) };
  // US contracts can be used early, so a put is never worth less than using it today.
  return { value: Math.max(later * bell(-d2) - price * bell(-d1), strike - price), chance: bell(-d2) };
}

/** Expected yearly movement: the last three months and the last year, averaged, plus the bit extra that option sellers usually ask. */
function expectedVolatility(closes) {
  const recent = volatility(closes.slice(-64)), year = volatility(closes.slice(-253));
  return clamp(Math.sqrt((recent ** 2 + year ** 2) / 2) * 1.1, 0.08, 3);
}

/** Good Friday, from the usual Easter calculation. */
function goodFriday(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7, n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  return new Date(Date.UTC(y, Math.floor(n / 31) - 1, (n % 31) + 1) - 2 * DAY).toISOString().slice(0, 10);
}
/** Fridays when the US market is closed. A holiday on a Saturday is taken on the Friday, except New Year's Day. */
const closedOn = (friday) => ['01-01', '06-19', '06-18', '07-04', '07-03', '12-25', '12-24'].includes(friday.slice(5)) || friday === goodFriday(Number(friday.slice(0, 4)));

/** The next four Fridays, then the third Friday of each month for a year. When the market is closed that day, it is the Thursday. */
export function expiriesFrom(now) {
  const text = (t) => new Date(t).toISOString().slice(0, 10), start = Date.parse(`${nyDate(now)}T12:00Z`);
  return Array.from({ length: 380 }, (_, i) => start + i * DAY).filter((t) => new Date(t).getUTCDay() === 5)
    .map((t) => ({ monthly: text(t).slice(8) >= '15' && text(t).slice(8) <= '21', day: closedOn(text(t)) ? text(t - DAY) : text(t) }))
    .filter((x) => closeOf(x.day) > now).filter((x, i) => i < 4 || x.monthly).map((x) => x.day);
}
const stepFor = (price) => [[5, 0.5], [25, 1], [60, 2.5], [250, 5], [1000, 10], [5000, 50]].find(([top]) => price < top)?.[1] ?? 100;

/** { contracts, byId }. byId.get also prices a contract that has dropped off the list, so one you own can always be sold. */
export function estimateOptions(quote, closes, now = Date.now()) {
  const { symbol, price } = quote, root = rootOf(symbol);
  if (quote.currency !== 'USD' || !['EQUITY', 'ETF'].includes(quote.type)) throw new UserError(`Puts and calls work with US stocks and ETFs, not with ${symbol}.`, 404);
  if (!(price > 0) || closes.length < 30) throw new UserError(`There are not enough prices for ${symbol} to work out its puts and calls.`, 404);
  const base = expectedVolatility(closes), before = quote.prevClose > 0 ? quote.prevClose : price;
  const contract = (type, strike, expiry) => {
    const years = (closeOf(expiry) - now) / (365 * DAY);
    if (!(years > 0) || !(strike > 0)) return undefined;
    const iv = base * (1 + Math.min(1, 0.5 * Math.log(strike / price) ** 2)), { value, chance } = fairValue(type, price, strike, years, iv), gap = 0.01 + value * 0.015;
    return {
      id: makeId(root, expiry, type, strike), type, strike, expiry, bid: Math.max(0, Math.floor((value - gap) * 100) / 100), ask: Math.ceil((value + gap) * 100) / 100,
      last: round2(value), prevClose: round2(fairValue(type, before, strike, years + 1 / 365, iv).value), iv, chance,
    };
  };
  const step = stepFor(price), contracts = [];
  for (const expiry of expiriesFrom(now)) for (let k = Math.ceil((price * 0.6) / step); k * step <= price * 1.5; k++) for (const type of ['call', 'put']) contracts.push(contract(type, k * step, expiry));
  const listed = new Map(contracts.map((c) => [c.id, c]));
  return { contracts, byId: { has: (id) => listed.has(id), get(id) {
    if (listed.has(id)) return listed.get(id);
    const p = parseId(id);
    return p.root === root ? contract(p.type, p.strike, p.expiry) : undefined;
  } } };
}
