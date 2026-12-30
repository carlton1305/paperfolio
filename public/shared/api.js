// Every API route except sign-in. `market` supplies prices and news.
import { UserError, restart, undoRestart, addFunds, trade, applySplits, summarize, snapshot } from './engine.js';
import { chainFor, optionsToCheck, parseId, rootOf, summarizeOptions, tradeOption, updateOptions } from './options.js';

export const SYMBOL = /^[A-Z0-9^][A-Z0-9.\-^=]{0,14}$/;
export const RANGES = ['1D', '5D', '2Y', '5Y', '10Y', '20Y'];

export function symbolOf(value) {
  const s = String(value ?? '').trim().toUpperCase();
  if (!SYMBOL.test(s)) throw new UserError('That is not a valid ticker symbol.');
  return s;
}

export function createApi(market) {
  async function quotesFor(symbols) {
    const found = await Promise.allSettled(symbols.map((s) => market.quote(s)));
    return Object.fromEntries(symbols.map((s, i) => [s, found[i].status === 'fulfilled' ? found[i].value : undefined]));
  }

  async function checkSplits(acct, symbols, now) {
    let checked = false;
    await Promise.all(symbols.map(async (s) => {
      const h = acct.holdings[s];
      if (!h || now - h.splitCheck < 6 * 3_600_000) return;
      const { splits } = await market.history(s, '2Y');
      applySplits(acct, s, splits, now);
      checked = true;
    }));
    return checked;
  }

  /** Apply splits to puts and calls, and pay out expired ones. A stock whose prices can't be loaded is tried again next time. */
  async function checkOptions(acct, now) {
    const symbols = optionsToCheck(acct, now), before = JSON.stringify(acct.options);
    await Promise.allSettled(symbols.map(async (s) => updateOptions(acct, s, await market.history(s, '2Y'), now)));
    return JSON.stringify(acct.options) !== before;
  }

  async function chainsFor(symbols) {
    const found = await Promise.allSettled(symbols.map((s) => market.options(s)));
    return Object.fromEntries(symbols.map((s, i) => [s, found[i].status === 'fulfilled' ? found[i].value.byId : undefined]));
  }

  async function portfolio(acct, force = false) {
    const now = Date.now();
    const optionsChanged = await checkOptions(acct, now);
    const held = Object.keys(acct.holdings);
    // A failed split check is retried next time; it must not hide the portfolio.
    const checked = await checkSplits(acct, held, now).catch(() => true);
    const underlying = [...new Set(Object.values(acct.options ?? {}).map((o) => o.symbol))];
    const [quotes, chains] = await Promise.all([quotesFor([...new Set([...held, ...underlying, ...acct.watch])]), chainsFor(underlying)]);
    const summary = summarize(acct, quotes, summarizeOptions(acct, quotes, chains));
    const past = acct.past?.at(-1);
    const changed = snapshot(acct, summary, now, force) || checked || optionsChanged;
    return {
      changed,
      body: {
        ...summary,
        watch: acct.watch.map((symbol) => ({ symbol, quote: quotes[symbol] ?? null })),
        undo: past ? { at: past.at, value: past.snapshots.at(-1).value } : null,
        trades: acct.trades.slice(-200).reverse(),
        snapshots: [...acct.snapshots, { t: now, value: summary.value, deposited: summary.deposited }],
      },
    };
  }

  /** Returns { body, changed }. `changed` means the account needs saving. */
  return async function handle(method, path, query, body, acct) {
    const [, , route, arg] = path.split('/');
    const key = `${method} ${route}`;
    switch (key) {
      case 'GET meta': return { body: { demo: market.demo, benchmark: market.benchmark, popular: market.popular } };
      case 'GET search': return { body: await market.search(String(query.q ?? '').trim().slice(0, 40)) };
      case 'GET quote': return { body: await market.quote(symbolOf(decodeURIComponent(arg ?? ''))) };
      case 'GET history': {
        if (!RANGES.includes(query.range)) throw new UserError('Unknown range.');
        return { body: await market.history(symbolOf(decodeURIComponent(arg ?? '')), query.range) };
      }
      case 'GET news': return { body: await market.news(symbolOf(decodeURIComponent(arg ?? ''))) };
      case 'GET stats': return { body: await market.stats(symbolOf(decodeURIComponent(arg ?? ''))) };
      case 'GET valuation': return { body: await market.valuation(symbolOf(decodeURIComponent(arg ?? ''))) };
      case 'GET options': {
        const symbol = symbolOf(decodeURIComponent(arg ?? ''));
        return { body: chainFor(await market.options(symbol), symbol, query.expiry) };
      }
      case 'GET portfolio': return portfolio(acct);
      case 'POST trade': {
        const symbol = symbolOf(body.symbol);
        await checkSplits(acct, [symbol], Date.now());
        const quote = await market.quote(symbol);
        const record = trade(acct, quote, body);
        const { body: p } = await portfolio(acct, true);
        return { body: { trade: record, portfolio: p }, changed: true };
      }
      case 'POST trade-option': {
        const symbol = symbolOf(body.symbol), { root } = parseId(body.id);
        if (root !== rootOf(symbol)) throw new UserError(`That is not a contract on ${symbol}.`);
        await checkOptions(acct, Date.now());
        const [quote, chain] = await Promise.all([market.quote(symbol), market.options(symbol)]), contract = chain.byId.get(body.id);
        if (!contract || (body.side === 'buy' && !chain.byId.has(body.id))) throw new UserError('That contract is not listed right now.', 404);
        const record = tradeOption(acct, quote, contract, body);
        return { body: { trade: record, portfolio: (await portfolio(acct, true)).body }, changed: true };
      }
      case 'POST funds': {
        addFunds(acct, body.amount);
        return { body: (await portfolio(acct, true)).body, changed: true };
      }
      case 'POST restart': {
        restart(acct, body.amount);
        return { body: (await portfolio(acct)).body, changed: true };
      }
      case 'POST undo-reset': {
        undoRestart(acct, body.at);
        return { body: (await portfolio(acct)).body, changed: true };
      }
      case 'POST watch': {
        const symbol = symbolOf(body.symbol);
        acct.watch = acct.watch.filter((s) => s !== symbol);
        if (body.on) {
          if (acct.watch.length >= 30) throw new UserError('A watchlist holds up to 30 stocks.');
          await market.quote(symbol); // must exist
          if (!acct.watch.includes(symbol)) acct.watch.push(symbol);
        }
        return { body: { watch: acct.watch }, changed: true };
      }
      default: throw new UserError('Not found.', 404);
    }
  };
}
