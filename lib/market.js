// Live prices from Yahoo Finance's public chart endpoint (unofficial, no key needed). Puts and calls are estimated from them.
import { UserError } from '../public/shared/engine.js';
import { estimateOptions } from '../public/shared/pricing.js';
import { fetchText, cached } from './http.js';
import { fetchNews, fetchFinviz } from './news.js';
import { fetchFinancials } from './financials.js';
import { valuationFor } from '../public/shared/dcf.js';

const YAHOO = 'https://query1.finance.yahoo.com';
const CHART = { '1D': ['1d', '5m', 20], '5D': ['5d', '30m', 300], '2Y': ['2y', '1d', 900], '5Y': ['5y', '1wk', 3600], '10Y': ['10y', '1wk', 3600], '20Y': [20, '1wk', 3600] };

export function parseChart(json, symbol) {
  const r = json?.chart?.result?.[0];
  if (!r?.meta) throw new UserError(json?.chart?.error?.code === 'Not Found' ? `No stock called ${symbol} was found.` : `No prices are available for ${symbol}.`, 404);
  const q = r.indicators?.quote?.[0] ?? {};
  const points = (r.timestamp ?? []).map((t, i) => ({ t: t * 1000, o: q.open?.[i], h: q.high?.[i], l: q.low?.[i], c: q.close?.[i], v: q.volume?.[i] ?? 0 }))
    .filter((p) => [p.o, p.h, p.l, p.c].every(Number.isFinite));
  const splits = Object.values(r.events?.splits ?? {}).map((s) => ({ t: s.date * 1000, ratio: s.numerator / s.denominator }));
  return { meta: r.meta, points, splits };
}

/** After the close, Yahoo's daily list can lack the newest day for hours. Its price is in `meta`, so add it from there. */
export function withLatestDay({ meta: m, points, splits }) {
  const last = points.at(-1), t = m.regularMarketTime * 1000, c = m.regularMarketPrice, shift = (m.gmtoffset ?? 0) * 1000;
  const day = (x) => Math.floor((x + shift) / 86_400_000); // the exchange's own calendar day
  if (!last || !(c > 0) || !(day(t) > day(last.t))) return { points, splits };
  return { points: [...points, { t, o: c, h: Math.max(c, m.regularMarketDayHigh ?? c), l: Math.min(c, m.regularMarketDayLow ?? c), c, v: m.regularMarketVolume ?? 0 }], splits };
}

const chart = (symbol, range) => {
  const [span, interval, seconds] = CHART[range];
  return cached(`chart:${symbol}:${range}`, seconds, async () => {
    // Yahoo has no 20-year range, so a number of years is sent as dates.
    const now = Math.floor(Date.now() / 1000), period = typeof span === 'number' ? `period1=${now - Math.round(span * 365.25 * 86_400)}&period2=${now}` : `range=${span}`;
    const url = `${YAHOO}/v8/finance/chart/${encodeURIComponent(symbol)}?${period}&interval=${interval}&events=split`;
    const { status, text } = await fetchText(url, { allow: [404, 422] });
    let json;
    try { json = JSON.parse(text); } catch { throw new UserError('The price service sent an answer that could not be read.', 502); }
    if (status !== 200 && !json.chart) throw new UserError(`No stock called ${symbol} was found.`, 404);
    return parseChart(json, symbol);
  });
};

export const liveMarket = {
  demo: false, benchmark: 'SPY',
  popular: ['AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'TSLA', 'META', 'JPM', 'DIS', 'SPY'],
  async quote(symbol) {
    const { meta: m } = await chart(symbol, '1D');
    const regular = m.currentTradingPeriod?.regular, now = Date.now() / 1000;
    return {
      symbol: m.symbol, name: m.longName ?? m.shortName ?? m.symbol, type: m.instrumentType, currency: m.currency,
      exchange: m.fullExchangeName ?? m.exchangeName, price: m.regularMarketPrice, prevClose: m.previousClose ?? m.chartPreviousClose ?? null,
      time: (m.regularMarketTime ?? now) * 1000, open: Boolean(regular && now >= regular.start && now < regular.end),
      dayHigh: m.regularMarketDayHigh ?? null, dayLow: m.regularMarketDayLow ?? null, volume: m.regularMarketVolume ?? null,
      yearHigh: m.fiftyTwoWeekHigh ?? null, yearLow: m.fiftyTwoWeekLow ?? null,
    };
  },
  async history(symbol, range) {
    const found = await chart(symbol, range);
    return range === '2Y' ? withLatestDay(found) : { points: found.points, splits: found.splits };
  },
  async options(symbol) {
    const [quote, { points }] = await Promise.all([this.quote(symbol), this.history(symbol, '2Y')]);
    return estimateOptions(quote, points.map((p) => p.c));
  },
  async search(q) {
    if (!q) return [];
    return cached(`search:${q.toLowerCase()}`, 3600, async () => {
      const { text } = await fetchText(`${YAHOO}/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&newsCount=0`);
      return (JSON.parse(text).quotes ?? []).filter((x) => ['EQUITY', 'ETF', 'INDEX'].includes(x.quoteType) && x.symbol)
        .map((x) => ({ symbol: x.symbol, name: x.longname ?? x.shortname ?? x.symbol, exchange: x.exchDisp ?? '', type: x.quoteType }));
    });
  },
  async news(symbol) {
    const { name } = await this.quote(symbol);
    return cached(`news:${symbol}`, 600, () => fetchNews(symbol, name));
  },
  async valuation(symbol) {
    const [quote, { points, splits }] = await Promise.all([this.quote(symbol), this.history(symbol, '2Y')]);
    if (quote.type !== 'EQUITY') return valuationFor(quote); // explains why not
    const [accounts, bench, bond] = await Promise.all([fetchFinancials(symbol, quote.price, splits), this.history(this.benchmark, '2Y'), this.quote('^TNX')]);
    return valuationFor(quote, accounts, points, bench.points, bond.price / 100);
  },
  async stats(symbol) {
    const page = await fetchFinviz(symbol);
    return { source: 'Finviz', rows: page.stats };
  },
};
