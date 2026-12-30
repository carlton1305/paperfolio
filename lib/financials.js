// Company accounts from Yahoo Finance's public endpoint (unofficial, no key needed).
import { fetchText, cached } from './http.js';
import { fetchFinviz } from './news.js';

const YAHOO = 'https://query1.finance.yahoo.com';
const TYPES = ['annualFreeCashFlow', 'trailingFreeCashFlow', 'annualOperatingRevenue', 'annualInterestExpense', 'trailingInterestExpense', 'annualTaxRateForCalcs', 'quarterlyTotalDebt', 'annualTotalDebt',
  'quarterlyCashCashEquivalentsAndShortTermInvestments', 'annualCashCashEquivalentsAndShortTermInvestments', 'quarterlyOrdinarySharesNumber', 'annualOrdinarySharesNumber'];

export function parseFinancials(json) {
  const series = {};
  let currency = null;
  for (const r of json?.timeseries?.result ?? []) {
    const type = r.meta?.type?.[0];
    series[type] = (r[type] ?? []).filter((x) => x && Number.isFinite(x.reportedValue?.raw)).map((x) => ({ date: x.asOfDate, value: x.reportedValue.raw, currency: x.currencyCode })).sort((a, b) => a.date.localeCompare(b.date));
    if (type?.includes('FreeCashFlow') && series[type].length) currency = series[type].at(-1).currency;
  }
  // The twelve-month and quarterly figures are sometimes a year behind the annual ones, so the newest date wins.
  const newest = (...types) => types.map((t) => series[t]?.at(-1)).filter(Boolean).sort((a, b) => b.date.localeCompare(a.date))[0] ?? null;
  const latest = newest('trailingFreeCashFlow', 'annualFreeCashFlow'), interest = newest('trailingInterestExpense', 'annualInterestExpense');
  const recent = interest && latest && Date.parse(latest.date) - Date.parse(interest.date) < 400 * 86_400_000;
  const plain = (list) => (list ?? []).map(({ date, value }) => ({ date, value }));
  return {
    currency, latest: latest && { date: latest.date, value: latest.value }, flows: plain(series.annualFreeCashFlow), revenue: plain(series.annualOperatingRevenue),
    interest: recent ? interest.value : null, tax: series.annualTaxRateForCalcs?.at(-1)?.value ?? null,
    debt: newest('quarterlyTotalDebt', 'annualTotalDebt')?.value ?? null,
    cash: newest('quarterlyCashCashEquivalentsAndShortTermInvestments', 'annualCashCashEquivalentsAndShortTermInvestments')?.value ?? null,
    sharesOn: newest('quarterlyOrdinarySharesNumber', 'annualOrdinarySharesNumber'),
  };
}

export function parseMoney(text) {
  const m = /^\$?([\d.]+)([MBT])$/.exec(text ?? '');
  return m ? Number(m[1]) * { M: 1e6, B: 1e9, T: 1e12 }[m[2]] : null;
}

/**
 * Shares in the units the price is quoted in. Splits since the report are applied. One US-listed share of a foreign
 * company can stand for several ordinary ones, so the count is checked against the market value on Finviz.
 */
export function countShares(sharesOn, splits, price, marketValue) {
  if (!sharesOn) return { shares: null, sharesChecked: false };
  const shares = splits.filter((s) => s.t > Date.parse(sharesOn.date)).reduce((n, s) => n * s.ratio, sharesOn.value);
  if (!(marketValue > 0) || !(price > 0)) return { shares, sharesChecked: false };
  const implied = marketValue / price;
  return { shares: Math.abs(implied / shares - 1) > 0.2 ? implied : shares, sharesChecked: true };
}

export async function fetchFinancials(symbol, price, splits) {
  const [accounts, about, value] = await Promise.all([
    cached(`accounts:${symbol}`, 21_600, async () => {
      const now = Math.floor(Date.now() / 1000);
      const { text } = await fetchText(`${YAHOO}/ws/fundamentals-timeseries/v1/finance/timeseries/${encodeURIComponent(symbol)}?symbol=${encodeURIComponent(symbol)}&type=${TYPES.join()}&period1=${now - 6 * 31_557_600}&period2=${now}`);
      return parseFinancials(JSON.parse(text));
    }),
    // Without the sector a bank could slip through, so a failure here is not hidden.
    cached(`about:${symbol}`, 86_400, async () => {
      const { text } = await fetchText(`${YAHOO}/v1/finance/search?q=${encodeURIComponent(symbol)}&quotesCount=5&newsCount=0`);
      const hit = (JSON.parse(text).quotes ?? []).find((x) => x.symbol === symbol);
      return { sector: hit?.sector ?? null, industry: hit?.industry ?? null };
    }),
    fetchFinviz(symbol).then((page) => parseMoney(page.stats.find(([k]) => k === 'Market value')?.[1]), () => null),
  ]);
  const { sharesOn, ...rest } = accounts;
  return { ...rest, ...about, ...countShares(sharesOn, splits, price, value) };
}
