// Price maths. Every series function returns an array as long as its input, with null where there is not enough data.
export function sma(v, n) {
  let sum = 0;
  return v.map((x, i) => { sum += x; if (i >= n) sum -= v[i - n]; return i >= n - 1 ? sum / n : null; });
}

export function ema(v, n) {
  const k = 2 / (n + 1), out = Array(v.length).fill(null);
  if (v.length < n) return out;
  let prev = v.slice(0, n).reduce((a, b) => a + b, 0) / n;
  out[n - 1] = prev;
  for (let i = n; i < v.length; i++) out[i] = prev = v[i] * k + prev * (1 - k);
  return out;
}

export function bollinger(v, n = 20, width = 2) {
  const mid = sma(v, n), hi = [], lo = [];
  v.forEach((_, i) => {
    if (mid[i] === null) { hi.push(null); lo.push(null); return; }
    const sd = Math.sqrt(v.slice(i - n + 1, i + 1).reduce((s, x) => s + (x - mid[i]) ** 2, 0) / n);
    hi.push(mid[i] + width * sd); lo.push(mid[i] - width * sd);
  });
  return { hi, lo };
}

/** Wilder's RSI. */
export function rsi(v, n = 14) {
  const out = Array(v.length).fill(null);
  if (v.length <= n) return out;
  let up = 0, down = 0;
  for (let i = 1; i <= n; i++) { const d = v[i] - v[i - 1]; if (d > 0) up += d; else down -= d; }
  up /= n; down /= n;
  const value = () => (up + down === 0 ? 50 : (100 * up) / (up + down));
  out[n] = value();
  for (let i = n + 1; i < v.length; i++) {
    const d = v[i] - v[i - 1];
    up = (up * (n - 1) + Math.max(d, 0)) / n;
    down = (down * (n - 1) + Math.max(-d, 0)) / n;
    out[i] = value();
  }
  return out;
}

export function macd(v, fast = 12, slow = 26, sig = 9) {
  const a = ema(v, fast), b = ema(v, slow);
  const line = v.map((_, i) => (b[i] === null ? null : a[i] - b[i]));
  const start = line.findIndex((x) => x !== null);
  const signal = Array(v.length).fill(null);
  if (start >= 0) ema(line.slice(start), sig).forEach((x, i) => { signal[start + i] = x; });
  return { line, signal, hist: line.map((x, i) => (signal[i] === null ? null : x - signal[i])) };
}

export const returns = (v) => v.slice(1).map((x, i) => x / v[i] - 1);
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
function cov(a, b) { const x = mean(a), y = mean(b); return a.reduce((s, v, i) => s + (v - x) * (b[i] - y), 0) / (a.length - 1); }

/** Yearly volatility. `perYear` is how many closes a year has: 252 for daily, 52 for weekly. */
export function volatility(closes, perYear = 252) {
  const r = returns(closes);
  return r.length < 20 ? null : Math.sqrt(cov(r, r) * perYear);
}

export function maxDrawdown(v) {
  let peak = -Infinity, worst = 0;
  for (const x of v) { peak = Math.max(peak, x); worst = Math.min(worst, x / peak - 1); }
  return worst;
}

export const dayKey = (t) => new Date(t).toISOString().slice(0, 10);

/** Weeks start on Monday. Weekly prices for two stocks can be stamped on different days of the same week. */
export const weekKey = (t) => String(Math.floor((t / 86_400_000 + 3) / 7)).padStart(6, '0');

/** Keep only the days (or, with weekKey, the weeks) that every series has. */
export function alignDays(lists, key = dayKey) {
  const maps = lists.map((pts) => new Map(pts.map((p) => [key(p.t), p])));
  const days = [...maps[0].keys()].filter((d) => maps.every((m) => m.has(d))).sort();
  return { times: days.map((d) => maps[0].get(d).t), closes: maps.map((m) => days.map((d) => m.get(d).c)) };
}

export function beta(closes, market) {
  const a = returns(closes), b = returns(market);
  const v = b.length > 20 ? cov(b, b) : 0;
  return v ? cov(a, b) / v : null;
}

export function correlation(x, y) {
  const a = returns(x), b = returns(y);
  if (a.length < 20) return null;
  const d = Math.sqrt(cov(a, a) * cov(b, b));
  return d ? cov(a, b) / d : null;
}
