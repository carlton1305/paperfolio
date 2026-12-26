// Trading rules. Runs on the server, and in the browser for the preview.
// Cash and cost are whole cents; shares are kept to six decimals.

export class UserError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

export const MAX_GRANT = 100_000;
export const MAX_DEPOSITED = 10_000_000;
export const dollars = (c) => (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
export const toCents = (n) => Math.round(n * 100);
const roundShares = (n) => Math.round(n * 1e6) / 1e6;
const floorShares = (n) => Math.floor(n * 1e6 + 1e-6) / 1e6;

function grantAmount(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 1 || amount > MAX_GRANT) {
    throw new UserError(`Choose an amount from $1 to $${MAX_GRANT.toLocaleString('en-US')}.`);
  }
  return toCents(amount);
}

export function newAccount(amount, watch = [], now = Date.now()) {
  const cents = grantAmount(amount);
  return {
    cash: cents, deposited: cents, holdings: {}, options: {}, watch: [...watch],
    trades: [], snapshots: [{ t: now, value: cents, deposited: cents }],
  };
}

const MAX_PAST = 5;
/** Start again with a fresh amount. The old portfolio is kept in acct.past, so the reset can be undone. */
export function restart(acct, amount, now = Date.now()) {
  const fresh = newAccount(amount, acct.watch, now);
  const { cash, deposited, holdings, options = {}, trades, snapshots } = acct;
  acct.past = [...(acct.past ?? []), { at: now, cash, deposited, holdings, options, trades, snapshots }].slice(-MAX_PAST);
  Object.assign(acct, fresh);
}

/** Bring back the portfolio from before the last reset. `at` names that reset, so a second click can't undo two. */
export function undoRestart(acct, at) {
  const last = acct.past?.at(-1);
  if (!last || last.at !== at) throw new UserError('That reset was already undone. Reload the page to see your portfolio.', 409);
  const { at: _, ...old } = last;
  Object.assign(acct, { options: {}, ...old }); // resets from before puts and calls existed have no options
  acct.past = acct.past.slice(0, -1);
}

export function addFunds(acct, amount) {
  const cents = grantAmount(amount);
  if (acct.deposited + cents > toCents(MAX_DEPOSITED)) {
    throw new UserError('That is the most fake money one account can hold. Reset the account to start again.');
  }
  acct.cash += cents;
  acct.deposited += cents;
}

/** order: { side: 'buy'|'sell', shares } or { side, dollars } or { side: 'sell', all: true } */
export function trade(acct, quote, order, now = Date.now()) {
  const { side } = order;
  if (side !== 'buy' && side !== 'sell') throw new UserError('Choose buy or sell.');
  if (!(quote.price > 0)) throw new UserError(`There is no price for ${quote.symbol} right now.`, 503);
  if (quote.currency !== 'USD') throw new UserError(`${quote.symbol} is priced in ${quote.currency}. Only US dollar stocks can be traded here.`);
  if (!['EQUITY', 'ETF'].includes(quote.type)) throw new UserError(`${quote.symbol} is not a stock or ETF, so it can't be traded here.`);

  const held = acct.holdings[quote.symbol];
  let shares, cents;
  if (order.all && side === 'sell') {
    shares = held?.shares ?? 0;
    cents = toCents(shares * quote.price);
  } else if (order.dollars != null) {
    cents = toCents(Number(order.dollars));
    shares = floorShares(cents / 100 / quote.price);
  } else {
    shares = roundShares(Number(order.shares));
    cents = toCents(shares * quote.price);
  }
  if (!Number.isFinite(shares) || !Number.isFinite(cents) || shares <= 0 || cents < 1) {
    if (side === 'sell' && !held) throw new UserError(`You don't own any ${quote.symbol}.`);
    throw new UserError('Enter an amount worth at least one cent.');
  }

  let gain = null;
  if (side === 'buy') {
    if (cents > acct.cash) throw new UserError(`That costs ${dollars(cents)} and you have ${dollars(acct.cash)} in cash.`);
    acct.cash -= cents;
    const h = (acct.holdings[quote.symbol] ??= { shares: 0, cost: 0, splitCheck: now });
    h.name = quote.name;
    h.shares = roundShares(h.shares + shares);
    h.cost += cents;
  } else {
    if (!held || shares > held.shares) throw new UserError(`You own ${held?.shares ?? 0} shares of ${quote.symbol}, so you can't sell ${shares}.`);
    const closing = shares === held.shares;
    const cost = closing ? held.cost : Math.round(held.cost * (shares / held.shares));
    gain = cents - cost;
    acct.cash += cents;
    held.cost -= cost;
    held.shares = roundShares(held.shares - shares);
    if (closing) delete acct.holdings[quote.symbol];
  }
  const record = { t: now, side, symbol: quote.symbol, shares, price: quote.price, amount: cents, gain };
  acct.trades.push(record);
  return record;
}

/** Apply splits that happened since this holding was last checked. */
export function applySplits(acct, symbol, splits, now = Date.now()) {
  const h = acct.holdings[symbol];
  if (!h) return;
  for (const s of splits) {
    if (s.t > h.splitCheck && s.t <= now && s.ratio > 0) h.shares = roundShares(h.shares * s.ratio);
  }
  h.splitCheck = now;
}

/** quotes: { SYM: quote | undefined }. A holding without a quote is valued at cost and flagged. `options` comes from summarizeOptions. */
export function summarize(acct, quotes, options = []) {
  const holdings = Object.entries(acct.holdings).map(([symbol, h]) => {
    const q = quotes[symbol];
    const value = q ? toCents(h.shares * q.price) : h.cost;
    return {
      symbol, name: h.name, shares: h.shares, cost: h.cost, value, priced: Boolean(q),
      price: q?.price ?? null, gain: value - h.cost,
      dayChange: q?.prevClose ? toCents(h.shares * (q.price - q.prevClose)) : 0,
      dayPct: q?.prevClose ? q.price / q.prevClose - 1 : null,
    };
  }).sort((a, b) => b.value - a.value);
  const all = [...holdings, ...options], invested = all.reduce((s, h) => s + h.value, 0);
  const value = acct.cash + invested;
  return {
    cash: acct.cash, deposited: acct.deposited, invested, value,
    gain: value - acct.deposited, gainPct: value / acct.deposited - 1,
    dayChange: all.reduce((s, h) => s + h.dayChange, 0),
    complete: all.every((h) => h.priced), holdings, options,
  };
}

const HOUR = 3_600_000;
export function snapshot(acct, summary, now = Date.now(), force = false) {
  if (!summary.complete) return false;
  const last = acct.snapshots.at(-1);
  if (!force && last && now - last.t < HOUR) return false;
  acct.snapshots.push({ t: now, value: summary.value, deposited: summary.deposited });
  // Past 2,000 points, thin the older half.
  if (acct.snapshots.length > 2000) acct.snapshots = acct.snapshots.filter((_, i) => i > 1000 || i % 2 === 0);
  return true;
}
