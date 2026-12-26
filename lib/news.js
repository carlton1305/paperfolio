// News for one stock, scraped from three places and merged.
import { tone } from '../public/shared/tone.js';
import { fetchText, cached } from './http.js';

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', mdash: '—', ndash: '–', hellip: '…' };
export const decode = (s) => s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => {
  if (name) return NAMED[name.toLowerCase()] ?? all;
  const n = hex ? parseInt(hex, 16) : Number(dec);
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
});
const strip = (html) => decode(html.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const webUrl = (s) => { try { const u = new URL(s); return /^https?:$/.test(u.protocol) ? u.href : null; } catch { return null; } };

const siteName = (url) => { const h = new URL(url).hostname.replace(/^www\./, ''); return h === 'finance.yahoo.com' ? 'Yahoo Finance' : h; };

export function parseRss(xml, via) {
  return [...xml.matchAll(/<item[\s>]([\s\S]*?)<\/item>/g)].map(([, item]) => {
    const tag = (name) => strip(item.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`))?.[1] ?? '');
    let title = tag('title');
    const source = tag('source'), link = webUrl(tag('link')), time = Date.parse(tag('pubDate')) || null;
    if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -source.length - 3);
    // Google's description only repeats the headline.
    const summary = via === 'Google News' ? '' : strip(tag('description')).slice(0, 280);
    return { title, url: link, source: source || (link ? siteName(link) : via), time, summary, via };
  }).filter((x) => x.title && x.url);
}

/** Minutes that New York is ahead of UTC (negative) at a given moment. */
function newYorkOffset(utc) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(utc).map((x) => [x.type, x.value]));
  return (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(utc / 60_000) * 60_000) / 60_000;
}

const bigMoney = (s) => {
  const m = s.match(/^([\d.]+)([MBT])$/);
  if (!m) return s;
  const n = Number(m[1]);
  return m[2] === 'B' && n >= 1000 ? `$${(n / 1000).toFixed(2)}T` : `$${n >= 100 ? n.toFixed(0) : m[1]}${m[2]}`;
};

export function parseFinviz(html, now = Date.now()) {
  const wanted = { Sector: 'Sector', Industry: 'Industry', 'Market Cap': 'Market value', 'P/E': 'P/E', 'Forward P/E': 'Forward P/E', 'EPS (ttm)': 'Earnings per share', 'Dividend TTM': 'Dividend', 'Profit Margin': 'Profit margin', ROE: 'Return on equity', 'Debt/Eq': 'Debt / equity', 'Short Float': 'Shares sold short', 'Target Price': 'Analyst target price', Earnings: 'Earnings date' };
  // Finviz spreads the figures over several tables with the same class.
  const tables = [...html.matchAll(/<table[^>]*snapshot-table2[^>]*>([\s\S]*?)<\/table>/g)].map((m) => m[1]).join('');
  const cells = [...tables.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => strip(m[1]));
  const found = new Map();
  for (const [prefix, label] of [['sec_', 'Sector'], ['ind_', 'Industry'], ['industry_', 'Industry']]) {
    const link = html.match(new RegExp(`<a[^>]*f=${prefix}[a-z]+"[^>]*class="quote-header_category"[^>]*>([\\s\\S]*?)</a>`));
    if (link) found.set(label, strip(link[1]));
  }
  for (let i = 0; i + 1 < cells.length; i += 2) if (wanted[cells[i]] && cells[i + 1] && cells[i + 1] !== '-' && !found.has(cells[i])) found.set(cells[i], cells[i + 1]);
  if (found.has('Earnings')) found.set('Earnings', found.get('Earnings').replace('AMC', 'after close').replace('BMO', 'before open'));
  const stats = Object.keys(wanted).filter((k) => found.has(k)).map((k) => [wanted[k], k === 'Market Cap' ? bigMoney(found.get(k)) : found.get(k)]);

  const newsTable = html.match(/<table[^>]*id="news-table"[^>]*>([\s\S]*?)<\/table>/)?.[1] ?? '';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const nyNow = new Date(now + newYorkOffset(now) * 60_000);
  let day = null;
  const news = [];
  for (const [, row] of newsTable.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const when = strip(row.match(/<td[^>]*>([\s\S]*?)<\/td>/)?.[1] ?? '');
    const date = when.match(/([A-Z][a-z]{2})-(\d{2})-(\d{2})/), clock = when.match(/(\d{2}):(\d{2})(AM|PM)/);
    if (date) day = [2000 + Number(date[3]), months.indexOf(date[1]), Number(date[2])];
    else if (when.startsWith('Today')) day = [nyNow.getUTCFullYear(), nyNow.getUTCMonth(), nyNow.getUTCDate()];
    const link = row.match(/<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    if (!link) continue;
    const url = webUrl(new URL(decode(link[1]), 'https://finviz.com').href), title = strip(link[2]);
    let time = null;
    if (day && clock) {
      const wall = Date.UTC(...day, (Number(clock[1]) % 12) + (clock[3] === 'PM' ? 12 : 0), Number(clock[2]));
      time = wall - newYorkOffset(wall) * 60_000;
    }
    const source = strip(row.match(/<span[^>]*>\s*\(([\s\S]*?)\)\s*<\/span>/)?.[1] ?? '') || 'Finviz';
    if (url && title) news.push({ title, url, source, time, summary: '', via: 'Finviz' });
  }
  return { stats, news };
}

export const fetchFinviz = (symbol) => cached(`finviz:${symbol}`, 900, async () =>
  parseFinviz((await fetchText(`https://finviz.com/quote.ashx?t=${encodeURIComponent(symbol)}`)).text));

export function mergeNews(lists, limit = 60) {
  const seen = new Map();
  for (const item of lists.flat()) {
    const key = item.title.toLowerCase().replace(/[^a-z0-9]+/g, '');
    const old = seen.get(key);
    if (!old || (!old.summary && item.summary)) seen.set(key, item);
  }
  return [...seen.values()].sort((a, b) => (b.time ?? 0) - (a.time ?? 0)).slice(0, limit).map((x) => ({ ...x, tone: tone(x.title) }));
}

export async function fetchNews(symbol, name) {
  const company = name.replace(/,? (Inc|Corp|Corporation|Company|Co|Ltd|plc|N\.V|S\.A)\.?$/i, '');
  const sources = {
    'Yahoo Finance': async () => parseRss((await fetchText(`https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(symbol)}&region=US&lang=en-US`)).text, 'Yahoo Finance'),
    'Google News': async () => parseRss((await fetchText(`https://news.google.com/rss/search?q=${encodeURIComponent(`"${company}" stock when:14d`)}&hl=en-US&gl=US&ceid=US:en`)).text, 'Google News'),
    Finviz: async () => (await fetchFinviz(symbol)).news,
  };
  const names = Object.keys(sources);
  const results = await Promise.allSettled(names.map((n) => sources[n]()));
  // Yahoo and Finviz mix in general market stories, so mark the ones whose headline names this company.
  const word = company.replace(/^The /i, '').split(/[\s.,]+/)[0].toLowerCase();
  const mention = new RegExp(`(^|[^a-z0-9])(${[word, symbol.toLowerCase()].map((w) => w.replace(/[^a-z0-9]/g, '\\$&')).join('|')})([^a-z0-9]|$)`);
  return {
    items: mergeNews(results.map((r) => (r.status === 'fulfilled' ? r.value : [])))
      .map((x) => ({ ...x, about: mention.test(x.title.toLowerCase()) })),
    failed: names.filter((_, i) => results[i].status === 'rejected'),
  };
}
