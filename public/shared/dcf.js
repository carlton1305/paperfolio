// Discounted cash flow: what a company's future cash is worth today, per share.
import { UserError } from './engine.js';
import { alignDays, beta } from './indicators.js';

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const tenth = (x) => Math.round(x * 1000) / 1000; // to 0.1%, as shown in the form
export const YEARS_AHEAD = 10;
const STEADY = 5; // years at the chosen growth, before it slides to the long-run rate
const MARKET_PREMIUM = 0.045; // extra yearly return expected from stocks over government bonds
export const LONG_RUN = 0.025;

/** Rates are fractions, such as 0.08. `perShare` is null when the inputs can't give an answer. */
export function dcf({ start, growth, discount, longRun, cash, debt, shares }) {
  if (![start, growth, discount, longRun, cash, debt, shares].every(Number.isFinite) || start <= 0 || shares <= 0 || growth <= -1 || longRun <= -1 || discount - longRun < 0.01) return { perShare: null };
  let flow = start, tenYears = 0;
  const years = [];
  for (let y = 1; y <= YEARS_AHEAD; y++) {
    const g = y <= STEADY ? growth : growth + ((longRun - growth) * (y - STEADY)) / (YEARS_AHEAD - STEADY);
    flow *= 1 + g;
    const today = flow / (1 + discount) ** y;
    tenYears += today;
    years.push({ flow, today });
  }
  const later = (flow * (1 + longRun)) / (discount - longRun) / (1 + discount) ** YEARS_AHEAD;
  const equity = tenYears + later + cash - debt;
  return { years, tenYears, later, equity, perShare: equity / shares };
}

/** The growth that would make the estimate equal the price, or null if it is outside -50% to 100%. */
export function growthFor(price, inputs) {
  const at = (growth) => dcf({ ...inputs, growth }).perShare;
  let lo = -0.5, hi = 1;
  if (at(lo) == null || at(lo) > price || at(hi) < price) return null;
  for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (at(mid) < price) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

/** Growth guesses to draw the estimate over. Evenly spaced, with the visitor's own guess at index `at`, and wide enough to reach `need` if it is near. */
export function growthRange(growth, need) {
  const lo = Math.max(-0.5, Math.min(growth, need ?? growth) - 0.05), hi = Math.min(growth + 0.3, Math.max(growth, need ?? growth) + 0.05);
  const step = Math.max(1, Math.ceil((hi - lo) / 40 / 0.0025)) * 0.0025, at = Math.max(0, Math.ceil((growth - lo) / step));
  return { at, values: Array.from({ length: at + Math.ceil((hi - growth) / step) + 1 }, (_, i) => growth + (i - at) * step) };
}

/** Banks, insurers and landlords: borrowing or buying property is their business, so free cash flow says little. */
function unsuitable({ sector, industry, cash }) {
  if (sector === 'Real Estate') return 'Property companies spend their cash on new buildings, so this method does not suit them.';
  if (sector === 'Financial Services' && (cash == null || /bank|insurance|capital markets|asset management|mortgage|conglomerate/i.test(industry ?? ''))) return 'For banks, insurers and other finance companies, borrowing and lending is the business itself, so this method does not suit them.';
  return null;
}

/**
 * Turns a company's accounts into starting assumptions.
 * f: { currency, sector, industry, flows:[{date,value}], revenue:[{date,value}], latest:{date,value}, interest, tax, cash, debt, shares, sharesChecked }
 */
export function valuationFor(quote, f, stock, bench, bondYield) {
  if (quote.type !== 'EQUITY') throw new UserError('This only works for single companies, not funds or indexes.');
  const no = unsuitable(f);
  if (no) throw new UserError(no);
  if (!f.latest || !(f.shares > 0)) throw new UserError('The company accounts needed for this were not found.', 404);
  if (f.currency !== quote.currency) throw new UserError(`This company reports in ${f.currency} but its shares are priced in ${quote.currency}, so this estimate is not available.`);
  const cash = f.cash ?? 0, debt = f.debt ?? 0, tax = clamp(f.tax ?? 0.21, 0, 0.35), interest = Math.max(0, f.interest ?? 0);

  // Growth: how fast sales grew, over the years on record.
  const a = f.revenue[0], z = f.revenue.at(-1), span = a && z ? (Date.parse(z.date) - Date.parse(a.date)) / (365.25 * 86_400_000) : 0;
  const past = span > 0.9 && a.value > 0 && z.value > 0 ? (z.value / a.value) ** (1 / span) - 1 : null;

  // Discount rate: the return owners and lenders would want, weighted by how much each has put in.
  const { closes } = alignDays([stock, bench]), raw = beta(closes[0], closes[1]);
  const risk = clamp(raw == null ? 1 : raw * (2 / 3) + 1 / 3, 0.5, 2); // pulled towards 1, as past betas drift there
  const owners = bondYield + risk * MARKET_PREMIUM, lenders = clamp(debt > 0 && interest ? interest / debt : bondYield + 0.015, bondYield, bondYield + 0.05) * (1 - tax);
  const worth = quote.price * f.shares, weight = worth / (worth + debt);
  const discount = clamp(owners * weight + lenders * (1 - weight), 0.06, 0.15);

  return {
    // Interest is added back, because debt is taken off separately at the end.
    start: f.latest.value + interest * (1 - tax), startDate: f.latest.date, latest: f.latest.value,
    growth: tenth(clamp(past ?? 0.05, -0.05, 0.2)), pastGrowth: past, pastYears: Math.round(span),
    discount: tenth(discount), longRun: LONG_RUN, bondYield, risk,
    cash, debt, shares: f.shares, sharesChecked: f.sharesChecked, flows: f.flows,
  };
}
