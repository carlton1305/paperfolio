// Puts and calls. Runs on the server, and in the browser for the preview.
// A contract's id is its standard exchange symbol, such as AAPL270115C00250000.
// Holdings are kept in acct.options. Accounts made before options existed don't have it.
import { UserError, dollars, toCents } from './engine.js';

export const SIZE = 100; // shares behind one contract
export const MAX_CONTRACTS = 10_000;
const HOUR = 3_600_000, DAY = 24 * HOUR;
const roundCount = (n) => Math.round(n * 1e6) / 1e6;

// ---- dates, always in New York ----
const nyParts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
const nyHour = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', hour: '2-digit' });
export const nyDate = (t) => nyParts.format(t);
/** The moment a contract stops trading: 4 PM in New York on its last day. */
export function closeOf(expiry) {
  const [y, m, d] = expiry.split('-').map(Number), summer = Date.UTC(y, m - 1, d, 20);
  return Number(nyHour.format(summer)) === 16 ? summer : summer + HOUR;
}
/** Settling waits until the day's closing price is sure to be in. */
const settlesAt = (expiry) => closeOf(expiry) + HOUR;

// ---- contracts ----
export const rootOf = (symbol) => symbol.replace(/[^A-Z0-9]/g, '');
export const makeId = (root, expiry, type, strike) => `${root}${expiry.slice(2).replaceAll('-', '')}${type === 'call' ? 'C' : 'P'}${String(Math.round(strike * 1000)).padStart(8, '0')}`;
export function parseId(id) {
  const m = /^([A-Z0-9]{1,8})(\d\d)(\d\d)(\d\d)([CP])(\d{8})$/.exec(String(id ?? ''));
  if (!m) throw new UserError('That is not a valid contract.');
  return { root: m[1], expiry: `20${m[2]}-${m[3]}-${m[4]}`, type: m[5] === 'C' ? 'call' : 'put', strike: Number(m[6]) / 1000 };
}
/** What using the contract right now would earn, per share. */
export const intrinsic = ({ type, strike }, price) => Math.max(0, type === 'call' ? price - strike : strike - price);
/** Middle of the buying and selling prices, or the last trade when nobody is selling. No bid counts as zero: the last trade may be weeks old. */
export const markOf = (c) => (c.ask > 0 ? (c.bid + c.ask) / 2 : c.last > 0 ? c.last : null);

// ---- trading ----
/** Buys fill at the asking price and sells at the bid, as for a real market order. order: { side, contracts } or { side: 'sell', all: true } */
export function tradeOption(acct, quote, contract, order, now = Date.now()) {
  const { side } = order, { id, type, strike, expiry } = contract, { symbol } = quote;
  if (side !== 'buy' && side !== 'sell') throw new UserError('Choose buy or sell.');
  if (quote.currency !== 'USD' || !['EQUITY', 'ETF'].includes(quote.type)) throw new UserError(`Puts and calls on ${symbol} can't be traded here.`);
  if (now >= closeOf(expiry)) throw new UserError('This contract has expired.');
  const held = acct.options?.[id];
  const count = order.all && side === 'sell' ? held?.contracts ?? 0 : Number(order.contracts);
  if (side === 'sell' && !held) throw new UserError("You don't own this contract. Only contracts you own can be sold.");
  if (!(count > 0) || count > MAX_CONTRACTS || (!order.all && !Number.isInteger(count))) throw new UserError(`Enter a whole number of contracts, up to ${MAX_CONTRACTS.toLocaleString('en-US')}.`);
  const price = side === 'buy' ? contract.ask : contract.bid;
  if (!(price > 0)) throw new UserError(side === 'buy' ? 'Nobody is selling this contract right now. Try another one, or try again when the market is open.' : 'Nobody is buying this contract right now. You can keep it until it expires, or try again when the market is open.', 409);

  const amount = toCents(price * SIZE * count);
  let gain = null;
  if (side === 'buy') {
    if (amount > acct.cash) throw new UserError(`That costs ${dollars(amount)} and you have ${dollars(acct.cash)} in cash.`);
    if ((held?.contracts ?? 0) + count > MAX_CONTRACTS) throw new UserError(`You can own up to ${MAX_CONTRACTS.toLocaleString('en-US')} of one contract.`);
    acct.cash -= amount;
    acct.options ??= {};
    const o = (acct.options[id] ??= { symbol, type, strike, expiry, size: SIZE, contracts: 0, cost: 0, splitCheck: now });
    o.name = quote.name; o.contracts += count; o.cost += amount;
  } else {
    if (count > held.contracts) throw new UserError(`You own ${held.contracts} of these, so you can't sell ${count}.`);
    gain = amount - take(acct, id, count);
    acct.cash += amount;
  }
  return record(acct, { t: now, side, symbol, option: { id, type, strike, expiry }, contracts: count, price, amount, gain });
}

/** Remove contracts from a holding and return what they had cost. */
function take(acct, id, count) {
  const o = acct.options[id], all = count === o.contracts, cost = all ? o.cost : Math.round(o.cost * (count / o.contracts));
  o.cost -= cost; o.contracts = roundCount(o.contracts - count);
  if (all) delete acct.options[id];
  return cost;
}
const record = (acct, trade) => { acct.trades.push(trade); return trade; };

// ---- splits and expiry ----
export const optionsToCheck = (acct, now = Date.now()) => [...new Set(Object.values(acct.options ?? {})
  .filter((o) => now >= settlesAt(o.expiry) || now - o.splitCheck >= 6 * HOUR).map((o) => o.symbol))];

/** Apply a stock's splits to its contracts, then pay out the ones that have expired. */
export function updateOptions(acct, symbol, { points, splits }, now = Date.now()) {
  for (const [id, o] of Object.entries(acct.options ?? {})) if (o.symbol === symbol) {
    splitOption(acct, id, o, splits, now);
  }
  for (const [id, o] of Object.entries(acct.options ?? {})) if (o.symbol === symbol && now >= settlesAt(o.expiry)) {
    const close = closingPrice(o.expiry, points, splits, now);
    if (close == null) continue; // try again on the next visit
    const { type, strike, expiry, contracts, size } = o, price = intrinsic(o, close), amount = toCents(price * size * contracts);
    const gain = amount - take(acct, id, contracts);
    acct.cash += amount;
    record(acct, { t: closeOf(expiry), side: 'expire', symbol, option: { id, type, strike, expiry }, contracts, price, amount, gain, close });
  }
}

/** A 4-for-1 split turns one contract at $200 into four at $50. Uneven splits change the shares behind each contract instead. */
function splitOption(acct, id, o, splits, now) {
  const until = Math.min(now, closeOf(o.expiry));
  for (const s of splits) if (s.t > o.splitCheck && s.t <= until && s.ratio > 0 && s.ratio !== 1) {
    o.strike = roundCount(o.strike / s.ratio);
    if (s.ratio > 1 && Number.isInteger(s.ratio)) o.contracts = roundCount(o.contracts * s.ratio); else o.size = roundCount(o.size * s.ratio);
  }
  o.splitCheck = now;
  // Contracts of an unusual size no longer match a listed one, so they are only valued by the stock's price.
  const next = makeId(o.size === SIZE ? parseId(id).root : `${rootOf(o.symbol).slice(0, 7)}1`, o.expiry, o.type, o.strike);
  if (next === id) return;
  delete acct.options[id];
  const same = acct.options[next];
  if (same) { same.contracts = roundCount(same.contracts + o.contracts); same.cost += o.cost; } else acct.options[next] = o;
}

/** The stock's close on the last day. Past prices are restated after a split, so later splits are taken back out. */
function closingPrice(expiry, points, splits, now) {
  const upTo = points.filter((p) => nyDate(p.t) <= expiry), last = upTo.at(-1);
  if (!last) return null;
  // The day itself can be missing for a while. After four days it was a holiday, so the day before counts.
  if (nyDate(last.t) !== expiry && now < closeOf(expiry) + 4 * DAY) return null;
  return splits.filter((s) => s.t > closeOf(expiry) && s.t <= now && s.ratio > 0).reduce((c, s) => c * s.ratio, last.c);
}

// ---- what they are worth ----
/** quotes: { SYM: stock quote }, chains: { SYM: Map of id to contract }. Without either, a contract counts at what was paid. */
export function summarizeOptions(acct, quotes, chains) {
  return Object.entries(acct.options ?? {}).map(([id, o]) => {
    const listed = chains[o.symbol]?.get(id), stock = quotes[o.symbol]?.price;
    const price = (listed && markOf(listed)) ?? (chains[o.symbol] && stock > 0 ? intrinsic(o, stock) : null);
    const units = o.size * o.contracts, value = price == null ? o.cost : toCents(price * units), before = listed?.prevClose;
    return {
      id, symbol: o.symbol, name: o.name, type: o.type, strike: o.strike, expiry: o.expiry, contracts: o.contracts, size: o.size, cost: o.cost,
      price, value, priced: price != null, gain: value - o.cost,
      dayChange: price != null && before > 0 ? toCents(units * (price - before)) : 0, dayPct: price != null && before > 0 ? price / before - 1 : null,
    };
  }).sort((a, b) => a.expiry.localeCompare(b.expiry) || b.value - a.value);
}

// ---- choosing one ----
const near = (list, want, of = (x) => x) => list.reduce((best, x) => (Math.abs(of(x) - want) < Math.abs(of(best) - want) ? x : best), list[0]);
/** One expiry date of a chain, as rows of { strike, call, put }. Picks a date about a month away unless told which. */
export function chainFor(chain, symbol, wanted, now = Date.now()) {
  const live = chain.contracts.filter((c) => closeOf(c.expiry) > now);
  if (!live.length) throw new UserError(`${symbol} has no puts or calls to trade.`, 404);
  const expiries = [...new Set(live.map((c) => c.expiry))].sort();
  const expiry = expiries.includes(wanted) ? wanted : near(expiries, now + 30 * DAY, closeOf);
  const rows = new Map();
  for (const c of live) if (c.expiry === expiry) rows.set(c.strike, { strike: c.strike, call: null, put: null, ...rows.get(c.strike), [c.type]: c });
  return { symbol, expiries, expiry, rows: [...rows.values()].sort((a, b) => a.strike - b.strike) };
}
