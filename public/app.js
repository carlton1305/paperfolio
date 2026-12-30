import * as ind from './shared/indicators.js';
import { barChart, chart } from './chart.js';
import { dcf, growthFor, growthRange } from './shared/dcf.js';

// ---- helpers ----
const $ = (id) => document.getElementById(id);
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'style') e.style.cssText = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(9).filter((x) => x != null && x !== false));
  return e;
}
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const cents = (c) => usd.format(c / 100);
const signed = (c) => (c > 0 ? '+' : '') + cents(c);
const price = (v, cur = 'USD') => (v == null ? '–' : cur === 'USD' ? usd.format(v) : `${v.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${cur}`);
const axisUsd = (v) => `$${v.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
const fixed = (v, d) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (v, d = 2) => (v == null || !Number.isFinite(v) ? '–' : `${v > 0 ? '+' : ''}${fixed(v * 100, d)}%`);
const plainPct = (v) => (v == null ? '–' : `${fixed(v * 100, 1)}%`);
const num = (v) => v.toLocaleString('en-US', { maximumFractionDigits: 6 });
const compact = (v) => (v == null ? '–' : Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(v));
const arrow = (v) => (v > 0 ? '▲ ' : v < 0 ? '▼ ' : '');
const tint = (v) => (v > 0 ? 'up' : v < 0 ? 'down' : '');
const fmtDate = (o) => { const f = new Intl.DateTimeFormat('en-US', o); return (t) => f.format(t); };
const dMonth = fmtDate({ month: 'short', day: 'numeric' }), dYear = fmtDate({ month: 'short', year: 'numeric' }), dFull = fmtDate({ month: 'short', day: 'numeric', year: 'numeric' });
const dTime = fmtDate({ hour: 'numeric', minute: '2-digit' }), dBoth = fmtDate({ month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
function ago(t) {
  if (!t) return '';
  const m = Math.max(0, Math.round((Date.now() - t) / 60_000));
  return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} hr ago` : m < 14_400 ? (m < 2160 ? '1 day ago' : `${Math.round(m / 1440)} days ago`) : dFull(t);
}
let toastTimer;
function toast(text) { $('toast').textContent = text; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').textContent = ''; }, 5000); }

const AUTH = /\/api\/(signup|login|forgot|resend|verify|reset)$/;
const httpApi = async (method, path, body) => {
  let res;
  try { res = await fetch(path, { method, redirect: 'manual', ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) }); } catch { throw new Error(navigator.onLine ? 'The website is not answering. Is the server still running?' : 'You are offline. Connect to the internet and try again.'); }
  // Only a login wall in front of the site (Vercel's, while the site is private) redirects. Reloading shows it.
  if (res.type === 'opaqueredirect') { location.reload(); return new Promise(() => {}); }
  const data = await res.json();
  if (res.status === 401 && !AUTH.test(path)) showSignIn();
  if (!res.ok) throw Object.assign(new Error(data.error), { status: res.status });
  return data;
};
const api = globalThis.PREVIEW_API ?? httpApi;
const get = (path) => api('GET', path);
const post = (path, body = {}) => api('POST', path, body);
const enc = encodeURIComponent;

// An expiry date is a plain calendar day, so it is shown without shifting it to the visitor's time zone.
const dExpiry = (d) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', ...(d.slice(0, 4) === String(new Date().getFullYear()) ? {} : { year: 'numeric' }), timeZone: 'UTC' }).format(new Date(`${d}T12:00Z`));
const contractName = (o) => `$${num(o.strike)} ${o.type}, ${dExpiry(o.expiry)}`;
const contracts = (n) => `${num(n)} ${n === 1 ? 'contract' : 'contracts'}`;

let meta, stopView = () => {};
const link = (symbol) => `#stock-${enc(symbol)}`;
const optionsLink = (symbol, id) => `#options-${enc(symbol)}${id ? `/${id}` : ''}`;
const seriesColors = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)'];

/** Run a form's action, show its error in place, and block double clicks. */
function submit(form, err, action) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const buttons = [...form.querySelectorAll('button')];
    err.textContent = ''; buttons.forEach((b) => { b.disabled = true; });
    try { await action(e.submitter); } catch (x) { err.textContent = x.message; } finally { buttons.forEach((b) => { b.disabled = false; }); }
  });
}
const errorLine = () => h('p', { class: 'err', role: 'alert' });
const field = (id, label, props, note) => h('div', {}, h('label', { for: id }, label), h('input', { id, ...props }), note && h('p', { class: 'soft', style: 'font-size:14px;margin:4px 0 0' }, note));
function choices(items, current, onpick, label) {
  const box = h('div', { class: 'seg', role: 'group', 'aria-label': label });
  const paint = (v) => [...box.children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === String(v)));
  items.forEach(([v, text]) => box.append(h('button', { type: 'button', 'data-v': String(v), onclick: () => { paint(v); onpick(v); } }, text)));
  paint(current);
  return box;
}
const facts = (rows, cls = '') => h('dl', { class: `facts ${cls}` }, rows.map(([k, v, c]) => h('div', {}, h('dt', {}, k), h('dd', { class: c }, v))));
function table(heads, rows, cls = 'wide') {
  return h('div', { class: 'scroll' }, h('table', { class: cls }, h('thead', {}, h('tr', {}, heads.map((x) => h('th', { scope: 'col' }, x)))),
    h('tbody', {}, rows.map((r) => h('tr', {}, r.map((c, i) => h('td', { 'data-l': heads[i] }, c)))))));
}

const badge = (symbol, cls = '') => h('span', { class: `dot ${cls}`, 'aria-hidden': 'true' }, symbol.replace(/[^A-Z0-9]/g, '')[0]);
const who = (symbol, name) => h('div', { class: 'who' }, badge(symbol), h('div', {}, h('a', { href: link(symbol) }, symbol), h('small', {}, name)));

// ---- sign in ----
const SKETCH = '<svg viewBox="0 0 600 300" aria-hidden="true"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".2"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><path d="M0 252C45 246 60 214 104 218s58 34 98 20 48-76 92-78 56 38 96 28 50-84 98-92 62 20 112-36V300H0Z" fill="url(#g)"/><path d="M0 252C45 246 60 214 104 218s58 34 98 20 48-76 92-78 56 38 96 28 50-84 98-92 62 20 112-36" fill="none" stroke="#f6f5f3" stroke-width="4" stroke-linecap="round"/></svg>';
function showSignIn(step = 'login') {
  stopView(); stopView = () => {};
  $('top').hidden = $('foot').hidden = $('notice').hidden = true;
  const box = h('div', {}), aside = h('aside', {}, h('div', {}, h('h2', {}, 'Learn to invest without risking a dollar'), h('p', {}, 'Practice with live market prices, company news and the tools investors use.')));
  aside.insertAdjacentHTML('beforeend', SKETCH);
  $('view').replaceChildren(h('div', { class: 'auth' }, box, aside));
  const frame = (...kids) => { const form = h('form', { class: 'stack-y', novalidate: true }, ...kids); box.replaceChildren(h('span', { class: 'logo' }, 'Paperfolio'), form); form.querySelector('input')?.focus(); return form; };
  const linkTo = (text, go) => h('button', { type: 'button', class: 'link', onclick: go }, text);
  const enter = async () => { location.hash = 'portfolio'; await start(); };
  let email = '';
  const emailField = () => field('em', 'Email', { type: 'email', required: true, autocomplete: 'email', value: email, maxlength: 254 });
  const passField = (label, auto, note) => field('pw', label, { type: 'password', required: true, autocomplete: auto, maxlength: 200 }, note);

  function login() {
    const err = errorLine();
    const form = frame(h('h1', {}, 'Welcome back'), emailField(), passField('Password', 'current-password'), err, h('button', { class: 'btn' }, 'Continue'),
      h('div', { class: 'row between' }, linkTo('Forgot password?', () => { email = $('em').value; forgot(); }), linkTo('Create an account', () => { email = $('em').value; signup(); })));
    submit(form, err, async () => { email = $('em').value; code(await post('/api/login', { email, password: $('pw').value }), 'login'); });
  }
  function signup() {
    let amount = 10_000;
    const err = errorLine();
    const form = frame(h('h1', {}, 'Create your account'), emailField(), passField('Password', 'new-password', 'At least 8 characters.'),
      h('div', {}, h('label', {}, 'Starting practice money'), choices([[1000, '$1,000'], [10_000, '$10,000'], [100_000, '$100,000']], amount, (v) => { amount = v; }, 'Starting practice money')),
      err, h('button', { class: 'btn' }, 'Continue'), h('div', {}, 'Already have an account? ', linkTo('Sign in', () => { email = $('em').value; login(); })));
    submit(form, err, async () => { email = $('em').value; code(await post('/api/signup', { email, password: $('pw').value, amount }), 'signup'); });
  }
  function forgot() {
    const err = errorLine();
    const form = frame(h('h1', {}, 'Reset your password'), h('p', { class: 'soft' }, 'Enter your email and we will send you a 6-digit code.'), emailField(), err, h('button', { class: 'btn' }, 'Send code'), linkTo('Back to sign in', login));
    submit(form, err, async () => { email = $('em').value; code(await post('/api/forgot', { email }), 'reset'); });
  }
  function code(sent, kind) {
    const err = errorLine(), reset = kind === 'reset';
    const input = h('input', { id: 'otp', class: 'code', required: true, inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 7 });
    const again = h('button', { type: 'button', class: 'link' });
    let left = sent.resendIn;
    const tick = () => { if (!again.isConnected) return; again.disabled = left > 0; again.textContent = left > 0 ? `Send a new code in ${left}s` : 'Send a new code'; if (left-- > 0) setTimeout(tick, 1000); };
    const form = frame(h('h1', {}, 'Check your email'), h('p', { class: 'soft' }, reset ? `If ${sent.email} has an account, we sent it a 6-digit code. It works for 10 minutes.` : `We sent a 6-digit code to ${sent.email}. It works for 10 minutes.`),
      sent.hint && h('p', { class: 'tell' }, sent.hint), h('div', {}, h('label', { for: 'otp' }, '6-digit code'), input), reset && passField('New password', 'new-password', 'At least 8 characters.'),
      err, h('button', { class: 'btn' }, reset ? 'Save new password' : kind === 'signup' ? 'Open my account' : 'Sign in'), h('div', { class: 'row between' }, again, linkTo('Start over', reset ? forgot : kind === 'signup' ? signup : login)));
    submit(form, err, async () => {
      if (!/^\d{6}$/.test(input.value.replace(/\s/g, ''))) throw new Error('Enter the 6 digits from the email.');
      try { await post(reset ? '/api/reset' : '/api/verify', { id: sent.id, code: input.value, ...(reset ? { password: $('pw').value } : {}) }); } catch (e) { if (!reset) input.select(); throw e; }
      await enter();
      if (reset) toast('Your password was changed. Other devices were signed out.');
    });
    if (!reset) input.addEventListener('input', () => { if (/^\d{6}$/.test(input.value.replace(/\s/g, ''))) form.requestSubmit(); });
    again.addEventListener('click', async () => { again.disabled = true; err.textContent = ''; try { code(await post('/api/resend', { id: sent.id }), kind); toast('A new code is on its way.'); } catch (e) { err.textContent = e.message; again.disabled = false; } });
    tick();
  }
  ({ login, signup })[step]();
}

// ---- stock suggestions while typing ----
/** Shows matches under a text box. Clicking one, or submitting the form, calls onpick(symbol). onnone(message) runs when a submit finds nothing. */
function suggest(q, list, form, onpick, onnone = () => {}) {
  let timer, items = [], sel = -1, turn = 0, searched = null, problem = '';
  const close = () => { list.hidden = true; q.setAttribute('aria-expanded', 'false'); q.removeAttribute('aria-activedescendant'); sel = -1; };
  const reset = () => { turn++; clearTimeout(timer); items = []; searched = null; close(); };
  const mark = () => { [...list.children].forEach((li, i) => li.setAttribute('aria-selected', i === sel)); if (sel >= 0) q.setAttribute('aria-activedescendant', `${list.id}${sel}`); };
  const search = async () => {
    const mine = ++turn, text = q.value.trim();
    if (!text) { reset(); return; }
    let found; problem = 'Nothing found. Try a company name or its ticker.';
    try { found = await get(`/api/search?q=${enc(text)}`); } catch (e) { found = []; problem = e.message; }
    if (mine !== turn) return;
    items = found; searched = text; sel = items.length ? 0 : -1;
    list.replaceChildren(...(items.length ? items.map((x, i) => h('li', { role: 'option', id: `${list.id}${i}`, onpointerdown: (e) => { e.preventDefault(); reset(); onpick(x.symbol); } }, h('b', {}, x.symbol), h('span', {}, x.name, ' ', h('span', { class: 'soft' }, x.exchange)))) : [h('li', {}, problem)]));
    list.hidden = document.activeElement !== q; q.setAttribute('aria-expanded', String(!list.hidden)); mark();
  };
  q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(search, 220); });
  q.addEventListener('blur', close);
  q.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
    const d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (d && items.length) { e.preventDefault(); list.hidden = false; q.setAttribute('aria-expanded', 'true'); sel = (sel + d + items.length) % items.length; mark(); }
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); clearTimeout(timer);
    const text = q.value.trim(), moved = sel;
    if (!text) return;
    if (searched !== text) await search();
    if (q.value.trim() !== text) return; // they kept typing
    // An arrow-key choice wins, then a ticker typed in full, then the best match.
    const pick = (moved > 0 && items[moved]) || items.find((x) => x.symbol === text.toUpperCase()) || items[0];
    if (pick) { reset(); onpick(pick.symbol); } else onnone(problem);
  });
}

// ---- dialogs ----
function askAmount({ title, text, button, path, done }) {
  let amount = 10_000;
  const err = errorLine(), custom = field('amt', 'Amount', { type: 'number', min: 1, max: 100000, step: '0.01', value: amount, required: true, inputmode: 'decimal' });
  const form = h('form', { class: 'stack-y' }, h('h2', { style: 'margin:0' }, title), h('p', { style: 'margin:0' }, text),
    choices([[1000, '$1,000'], [10_000, '$10,000'], [100_000, '$100,000']], amount, (v) => { custom.querySelector('input').value = v; }, 'Amount presets'), custom, err,
    h('div', { class: 'row' }, h('button', { class: 'btn' }, button), h('button', { type: 'button', class: 'plain', onclick: () => box.close() }, 'Cancel')));
  const box = h('dialog', { 'aria-label': title, onclose: () => box.remove() }, form);
  submit(form, err, async () => { amount = Number($('amt').value); const p = await post(path, { amount }); box.close(); done(p, amount); });
  document.body.append(box); box.showModal();
}

function askUndo(undo, done) {
  const err = errorLine();
  const form = h('form', { class: 'stack-y' }, h('h2', { style: 'margin:0' }, 'Undo reset'),
    h('p', { style: 'margin:0' }, `This brings back the portfolio you had before you reset on ${dBoth(undo.at)}, last worth ${cents(undo.value)}. It replaces what you have now, including any trades since the reset. Your watchlist stays.`), err,
    h('div', { class: 'row' }, h('button', { class: 'btn' }, 'Bring it back'), h('button', { type: 'button', class: 'plain', onclick: () => box.close() }, 'Cancel')));
  const box = h('dialog', { 'aria-label': 'Undo reset', onclose: () => box.remove() }, form);
  submit(form, err, async () => { const p = await post('/api/undo-reset', { at: undo.at }); box.close(); done(p); });
  document.body.append(box); box.showModal();
}

// ---- ask the AI why ----
/** A button and the answer under it. set(label, symbols, range) points it at what is on screen now. */
function whyBox() {
  if (!meta.why) return { el: null, set() {} };
  let what = null;
  const button = h('button', { class: 'btn alt sm', type: 'button' }), out = h('div', { 'aria-live': 'polite' });
  const el = h('div', { class: 'why' }, button, out);
  button.onclick = async () => {
    const mine = what;
    button.disabled = true; out.replaceChildren(h('p', { class: 'soft' }, 'Reading the news and prices…'));
    let kids;
    try {
      const { text, sources } = await get(`/api/why?s=${enc(mine.symbols.join())}&range=${mine.range}`);
      // [3] in the answer becomes a link to headline 3.
      const line = (t) => h('p', {}, t.split(/(\s*\[\d+(?:, ?\d+)*\])/).map((bit, i) => (i % 2 === 0 ? bit : bit.match(/\d+/g).map((n) => { const s = sources[n - 1]; return s?.url ? [' ', h('a', { class: 'cite', href: s.url, title: s.title, target: '_blank', rel: 'noopener noreferrer' }, s.source || 'source')] : ''; }))));
      kids = [...text.split(/\n+/).filter(Boolean).map(line), h('p', { class: 'soft small' }, 'Written by AI from recent headlines and prices. It can be wrong, and it is not financial advice.')];
    } catch (e) { kids = [h('p', { class: 'err' }, e.message)]; }
    if (mine !== what) return;
    out.replaceChildren(...kids); button.disabled = false;
  };
  return { el, set(label, symbols, range) {
    if (what?.range === range && what.symbols.join() === symbols.join()) { button.textContent = label; return; }
    what = { symbols: [...symbols], range }; button.textContent = label; button.disabled = false; out.replaceChildren();
  } };
}

// ---- portfolio ----
async function portfolioView(root, alive) {
  const paint = (p) => {
    const gain = p.gain, empty = !p.holdings.length && !p.options.length, optionsValue = p.options.reduce((n, x) => n + x.value, 0);
    const hist = h('div');
    const snaps = p.snapshots;
    const weights = [...p.holdings.map((x) => [x.symbol, x.value]), ['Cash', p.cash]];
    const top = weights.slice(0, 4), rest = weights.slice(4, -1).reduce((n, x) => n + x[1], 0);
    const mix = (weights.length > 5 ? [...top, ['Other stocks', rest], ['Cash', p.cash]] : weights).map(([n, v], i, a) => [n, v, i === a.length - 1 ? 'var(--line)' : seriesColors[i] ?? 'var(--soft)']);
    if (optionsValue > 0) mix.splice(-1, 0, ['Puts and calls', optionsValue, 'var(--ink)']);
    const watch = p.watch.slice(0, 5).map(watchCells);
    const change = (label, v, share) => h('span', {}, h('span', { class: tint(v), style: 'font-weight:600' }, `${arrow(v)}${cents(Math.abs(v))}${share == null ? '' : ` (${pct(share)})`}`), h('span', { class: 'soft' }, ` ${label}`));
    root.replaceChildren(
      h('section', { class: 'band' }, h('div', { class: 'split' },
        h('div', {}, h('h1', { style: 'font-size:16px;font-weight:500;letter-spacing:0', class: 'soft' }, 'Total portfolio value'), h('div', { class: 'big' }, cents(p.value)),
          h('div', { class: 'row', style: 'margin:6px 0 20px;gap:4px 24px' }, change('all time', gain, p.gainPct), change('today', p.dayChange)),
          !p.complete && h('p', {}, 'Some prices could not be loaded, so those investments are counted at what you paid.'),
          hist, h('ul', { class: 'key', style: 'margin-top:8px' }, h('li', {}, h('i', { style: `background:${gain < 0 ? 'var(--down)' : 'var(--up)'}` }), 'Portfolio value'), h('li', {}, h('i', { style: 'background:var(--soft)' }), 'Practice money added')),
          h('h2', { style: 'margin-top:36px' }, 'Holdings'),
          empty ? h('div', {}, h('p', { class: 'soft' }, 'You have no investments yet. Choose a stock to get started.'), h('div', { class: 'chips' }, meta.popular.map((x) => h('button', { type: 'button', onclick: () => { location.hash = link(x); } }, x))))
            : p.holdings.length ? table(['Stock', 'Shares', 'Price', 'Value', 'Today', 'Gain or loss'], p.holdings.map((x) => [
              who(x.symbol, x.name), num(x.shares), price(x.price), cents(x.value), h('span', { class: tint(x.dayPct) }, pct(x.dayPct)),
              [h('span', { class: tint(x.gain) }, signed(x.gain)), h('small', {}, pct(x.gain / x.cost))]])) : h('p', { class: 'soft' }, 'You have no stocks right now.'),
          p.options.length > 0 && h('div', { style: 'margin-top:36px' }, h('h2', {}, 'Puts and calls'), table(['Contract', 'Contracts', 'Price per share', 'Value', 'Today', 'Gain or loss'], p.options.map((x) => [
            h('div', { class: 'who' }, badge(x.symbol), h('div', {}, h('a', { href: optionsLink(x.symbol, x.id) }, `${x.symbol} $${num(x.strike)} ${x.type}`), h('small', {}, expiresIn(x.expiry)))),
            num(x.contracts), price(x.price), cents(x.value), h('span', { class: tint(x.dayPct) }, pct(x.dayPct)), [h('span', { class: tint(x.gain) }, signed(x.gain)), h('small', {}, pct(x.gain / x.cost))]])))),
        h('aside', { class: 'stack-y', style: 'gap:36px' },
          h('div', { class: 'card stack-y' }, h('div', {}, h('div', { class: 'soft' }, 'Cash available'), h('div', { class: 'mid' }, cents(p.cash))),
            h('button', { class: 'btn', onclick: () => askAmount({ title: 'Add practice money', text: 'It goes straight to your cash. It does not count as profit.', button: 'Add money', path: '/api/funds', done: (np, a) => { paint(np); toast(`${usd.format(a)} added to your cash.`); } }) }, 'Add practice money'),
            facts([['Invested', cents(p.invested)], ['Practice money added', cents(p.deposited)]], 'list')),
          !empty && h('div', {}, h('h2', {}, 'Allocation'), h('div', { class: 'mix', 'aria-hidden': 'true' }, mix.filter((x) => x[1] > 0).map(([, v, c]) => h('i', { style: `flex:${v / p.value};background:${c}` }))),
            h('ul', { class: 'key' }, mix.map(([n, v, c]) => h('li', {}, h('i', { style: `background:${c};height:10px;width:10px;border-radius:50%` }), `${n} ${plainPct(v / p.value)}`)))),
          h('div', {}, h('h2', {}, 'Watchlist'), watch.length ? [table(['Stock', 'Price'], watch, ''), h('p', { style: 'margin:10px 0 0' }, h('a', { href: '#watchlist', style: 'font-weight:600' }, p.watch.length > watch.length ? `See all ${p.watch.length}` : 'Open watchlist'))] : h('p', { class: 'soft' }, 'Open a stock and tap the star to follow it here.'))))),
      h('section', { class: 'band wash' }, h('div', {}, h('h2', {}, 'Activity'), p.trades.length ? table(['Stock', 'Type', 'Date', 'Quantity', 'Price', 'Total', 'Gain or loss'], p.trades.slice(0, 50).map((t) => [
        h('div', { class: 'who' }, badge(t.symbol), h('div', {}, h('a', { href: t.option ? optionsLink(t.symbol) : link(t.symbol) }, t.symbol), t.option && h('small', {}, contractName(t.option)))), { buy: 'Buy', sell: 'Sell', expire: 'Expired' }[t.side], dBoth(t.t), t.option ? contracts(t.contracts) : num(t.shares), price(t.price), cents(t.amount), t.gain == null ? '–' : h('span', { class: tint(t.gain) }, signed(t.gain))])) : h('p', { class: 'soft' }, 'Your buys and sells will be listed here.'),
        h('p', { class: 'small', style: 'margin:20px 0 0' }, h('button', { type: 'button', class: 'link', onclick: () => askAmount({ title: 'Reset account', text: 'This clears your stocks, puts and calls, cash and activity, and gives you a fresh amount. Your watchlist stays. You can undo it later from the bottom of this page.', button: 'Reset account', path: '/api/restart', done: (np) => { paint(np); toast('Your account was reset. To get it back, choose Undo reset at the bottom of this page.'); } }) }, 'Reset account'),
          p.undo && h('button', { type: 'button', class: 'link', style: 'margin-left:24px', onclick: () => askUndo(p.undo, (np) => { paint(np); toast('Your earlier portfolio is back.'); }) }, 'Undo reset')))),
    );
    const long = snaps.at(-1).t - snaps[0].t > 3 * 86_400_000;
    chart(hist, { label: 'Portfolio value over time', times: snaps.map((x) => x.t), height: 280, fmt: axisUsd, tipfmt: (v) => usd.format(v), when: dBoth, xfmt: long ? dMonth : dTime,
      fill: true, series: [{ name: 'Value', color: gain < 0 ? 'var(--down)' : 'var(--up)', values: snaps.map((x) => x.value / 100) }, { name: 'Added', color: 'var(--soft)', width: 1.5, dash: '4 5', values: snaps.map((x) => x.deposited / 100) }] });
  };
  const load = async () => { const p = await get('/api/portfolio'); if (alive()) paint(p); };
  await load();
  return () => { if (!document.querySelector('dialog') && !root.contains(document.activeElement)) return load(); };
}

// ---- watchlist ----
const dayChange = (q) => (q?.prevClose ? q.price / q.prevClose - 1 : null);
function watchCells({ symbol, quote: q }) {
  const ch = dayChange(q);
  return [who(symbol, q?.name ?? 'No price right now'), [price(q?.price, q?.currency), h('small', {}, h('span', { class: tint(ch) }, arrow(ch), pct(ch)))]];
}
let watchSort = 'added', watchPick = null, watchRange = '6M';
const wideScreen = matchMedia('(min-width:1001px)'); // same width as in style.css

/** Where today's price sits between the lowest and highest of the past year. */
function yearBar(q) {
  if (!q || q.yearLow == null || !(q.yearHigh > q.yearLow)) return '–';
  const at = Math.max(0, Math.min(1, (q.price - q.yearLow) / (q.yearHigh - q.yearLow)));
  return h('div', { class: 'yearbar' }, h('div', { 'aria-hidden': 'true' }, h('i', { style: `left:${at * 100}%` })), h('small', {}, h('span', {}, price(q.yearLow, q.currency)), h('span', {}, price(q.yearHigh, q.currency))));
}

/** The chosen stock beside the list on a wide screen: chart, figures and headlines. */
function watchPane() {
  const head = h('div', { class: 'row between' }), title = h('p', { class: 'soft', style: 'margin:0' }), main = h('div'), figures = h('div'), news = h('div', { class: 'stack-y' });
  const el = h('aside', { class: 'card stack-y pane', 'aria-label': 'Chosen stock' }, head, title, main,
    choices(['1D', '5D', '1M', '6M', '1Y', '5Y'].map((r) => [r, r]), watchRange, (r) => { watchRange = r; paintChart(); }, 'Time range'), figures, news);
  let symbol = null, q = null;
  // The card opens the stock too. A finger on the chart reads its values instead.
  el.addEventListener('click', (e) => {
    if (e.target.closest('a, button, .seg') || (e.pointerType === 'touch' && main.contains(e.target)) || String(getSelection())) return;
    location.hash = link(symbol);
  });
  const kept = new Map();
  const recent = (path) => { // asks again after five minutes
    let hit = kept.get(path);
    if (!hit || Date.now() - hit.at > 300_000) { hit = { at: Date.now(), answer: get(path) }; kept.set(path, hit); hit.answer.catch(() => kept.delete(path)); }
    return hit.answer;
  };
  async function paintChart() {
    const mine = symbol, range = watchRange, current = () => mine === symbol && range === watchRange;
    main.classList.add('busy');
    let pts = [], problem = 'There are no prices for this period.';
    try {
      pts = (await recent(`/api/history/${enc(mine)}?range=${DAYS[range] ? '2Y' : range}`)).points;
      if (DAYS[range] && pts.length) { const start = pts.at(-1).t - DAYS[range] * 86_400_000; pts = pts.filter((p) => p.t >= start); }
    } catch (e) { problem = e.message; }
    if (!current()) return;
    main.classList.remove('busy');
    if (pts.length < 2) { main._ro?.disconnect(); title.textContent = ''; main.replaceChildren(h('p', { class: 'soft' }, problem)); return; }
    const change = pts.at(-1).c / (range === '1D' && q?.prevClose ? q.prevClose : pts[0].c) - 1, times = pts.map((p) => p.t), cur = q?.currency;
    const late = YEARS[range] && times[0] > Date.now() - YEARS[range] * 365.25 * 86_400_000 + 45 * 86_400_000;
    title.textContent = `${change >= 0 ? 'Up' : 'Down'} ${plainPct(Math.abs(change))} ${late ? `since ${dYear(times[0])}, where its prices start` : PERIOD[range]}`;
    chart(main, { label: `${q?.name ?? mine} price`, times, height: 300, fill: true, series: [{ name: 'Price', color: change < 0 ? 'var(--down)' : 'var(--up)', values: pts.map((p) => p.c) }],
      fmt: cur === 'USD' ? axisUsd : (v) => String(+v.toFixed(2)), tipfmt: (v) => price(v, cur), when: range === '1D' || range === '5D' ? dBoth : dFull, xfmt: range === '1D' ? dTime : YEARS[range] || range === '1Y' ? dYear : dMonth });
  }
  async function paintNews() {
    const mine = symbol;
    news.replaceChildren(h('p', { class: 'soft' }, 'Gathering headlines…'));
    let kids;
    try {
      const { items } = await recent(`/api/news/${enc(mine)}`), about = items.filter((x) => x.about), top = (about.length ? about : items).slice(0, 4);
      kids = top.length ? [h('ul', { class: 'news' }, top.map((x) => h('li', {}, x.url ? h('a', { href: x.url, target: '_blank', rel: 'noopener noreferrer' }, x.title) : h('b', {}, x.title), h('p', { class: 'soft' }, [x.source, ago(x.time)].filter(Boolean).join(', ')))))] : [h('p', { class: 'soft' }, 'No headlines right now.')];
    } catch (e) { kids = [h('p', { class: 'soft' }, `News is not available. ${e.message}`)]; }
    if (mine === symbol) news.replaceChildren(...kids);
  }
  return { el, show(item) {
    const fresh = item.symbol !== symbol, ch = dayChange(item.quote), money = (v) => price(v, q?.currency);
    symbol = item.symbol; q = item.quote;
    if (fresh || !head.contains(document.activeElement)) head.replaceChildren(h('div', { class: 'who' }, badge(symbol, 'lg'), h('div', {}, h('h2', { style: 'margin:0' }, q?.name ?? symbol), h('span', { class: 'soft' }, q ? `${symbol} on ${q.exchange}` : 'No price right now'))),
      h('div', { class: 'row' }, q && h('div', { style: 'text-align:right' }, h('div', { class: 'mid' }, money(q.price)), h('span', { class: tint(ch), style: 'font-weight:600' }, arrow(ch), pct(ch)), h('span', { class: 'soft' }, ' today')), h('a', { class: 'btn sm', href: link(symbol), style: 'text-decoration:none' }, `Open ${symbol}`)));
    figures.replaceChildren(q ? facts([['Today’s range', `${money(q.dayLow)} – ${money(q.dayHigh)}`], ['52-week range', `${money(q.yearLow)} – ${money(q.yearHigh)}`], ['Volume today', compact(q.volume)], ['Previous close', money(q.prevClose)]]) : '');
    // The 30-second refresh leaves the chart alone while someone is reading it.
    if (fresh || !main.matches(':hover, :focus-within')) paintChart();
    if (fresh) { el.scrollTop = 0; paintNews(); }
  } };
}
async function watchlistView(root, alive) {
  let items = [], off = new Set();
  const list = h('div'), pane = watchPane(), page = h('div', { class: 'watchpage' }), title = h('h1', {}, 'Watchlist'), sorter = choices([['added', 'Added'], ['gains', 'Gains'], ['drops', 'Drops'], ['az', 'A to Z']], watchSort, (v) => { watchSort = v; paint(); }, 'Sort by');
  const star = (symbol) => {
    const b = h('button', { class: 'btn alt sm star', type: 'button', 'aria-label': `Watch ${symbol}`, onclick: async () => {
      b.disabled = true;
      // A removed stock stays on the page, unstarred, so a mistaken tap is easy to undo.
      try { await post('/api/watch', { symbol, on: off.has(symbol) }); if (!off.delete(symbol)) off.add(symbol); show(); } catch (e) { toast(e.message); } finally { b.disabled = false; }
    } });
    const show = () => { b.setAttribute('aria-pressed', !off.has(symbol)); b.title = off.has(symbol) ? 'Add to watchlist' : 'Remove from watchlist'; };
    b.innerHTML = STAR; show();
    return b;
  };
  const pick = (symbol) => {
    const item = items.find((x) => x.symbol === symbol);
    pane.el.hidden = !item;
    if (!item) return;
    watchPick = symbol;
    list.querySelectorAll('tbody tr').forEach((tr) => tr.classList.toggle('on', tr.dataset.symbol === symbol));
    if (wideScreen.matches) pane.show(item);
  };
  const paint = () => {
    // Stocks without a price go last.
    const by = (dir) => (a, b) => { const x = dayChange(a.quote), y = dayChange(b.quote); return x == null || y == null ? (x == null) - (y == null) : dir * (x - y); };
    const sorted = { added: () => items, gains: () => [...items].sort(by(-1)), drops: () => [...items].sort(by(1)), az: () => [...items].sort((a, b) => a.symbol.localeCompare(b.symbol)) }[watchSort]();
    sorter.hidden = items.length < 2;
    list.replaceChildren(items.length ? table(['Stock', 'Past year', 'Price', h('span', { class: 'sr' }, 'Watching')], sorted.map((x) => { const [stock, now] = watchCells(x); return [stock, yearBar(x.quote), now, star(x.symbol)]; }), 'watch') : h('p', { class: 'soft' }, 'Nothing here yet. Search for a stock and tap its star to follow it here.'));
    page.classList.toggle('duo', items.length > 0);
    list.querySelectorAll('tbody tr').forEach((tr, i) => { tr.dataset.symbol = sorted[i].symbol; });
    pick(items.some((x) => x.symbol === watchPick) ? watchPick : sorted[0]?.symbol);
  };
  // A press anywhere on a row opens the stock. Beside the list there is room to look first, so there the first press shows it and the next one opens it.
  let wait;
  const rowOf = (e) => e.target.closest('tbody tr')?.dataset.symbol;
  list.addEventListener('click', (e) => {
    const symbol = rowOf(e);
    // The whole star cell is left out, so a near miss does not leave the page.
    if (!symbol || e.target.closest('a, button, td:last-child') || String(getSelection())) return;
    if (wideScreen.matches && symbol !== watchPick) pick(symbol); else location.hash = link(symbol);
  });
  list.addEventListener('focusin', (e) => { const symbol = rowOf(e); clearTimeout(wait); if (wideScreen.matches && symbol && e.target.matches('a')) wait = setTimeout(() => { if (alive()) pick(symbol); }, 250); });
  const resized = () => { if (!alive()) wideScreen.removeEventListener('change', resized); else pick(watchPick); };
  wideScreen.addEventListener('change', resized);
  const load = async () => { const p = await get('/api/portfolio'); if (!alive()) return; items = p.watch; off = new Set(); paint(); };
  await load();
  if (!alive()) return null;
  page.append(h('div', { class: 'stack-y' }, h('div', { class: 'row between' }, title, sorter), list), pane.el);
  root.replaceChildren(h('section', { class: 'band' }, page));
  return () => { if (!off.size && !list.contains(document.activeElement)) return load(); };
}

// ---- one stock ----
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z"/></svg>';
/** What a company's future cash could be worth per share, with assumptions the visitor can change. */
function valueBox(symbol, getQuote) {
  const el = h('div', {}, h('p', { class: 'soft' }, 'Loading the company accounts…'));
  let paint = () => {};
  const big = (v) => `${v < 0 ? '-' : ''}$${Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(Math.abs(v))}`;
  const whole = (x) => String(+(x * 100).toFixed(1));
  get(`/api/valuation/${enc(symbol)}`).then((v) => {
    const scale = Math.abs(v.start) >= 1e9 ? [1e9, 'billions'] : [1e6, 'millions'], money = (x) => price(x, getQuote().currency);
    const rate = (id, label, note) => { const box = field(id, label, { type: 'number', step: 'any', inputmode: 'decimal' }, note); return { box, input: box.querySelector('input') }; };
    const grew = v.pastGrowth == null ? 'Its past sales were not found, so this is a plain guess.' : `Sales ${v.pastGrowth >= 0 ? 'grew' : 'shrank'} ${plainPct(Math.abs(v.pastGrowth))} a year over ${v.pastYears} ${v.pastYears === 1 ? 'year' : 'years'}.${v.pastGrowth - v.growth > 0.001 ? ' Few companies keep that up, so this starts lower.' : v.growth - v.pastGrowth > 0.001 ? ' This starts from a smaller drop.' : ''}`;
    const start = rate('dcs', `Yearly cash flow, in ${scale[1]} of dollars`, `Free cash flow before interest, for the year to ${dFull(Date.parse(`${v.startDate}T12:00Z`))}.`);
    const growth = rate('dcg', 'Growth a year for five years, %', grew);
    const discount = rate('dcr', 'Return investors want, %', `From ${plainPct(v.bondYield)} on government bonds plus extra for this stock's risk. Higher means a lower value.`);
    const longRun = rate('dcl', 'Growth after year ten, %', 'Roughly how fast the whole economy grows.');
    const reset = () => { start.input.value = +(v.start / scale[0]).toFixed(2); growth.input.value = whole(v.growth); discount.input.value = whole(v.discount); longRun.input.value = whole(v.longRun); };
    const read = (x, by) => (x.input.value.trim() === '' ? NaN : Number(x.input.value) * by);
    const out = h('div', { class: 'stack-y', 'aria-live': 'polite' }), grid = h('div'), flowBox = h('div'), growBox = h('div'), growPart = h('div'), byYear = h('div'), flowKey = h('ul', { class: 'key', style: 'margin:8px 0' });
    const keyItem = (color, text) => h('li', {}, h('i', { style: `background:${color}` }), text);
    growPart.append(h('h3', {}, 'The estimate at other growth rates'), h('ul', { class: 'key', style: 'margin:8px 0' }, keyItem('var(--s1)', 'Estimate per share'), keyItem('var(--soft)', "Today's price"), h('li', {}, h('i', { style: 'background:var(--s1);width:10px;height:10px;border-radius:50%' }), 'Your growth number')), growBox);
    // The last twelve months can be newer than the last full year.
    const past = v.flows.map((f) => ({ label: f.date.slice(0, 4), name: `Year to ${dFull(Date.parse(`${f.date}T12:00Z`))}`, value: f.value }));
    if (v.startDate > (v.flows.at(-1)?.date ?? '')) past.push({ label: 'Now', name: `12 months to ${dFull(Date.parse(`${v.startDate}T12:00Z`))}`, value: v.latest });
    let drawn = '';
    // Skips a redraw when nothing changed, so a price refresh doesn't close an open tooltip.
    const paintGraphs = (q, inputs, r, need) => {
      const now = JSON.stringify([q.price, r, need, inputs.growth]);
      if (now === drawn) return;
      drawn = now;
      const ok = r.perShare != null, first = Number(v.startDate.slice(0, 4)) + 1, ahead = ok ? r.years.map((y, i) => ({ year: String(first + i), ...y })) : [];
      flowKey.replaceChildren(keyItem('var(--soft)', 'Reported'), ...(ok ? [keyItem('var(--s1)', 'Expected'), keyItem('var(--s2)', "Expected, in today's value")] : []));
      const groups = [...past.map((f) => ({ label: f.label, title: f.name, bars: [{ name: 'Reported', color: 'var(--soft)', value: f.value }] })),
        ...ahead.map((y) => ({ label: y.year, title: `${y.year}, expected`, bars: [{ name: 'Expected', color: 'var(--s1)', value: y.flow }, { name: "In today's value", color: 'var(--s2)', value: y.today }] }))];
      if (groups.length) barChart(flowBox, { label: `${symbol} free cash flow by year`, height: 260, fmt: big, groups }); else flowBox.replaceChildren(h('p', { class: 'soft' }, 'No past figures were found.'));
      byYear.replaceChildren(table(['Year', 'Free cash flow', "In today's value"], [...past.map((f) => [f.name, big(f.value), '–']), ...ahead.map((y) => [`${y.year}, expected`, big(y.flow), big(y.today)])]));
      growPart.hidden = !(ok && r.perShare > 0);
      if (growPart.hidden) return;
      const { at, values } = growthRange(inputs.growth, need), pc = (x) => `${fixed(x * 100, 1)}%`;
      chart(growBox, { label: `${symbol} estimate at different growth rates`, height: 260, times: values, xfmt: pc, when: (g) => `if it grows ${pc(g)} a year`, fmt: axisUsd, tipfmt: money,
        series: [{ name: 'Estimate', color: 'var(--s1)', values: values.map((g) => Math.max(0, dcf({ ...inputs, growth: g }).perShare)) }, { name: "Today's price", color: 'var(--soft)', values: values.map(() => q.price), dash: '5 4' }],
        marks: [{ i: at, color: 'var(--s1)', text: 'Your growth number' }] });
    };
    paint = () => {
      const q = getQuote(), inputs = { ...v, start: read(start, scale[0]), growth: read(growth, 0.01), discount: read(discount, 0.01), longRun: read(longRun, 0.01) }, r = dcf(inputs), need = r.perShare == null ? null : growthFor(q.price, inputs);
      paintGraphs(q, inputs, r, need);
      grid.replaceChildren();
      if (r.perShare == null) {
        out.replaceChildren(h('p', {}, inputs.start <= 0 ? `${symbol} spent more cash than it made in this period, so there is no cash flow to value. You can type the yearly cash flow you think it will reach.`
          : inputs.discount - inputs.longRun < 0.01 ? 'The return investors want has to be at least 1 point higher than the growth after year ten.' : 'Fill in all four numbers to see an estimate.'));
        return;
      }
      if (r.perShare <= 0) { out.replaceChildren(h('p', {}, `With these numbers ${symbol} owes more than its future cash is worth, so the estimate for its shares is zero.`)); return; }
      const gap = r.perShare / q.price - 1;
      out.replaceChildren(h('div', {}, h('div', { class: 'mid' }, `${money(r.perShare)} a share`), h('p', { style: 'margin:4px 0 0' }, h('span', { class: tint(gap), style: 'font-weight:600' }, `${plainPct(Math.abs(gap))} ${gap >= 0 ? 'above' : 'below'}`), ` today's price of ${money(q.price)}`)),
        h('p', {}, need == null ? 'No growth rate between -50% and 100% a year would explain today\'s price with the other numbers here.' : `Today's price makes sense if its cash flow grows about ${fixed(need * 100, 1)}% a year for five years.`),
        facts([['Cash from the next ten years', big(r.tenYears)], ['Cash from after that', big(r.later)], ['Cash it holds', big(v.cash)], ['Debt it owes', big(-v.debt)], ['Worth in total', big(r.equity)], ['Shares', compact(v.shares)]], 'list'));
      const gs = [-0.04, -0.02, 0, 0.02, 0.04].map((d) => inputs.growth + d), rs = [-0.01, 0, 0.01].map((d) => inputs.discount + d);
      grid.append(h('h3', {}, 'If the guesses are a little off'), h('div', { class: 'scroll' }, h('table', { class: 'maybe' }, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Return'), gs.map((g) => h('th', { scope: 'col' }, `${fixed(g * 100, 1)}% growth`)))),
        h('tbody', {}, rs.map((d) => h('tr', {}, h('th', { scope: 'row' }, `${fixed(d * 100, 1)}%`), gs.map((g) => { const x = dcf({ ...inputs, growth: g, discount: d }).perShare; return h('td', { class: g === inputs.growth && d === inputs.discount ? 'on' : '' }, x == null ? '–' : money(Math.max(0, x))); })))))));
    };
    const form = h('form', { class: 'stack-y', onsubmit: (e) => e.preventDefault(), oninput: () => paint() }, start.box, growth.box, discount.box, longRun.box, h('div', {}, h('button', { type: 'button', class: 'btn alt sm', onclick: () => { reset(); paint(); } }, 'Reset the numbers')));
    el.replaceChildren(h('div', { class: 'two' }, h('div', { class: 'stack-y', style: 'gap:22px' }, out), form), h('div', { class: 'two', style: 'margin-top:36px' }, h('div', {}, h('h3', {}, 'Cash flow by year'), flowKey, flowBox), growPart), h('div', { style: 'margin-top:28px' }, grid),
      h('details', {}, h('summary', {}, 'Show the cash flow as a table'), byYear),
      h('p', { class: 'soft small', style: 'margin:10px 0 0' }, `This is a rough estimate that swings a lot with the guesses, not a price target.${v.sharesChecked ? '' : ' The share count could not be double-checked this time.'} Source: ${meta.demo ? 'sample data' : 'Yahoo Finance'}.`));
    reset(); paint();
  }, (e) => el.replaceChildren(h('p', { class: 'soft' }, e.message)));
  return { el, refresh: () => paint() };
}

const DAYS = { '1M': 31, '6M': 183, '1Y': 366 }, YEARS = { '5Y': 5, '10Y': 10, '20Y': 20 };
const PERIOD = { '1D': 'today', '5D': 'over five days', '1M': 'over one month', '6M': 'over six months', '1Y': 'over one year', '5Y': 'over five years', '10Y': 'over ten years', '20Y': 'over 20 years' };
async function stockView(root, alive, symbol) {
  const q0 = await get(`/api/quote/${enc(symbol)}`);
  const [pf, daily, bench] = await Promise.all([get('/api/portfolio'), get(`/api/history/${enc(symbol)}?range=2Y`).then((x) => x.points), get(`/api/history/${meta.benchmark}?range=2Y`).then((x) => x.points).catch(() => [])]);
  if (!alive()) return null;
  let q = q0, account = pf, range = '6M', kind = 'line';
  const on = { sma20: true, sma50: true, bands: false, trades: true };
  const closes = daily.map((p) => p.c);
  const studies = { sma20: ind.sma(closes, 20), sma50: ind.sma(closes, 50), bands: ind.bollinger(closes), rsi: ind.rsi(closes), macd: ind.macd(closes) };
  const money = (v) => price(v, q.currency), axis = q.currency === 'USD' ? axisUsd : (v) => String(+v.toFixed(2));

  // Headline
  const head = h('div'), own = h('div'), watchBtn = h('button', { class: 'btn alt sm star', type: 'button', 'aria-label': 'Watchlist' });
  watchBtn.innerHTML = STAR;
  const paintHead = () => {
    const ch = q.prevClose ? q.price - q.prevClose : null;
    head.replaceChildren(h('div', { class: 'who', style: 'margin-bottom:18px' }, badge(q.symbol, 'lg'), h('div', {}, h('h1', { style: 'font-size:24px' }, q.name), h('span', { class: 'soft' }, `${q.symbol} on ${q.exchange}`))),
      h('div', { class: 'big' }, money(q.price)), h('p', { style: 'margin:6px 0 0' }, ch != null && h('span', { class: tint(ch), style: 'font-weight:600' }, `${arrow(ch)}${money(Math.abs(ch))} (${pct(q.price / q.prevClose - 1)})`), h('span', { class: 'soft' }, ch != null ? ' today' : '')),
      h('p', { class: 'soft small', style: 'margin:2px 0 0' }, q.open ? `Market open. Price from ${dTime(q.time)}.` : `Market closed. Last price from ${dBoth(q.time)}.`));
    const watching = account.watch.some((w) => w.symbol === symbol);
    watchBtn.title = watching ? 'Remove from watchlist' : 'Add to watchlist';
    watchBtn.setAttribute('aria-pressed', watching);
    watchBtn.onclick = async () => { try { await post('/api/watch', { symbol, on: !watching }); account = await get('/api/portfolio'); paintHead(); } catch (e) { toast(e.message); } };
  };

  // Trade ticket
  let side = 'buy', unit = 'dollars';
  const mine = () => account.holdings.find((x) => x.symbol === symbol);
  const amount = h('input', { id: 'qty', type: 'number', min: 0, step: 'any', inputmode: 'decimal', placeholder: '0' }), qlabel = h('label', { for: 'qty' }), est = h('p', { style: 'margin:0' }), terr = errorLine();
  const go = h('button', { class: 'btn' }), all = h('button', { class: 'btn alt', type: 'button' });
  const paintTicket = () => {
    const v = Number(amount.value), m = mine();
    qlabel.textContent = unit === 'dollars' ? 'Amount in dollars' : 'Number of shares';
    est.textContent = v > 0 ? (unit === 'dollars' ? `About ${num(Math.floor((v / q.price) * 1e4) / 1e4)} shares` : `About ${usd.format(v * q.price)}`) : `${cents(account.cash)} cash to spend`;
    go.textContent = `${side === 'buy' ? 'Buy' : 'Sell'} ${symbol}`;
    all.hidden = side === 'buy' ? account.cash < 1 : !m; all.textContent = side === 'buy' ? 'Use all my cash' : 'Sell all of it';
    own.replaceChildren(m ? facts([['You own', `${num(m.shares)} shares`], ['Worth', cents(m.value)], ['Average paid', usd.format(m.cost / 100 / m.shares)], ['Gain or loss', `${arrow(m.gain)}${signed(m.gain)}`, tint(m.gain)]], 'list') : h('p', { class: 'soft', style: 'margin:0' }, `You don't own any ${symbol} yet.`));
  };
  const place = async (order) => {
    const r = await post('/api/trade', { symbol, side, ...order });
    account = r.portfolio; amount.value = ''; paintTicket(); paintMain();
    toast(`${side === 'buy' ? 'Bought' : 'Sold'} ${num(r.trade.shares)} ${symbol} at ${usd.format(r.trade.price)} for ${cents(r.trade.amount)}.`);
  };
  amount.addEventListener('input', paintTicket);
  all.addEventListener('click', async () => { terr.textContent = ''; all.disabled = true; try { await place(side === 'buy' ? { dollars: account.cash / 100 } : { all: true }); } catch (e) { terr.textContent = e.message; } finally { all.disabled = false; } });
  const tradable = q.currency === 'USD' && ['EQUITY', 'ETF'].includes(q.type);
  const ticket = h('form', { class: 'ticket card stack-y' }, h('h2', { style: 'margin:0' }, 'Trade'), tradable ? [
    choices([['buy', 'Buy'], ['sell', 'Sell']], side, (v) => { side = v; terr.textContent = ''; paintTicket(); }, 'Buy or sell'),
    choices([['dollars', 'In dollars'], ['shares', 'In shares']], unit, (v) => { unit = v; amount.value = ''; paintTicket(); }, 'Trade in dollars or shares'),
    h('div', {}, qlabel, amount), est, terr, go, all, own, h('p', { class: 'soft', style: 'font-size:14px;margin:0' }, 'Trades fill at the latest price, even when the market is closed. No fees.'),
    h('a', { class: 'btn alt', href: optionsLink(symbol), style: 'text-align:center;text-decoration:none' }, 'Puts and calls')]
    : h('p', { style: 'margin:0' }, q.currency !== 'USD' ? `This is priced in ${q.currency}. Only stocks priced in US dollars can be traded here.` : 'This is not a stock or ETF, so it can only be viewed.'));
  submit(ticket, terr, () => { if (!(Number(amount.value) > 0)) throw new Error('Enter how much first.'); return place({ [unit]: Number(amount.value) }); });

  // Main chart
  const main = h('div'), msg = h('p', { class: 'soft', style: 'margin:8px 0 0;font-size:15px' }), toggles = h('div', { class: 'chips' }), rowsBox = h('div'), rsiBox = h('div'), macdBox = h('div'), lower = h('div', { class: 'stack-y', style: 'margin-top:24px' });
  const extra = {};
  const view = () => {
    if (!DAYS[range]) return { points: extra[range] ?? [], from: 0, daily: false };
    const start = daily.at(-1).t - DAYS[range] * 86_400_000, from = daily.findIndex((p) => p.t >= start);
    return { points: daily.slice(from), from, daily: true };
  };
  function paintMain() {
    const v = view(), cut = (a) => a.slice(v.from), pts = v.points;
    if (pts.length < 2) { main.replaceChildren(h('p', { class: 'empty soft' }, 'There are no prices for this period.')); return; }
    const times = pts.map((p) => p.t), series = [{ name: 'Price', color: 'var(--ink)', values: pts.map((p) => p.c), hidden: kind === 'candles' }];
    if (v.daily && on.sma20) series.push({ name: '20-day average', color: 'var(--s2)', values: cut(studies.sma20), width: 1.5 });
    if (v.daily && on.sma50) series.push({ name: '50-day average', color: 'var(--s1)', values: cut(studies.sma50), width: 1.5 });
    const marks = v.daily && on.trades ? account.trades.filter((t) => t.symbol === symbol && !t.option && t.t >= times[0] - 86_400_000).map((t) => {
      let i = times.length - 1; while (i > 0 && times[i] > t.t) i--; return { i, side: t.side };
    }).filter((m, i, a) => a.findIndex((x) => x.i === m.i && x.side === m.side) === i).slice(0, 12) : [];
    const change = pts.at(-1).c / (range === '1D' && q.prevClose ? q.prevClose : pts[0].c) - 1;
    // A younger stock's line starts later than the period does.
    const late = YEARS[range] && times[0] > Date.now() - YEARS[range] * 365.25 * 86_400_000 + 45 * 86_400_000;
    title.textContent = `${change >= 0 ? 'Up' : 'Down'} ${plainPct(Math.abs(change))} ${late ? `since ${dYear(times[0])}, where its prices start` : PERIOD[range]}`;
    why.set(`Why is it ${change >= 0 ? 'up' : 'down'}?`, [symbol], range);
    const xfmt = range === '1D' ? dTime : YEARS[range] || range === '1Y' ? dYear : dMonth;
    chart(main, { label: `${q.name} price`, times, series, height: 360, fill: kind === 'line', candles: kind === 'candles' ? pts : null, marks, fmt: axis, tipfmt: money, when: range === '1D' || range === '5D' ? dBoth : dFull, xfmt,
      area: v.daily && on.bands ? { hi: cut(studies.bands.hi), lo: cut(studies.bands.lo) } : null });
    toggles.hidden = lower.hidden = !v.daily;
    msg.textContent = v.daily ? '' : 'Averages and momentum need daily prices. Choose 1M, 6M or 1Y to see them.';
    if (v.daily) {
      const base = { times, when: dFull, xfmt };
      chart(rsiBox, { ...base, label: 'RSI', height: 130, range: [0, 100], guides: [30, 50, 70], fmt: (x) => x.toFixed(0), series: [{ name: 'RSI', color: 'var(--s1)', values: cut(studies.rsi) }] });
      chart(macdBox, { ...base, label: 'MACD', height: 140, fmt: (x) => String(+x.toFixed(2)), series: [{ name: 'MACD', color: 'var(--s1)', values: cut(studies.macd.line) }, { name: 'Signal', color: 'var(--s2)', values: cut(studies.macd.signal) }], bars: { name: 'Gap', values: cut(studies.macd.hist) } });
    }
    rowsBox.replaceChildren(table(['Date', 'Open', 'High', 'Low', 'Close', 'Volume'], pts.slice(-30).reverse().map((p) => [(range === '1D' || range === '5D' ? dBoth : dFull)(p.t), money(p.o), money(p.h), money(p.l), money(p.c), compact(p.v)])));
  }
  const title = h('p', { class: 'soft', style: 'margin:0' }), why = whyBox();
  const setRange = async (r) => {
    range = r;
    if (!DAYS[r] && !extra[r]) {
      main.classList.add('busy');
      try { extra[r] = (await get(`/api/history/${enc(symbol)}?range=${r}`)).points; } catch (e) { toast(e.message); } finally { main.classList.remove('busy'); }
    }
    if (alive() && range === r) paintMain();
  };
  for (const [k, text, cls] of [['sma20', '20-day average', 'k2'], ['sma50', '50-day average', 'k3'], ['bands', 'Bollinger bands', ''], ['trades', 'My trades', '']]) {
    const box = h('input', { type: 'checkbox', class: cls, onchange: () => { on[k] = box.checked; paintMain(); } }); box.checked = on[k]; toggles.append(h('label', {}, box, text));
  }
  lower.append(h('div', {}, h('h3', {}, 'Momentum (RSI)'), h('p', { class: 'soft', style: 'margin:4px 0' }, 'Over 70 means it has climbed fast lately, under 30 means it has dropped fast.'), rsiBox),
    h('div', {}, h('h3', {}, 'Trend (MACD)'), h('ul', { class: 'key', style: 'margin:6px 0 0' }, h('li', {}, h('i', { style: 'background:var(--s1)' }), 'MACD'), h('li', {}, h('i', { style: 'background:var(--s2)' }), 'Signal'), h('li', {}, h('i', { style: 'background:var(--soft);height:12px' }), 'Gap between them')), macdBox));

  // Analysis
  const year = daily.slice(-253), yc = year.map((p) => p.c), al = bench.length ? ind.alignDays([year, bench]) : null;
  const vol = ind.volatility(yc), b = al && symbol !== meta.benchmark ? ind.beta(al.closes[0], al.closes[1]) : null;
  const last = closes.at(-1), at = (a) => a.at(-1), R = at(studies.rsi), s20 = at(studies.sma20), s50 = at(studies.sma50), s200 = at(ind.sma(closes, 200)), ml = at(studies.macd.line), ms = at(studies.macd.signal);
  const signals = [];
  if (R != null) signals.push([`RSI is ${R.toFixed(0)}`, R > 70 ? 'It has risen quickly. Traders call this overbought, and a pause or dip is common but not certain.' : R < 30 ? 'It has fallen quickly. Traders call this oversold, and a bounce is common but not certain.' : 'That is in the middle, neither stretched up nor down.']);
  if (s50 != null) signals.push([`Price is ${plainPct(Math.abs(last / s50 - 1))} ${last >= s50 ? 'above' : 'below'} its 50-day average`, last >= s50 ? 'The last few months lean upward.' : 'The last few months lean downward.']);
  if (s200 != null) signals.push([`The 50-day average is ${s50 >= s200 ? 'above' : 'below'} the 200-day average`, s50 >= s200 ? 'The longer trend is up.' : 'The longer trend is down.']);
  if (ms != null) signals.push([`MACD is ${ml >= ms ? 'above' : 'below'} its signal line`, ml >= ms ? 'Momentum is building.' : 'Momentum is fading.']);
  if (b != null) signals.push([`Beta is ${b.toFixed(2)}`, `When the market moved 1%, this moved about ${Math.abs(b).toFixed(1)}% ${b < 0 ? 'the other way' : 'the same way'} on average over the past year.`]);
  const statBox = h('div', {}, h('p', { class: 'soft' }, 'Loading company figures…')), newsBox = h('div', {}, h('p', { class: 'soft' }, 'Gathering headlines…'));

  const worth = q.type === 'EQUITY' ? valueBox(symbol, () => q) : null;
  root.replaceChildren(...[
    h('section', { class: 'band' }, h('div', { class: 'split' }, h('div', {},
      h('div', { class: 'row between', style: 'align-items:start;margin-bottom:26px' }, head, h('div', { class: 'row', style: 'gap:10px' }, watchBtn, h('a', { class: 'btn alt sm', href: `#compare-${enc(symbol)}`, style: 'text-decoration:none' }, 'Compare'))),
      main, msg, h('div', { class: 'row between', style: 'margin:14px 0' }, choices([['1D', '1D'], ['5D', '5D'], ['1M', '1M'], ['6M', '6M'], ['1Y', '1Y'], ['5Y', '5Y'], ['10Y', '10Y'], ['20Y', '20Y']], range, setRange, 'Time range'), choices([['line', 'Line'], ['candles', 'Candles']], kind, (v) => { kind = v; paintMain(); }, 'Chart style')),
      title, why.el, h('div', { style: 'margin-top:14px' }, toggles),
      h('div', { style: 'margin-top:28px' }, facts([['Today’s range', `${money(q.dayLow)} – ${money(q.dayHigh)}`], ['52-week range', `${money(q.yearLow)} – ${money(q.yearHigh)}`], ['Volume today', compact(q.volume)], ['Yearly volatility', plainPct(vol)]])),
      lower, h('details', {}, h('summary', {}, 'Show the latest prices as a table'), rowsBox)), ticket)),
    h('section', { class: 'band wash' }, h('div', { class: 'two' }, h('div', {}, h('h2', {}, 'Technical signals'), h('ul', { class: 'read' }, signals.map(([t, d]) => h('li', {}, h('b', {}, t), d))), h('p', { class: 'soft', style: 'font-size:15px;margin-top:10px' }, 'These describe the past. They do not predict what comes next.')),
      h('div', {}, h('h2', {}, 'Risk and fundamentals'), facts([['Past year', pct(yc.at(-1) / yc[0] - 1, 1), tint(yc.at(-1) - yc[0])], ['Worst drop in the year', plainPct(ind.maxDrawdown(yc))]]), h('div', { style: 'height:14px' }), statBox))),
    worth && h('section', { class: 'band' }, h('div', {}, h('h2', {}, 'What it could be worth'), h('p', { class: 'soft', style: 'margin-bottom:20px' }, 'Discounted cash flow (DCF) adds up the cash a company could make in the future, counted at what it is worth today. Change the numbers to test your own view.'), worth.el)),
    h('section', { class: worth ? 'band wash' : 'band' }, h('div', {}, h('h2', {}, 'News'), newsBox)),
  ].filter(Boolean));
  paintHead(); paintTicket(); paintMain();

  get(`/api/stats/${enc(symbol)}`).then((x) => statBox.replaceChildren(x.rows.length ? facts(x.rows) : h('p', { class: 'soft' }, 'No company figures were found.'), h('p', { class: 'soft', style: 'font-size:14px;margin-top:10px' }, `Source: ${x.source}`)), (e) => statBox.replaceChildren(h('p', { class: 'soft' }, `Company figures are not available. ${e.message}`)));
  get(`/api/news/${enc(symbol)}`).then((n) => {
    let only = n.items.some((x) => x.about), mood = 'all', shown = 12;
    const list = h('ul', { class: 'news' }), more = h('button', { class: 'btn alt', type: 'button', onclick: () => { shown += 12; paint(); } }, 'Show more');
    const paint = () => {
      const items = n.items.filter((x) => (!only || x.about) && (mood === 'all' || x.tone === mood));
      list.replaceChildren(...items.slice(0, shown).map((x) => h('li', {}, x.url ? h('a', { href: x.url, target: '_blank', rel: 'noopener noreferrer' }, x.title) : h('b', {}, x.title),
        x.summary && h('p', {}, x.summary.length >= 280 ? `${x.summary}…` : x.summary), h('p', { class: 'soft' }, [x.source, ago(x.time), x.tone !== 'neutral' && `sounds ${x.tone}`].filter(Boolean).join(', ')))));
      if (!items.length) list.replaceChildren(h('li', { class: 'soft' }, 'No headlines match.'));
      more.hidden = items.length <= shown;
    };
    const count = (t) => n.items.filter((x) => x.about && x.tone === t).length;
    newsBox.replaceChildren(h('p', {}, `Of the headlines that name the company, ${count('positive')} sound positive and ${count('negative')} sound negative. This is a guess from the words used.`),
      h('div', { class: 'row', style: 'margin-bottom:16px' }, choices([[true, 'Names the company'], [false, 'All related news']], only, (v) => { only = v; paint(); }, 'Which headlines'), choices([['all', 'Any tone'], ['positive', 'Positive'], ['negative', 'Negative']], mood, (v) => { mood = v; paint(); }, 'Tone')),
      n.failed.length ? h('p', { class: 'soft' }, `Could not load ${n.failed.join(' or ')} this time.`) : '', list, more);
    paint();
  }, (e) => newsBox.replaceChildren(h('p', { class: 'soft' }, `News is not available. ${e.message}`)));

  return async () => { const fresh = await get(`/api/quote/${enc(symbol)}`); if (!alive()) return; q = fresh; paintHead(); paintTicket(); worth?.refresh(); };
}

// ---- puts and calls ----
const daysTo = (d) => Math.round((Date.parse(`${d}T12:00Z`) - Date.parse(`${new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(Date.now())}T12:00Z`)) / 86_400_000);
const expiresIn = (d) => { const n = daysTo(d); return n < 0 ? `Expired ${dExpiry(d)}` : n === 0 ? 'Expires today' : `Expires ${dExpiry(d)} (${n} ${n === 1 ? 'day' : 'days'})`; };
async function optionsView(root, alive, arg) {
  const [symbol, startId] = arg.split('/');
  let [q, account] = await Promise.all([get(`/api/quote/${enc(symbol)}`), get('/api/portfolio')]);
  if (!alive()) return null;
  const held = (id) => account.options.find((x) => x.id === id), first = held(startId);
  let type = first?.type ?? 'call', side = first ? 'sell' : 'buy', picked = first?.strike ?? null, everything = false, turn = 0, chain;
  const load = (expiry) => get(`/api/options/${enc(symbol)}${expiry ? `?expiry=${expiry}` : ''}`);
  chain = await load(first?.expiry);
  if (!alive()) return null;

  const SHOWN = 8; // strikes on each side of the stock's price
  const head = h('div'), says = h('p', { class: 'soft', style: 'margin:0' }), list = h('div'), more = h('button', { class: 'btn alt sm', type: 'button', onclick: () => { everything = !everything; paintList(); } });
  const dates = h('select', { id: 'exp', onchange: () => setExpiry(dates.value) }), err = errorLine();
  const contract = () => chain.rows.find((r) => r.strike === picked)?.[type] ?? null;
  // What one share's worth of the contract is worth if the stock ends at a given price.
  const endsAt = (c, stock) => Math.max(0, c.type === 'call' ? stock - c.strike : c.strike - stock);
  const breakEven = (c) => (c.type === 'call' ? c.strike + c.ask : c.strike - c.ask);

  const paintHead = () => head.replaceChildren(h('div', { class: 'who' }, badge(q.symbol, 'lg'), h('div', {}, h('h1', { style: 'font-size:24px' }, `${q.symbol} puts and calls`), h('span', { class: 'soft' }, h('a', { href: link(symbol) }, q.name), ` is at ${price(q.price)}`))));
  const paintDates = () => { dates.replaceChildren(...chain.expiries.map((d) => h('option', { value: d }, `${dExpiry(d)} (${daysTo(d)} ${daysTo(d) === 1 ? 'day' : 'days'})`))); dates.value = chain.expiry; };
  function paintList() {
    says.textContent = type === 'call' ? `A call gains value when ${symbol} goes up. It is the right to buy 100 shares at the strike price.` : `A put gains value when ${symbol} goes down. It is the right to sell 100 shares at the strike price.`;
    const rows = chain.rows.filter((r) => r[type]), above = rows.findIndex((r) => r.strike >= q.price), mid = above < 0 ? rows.length : above;
    const shown = everything ? rows : rows.filter((r, i) => (i >= mid - SHOWN && i < mid + SHOWN) || r.strike === picked);
    const body = h('tbody'); let marked = false;
    const mark = () => { marked = true; body.append(h('tr', { class: 'now' }, h('td', { colspan: 5 }, `${symbol} is at ${price(q.price)}`))); };
    for (const r of shown) {
      const c = r[type];
      if (!marked && r.strike >= q.price) mark();
      body.append(h('tr', { class: r.strike === picked ? 'on' : '', onclick: () => pick(r.strike) },
        h('td', {}, h('button', { type: 'button', 'aria-pressed': String(r.strike === picked), 'aria-label': `${price(r.strike)} ${type}` }, price(r.strike)), held(c.id) && h('small', {}, 'You own this')),
        h('td', {}, c.ask > 0 ? usd.format(c.ask * 100) : '–'), h('td', {}, c.bid > 0 ? usd.format(c.bid * 100) : '–'), h('td', { class: 'xs' }, c.ask > 0 ? price(breakEven(c)) : '–'), h('td', { class: 'xs' }, c.chance < 0.001 ? 'Under 0.1%' : plainPct(c.chance))));
    }
    if (!marked) mark();
    list.replaceChildren(rows.length ? h('div', { class: 'scroll' }, h('table', { class: 'chain' }, h('thead', {}, h('tr', {}, [['Strike price'], ['Buy one for'], ['Sell one for'], ['Breaks even at', 'xs'], ['Chance it pays out', 'xs']].map(([t, c]) => h('th', { scope: 'col', class: c }, t)))), body)) : h('p', { class: 'soft' }, `There are no ${type}s for this date.`));
    more.hidden = rows.length <= shown.length && !everything; more.textContent = everything ? 'Show fewer strikes' : `Show all ${rows.length} strikes`;
  }

  // Trade ticket
  const ticket = h('form', { class: 'ticket card stack-y' }), count = h('input', { id: 'cts', type: 'number', min: 1, step: 1, inputmode: 'numeric', value: 1 }), terr = errorLine(), out = h('div', { class: 'stack-y' });
  const go = h('button', { class: 'btn' }), all = h('button', { class: 'btn alt', type: 'button' }, 'Sell all of them'), title = h('h2', { style: 'margin:0', tabindex: -1 });
  const sides = choices([['buy', 'Buy'], ['sell', 'Sell']], side, (v) => { side = v; terr.textContent = ''; paintTicket(); }, 'Buy or sell');
  const setSide = (v) => { side = v; [...sides.children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === v)); };
  const blank = h('p', { class: 'soft', style: 'margin:0' }), order = h('div', { class: 'stack-y' }, sides, h('div', {}, h('label', { for: 'cts' }, 'Number of contracts'), count), out, terr, go, all);
  ticket.append(title, blank, order, h('p', { class: 'soft small', style: 'margin:0' }, `One contract covers 100 shares. Contracts you still own when they expire are paid out in cash for what they are worth. No fees.`));
  function paintTicket() {
    const c = contract(), mine = c && held(c.id);
    order.hidden = !c; blank.hidden = Boolean(c);
    title.textContent = c ? `${symbol} $${num(c.strike)} ${c.type}` : 'Trade';
    if (!c) { blank.textContent = 'Pick a strike price from the list to see what it costs and what it could earn.'; return; }
    const n = Number(count.value), ok = Number.isInteger(n) && n > 0, unit = side === 'buy' ? c.ask : c.bid;
    go.textContent = `${side === 'buy' ? 'Buy' : 'Sell'} ${ok ? contracts(n) : 'contracts'}`; go.disabled = !(unit > 0) || (side === 'sell' && !mine);
    all.hidden = side === 'buy' || !mine || !(unit > 0);
    const total = ok ? unit * 100 * n : null, rows = [];
    if (side === 'buy') rows.push(['You pay', price(total)], ['Most you can lose', price(total)], ['Breaks even at', price(breakEven(c))], ['Chance it pays out', plainPct(c.chance)], ['Cash you have', cents(account.cash)]);
    else rows.push(['You get', price(total)]);
    if (mine) rows.push(['You own', contracts(mine.contracts)], ['Worth now', cents(mine.value)], ['Gain or loss', `${arrow(mine.gain)}${signed(mine.gain)}`, tint(mine.gain)]);
    const steps = [-0.2, -0.1, 0, 0.1, 0.2];
    out.replaceChildren(...[h('p', { class: 'soft', style: 'margin:0' }, `${expiresIn(c.expiry)}.`),
      unit > 0 ? facts(rows, 'list') : h('p', { style: 'margin:0' }, side === 'buy' ? 'Nobody is selling this contract right now.' : 'Nobody is buying this contract right now.'),
      side === 'sell' && !mine && h('p', { style: 'margin:0' }, 'You don\'t own this contract. Only contracts you own can be sold.'),
      side === 'buy' && unit > 0 && ok && h('div', {}, h('h3', {}, 'If you keep it until it expires'), facts(steps.map((s) => { const stock = q.price * (1 + s), won = endsAt(c, stock) * 100 * n - total; return [`${symbol} ends at ${price(stock)}`, `${won > 0 ? '+' : ''}${usd.format(won)}`, tint(won)]; }), 'list'))].filter(Boolean));
  }
  const pick = (strike) => {
    if (picked !== strike) { picked = strike; terr.textContent = ''; count.value = 1; if (!held(contract()?.id)) setSide('buy'); }
    paintList(); paintTicket();
    if (matchMedia('(max-width:1000px)').matches) { ticket.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'start' }); title.focus({ preventScroll: true }); }
  };
  const setExpiry = async (d) => {
    const mine = ++turn; err.textContent = ''; list.classList.add('busy');
    try { const next = await load(d); if (!alive() || mine !== turn) return; chain = next; if (!contract()) picked = null; paintDates(); paintList(); paintTicket(); } catch (e) { if (mine === turn) { err.textContent = e.message; dates.value = chain.expiry; } } finally { if (mine === turn) list.classList.remove('busy'); }
  };
  const place = async (what) => {
    const { trade: t, portfolio } = await post('/api/trade-option', { symbol, id: contract().id, side, ...what });
    account = portfolio; count.value = 1; if (!held(t.option.id)) setSide('buy');
    paintList(); paintTicket(); paintOwn();
    toast(`${t.side === 'buy' ? 'Bought' : 'Sold'} ${contracts(t.contracts)} of ${symbol} ${contractName(t.option)} for ${cents(t.amount)}.`);
  };
  count.addEventListener('input', paintTicket);
  submit(ticket, terr, async () => { const n = Number(count.value); if (!Number.isInteger(n) || n < 1) throw new Error('Enter a whole number of contracts.'); await place({ contracts: n }); });
  all.addEventListener('click', async () => { terr.textContent = ''; all.disabled = true; try { await place({ all: true }); } catch (e) { terr.textContent = e.message; } finally { all.disabled = false; } });

  const own = h('div');
  const paintOwn = () => {
    const mine = account.options.filter((x) => x.symbol === symbol);
    own.replaceChildren(mine.length ? h('div', {}, h('h2', {}, 'Yours'), h('div', { class: 'chips' }, mine.map((x) => h('button', { type: 'button', onclick: async () => { if (x.expiry !== chain.expiry) await setExpiry(x.expiry); type = x.type; [...kinds.children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === type)); setSide('sell'); pick(x.strike); } }, `${num(x.contracts)} × ${contractName(x)}`, h('span', { class: tint(x.gain) }, signed(x.gain)))))) : '');
  };
  const kinds = choices([['call', 'Calls'], ['put', 'Puts']], type, (v) => { type = v; terr.textContent = ''; if (!held(contract()?.id)) setSide('buy'); paintList(); paintTicket(); }, 'Calls or puts');
  root.replaceChildren(h('section', { class: 'band' }, h('div', { class: 'split' }, h('div', { class: 'stack-y', style: 'gap:22px' }, head, own,
    h('div', { class: 'row between', style: 'align-items:end' }, kinds, h('div', { style: 'flex:0 1 230px' }, h('label', { for: 'exp' }, 'Expires'), dates)), says, err, list, h('div', {}, more), h('p', { class: 'soft small' }, `These prices are estimates, worked out from ${symbol}'s price and how much it has moved in the past year. Real ones can differ, most of all around earnings reports.`)), ticket)));
  paintHead(); paintDates(); paintOwn(); paintList(); paintTicket();
  return async () => {
    const mine = turn, [fresh, next] = await Promise.all([get(`/api/quote/${enc(symbol)}`), load(chain.expiry)]);
    if (!alive() || mine !== turn) return;
    q = fresh; chain = next; paintHead(); paintDates();
    if (!list.contains(document.activeElement)) paintList();
    paintTicket();
  };
}

// ---- compare ----
async function compareView(root, alive, first) {
  let picks = [...new Set([first, ...meta.popular])].filter(Boolean).slice(0, 3), days = 366, turn = 0;
  if (!first) { const p = await get('/api/portfolio'); if (p.holdings.length > 1) picks = p.holdings.slice(0, 3).map((x) => x.symbol); }
  const data = {}, box = h('div'), out = h('div'), chips = h('div', { class: 'chips' }), err = errorLine(), head = h('h1');
  const input = h('input', { id: 'cmp', placeholder: 'Company or ticker', autocomplete: 'off', spellcheck: 'false', role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'cmphit' }), hits = h('ul', { id: 'cmphit', class: 'hits', role: 'listbox', hidden: true });
  // Up to two years uses daily prices, longer uses weekly ones.
  const span = (d = days) => (d > 731 ? `${Math.round(d / 365.25)}Y` : '2Y');
  const load = async (s, r = span()) => { data[`${s} ${r}`] ??= (await get(`/api/history/${enc(s)}?range=${r}`)).points; };
  const note = h('p', { class: 'soft small', style: 'margin:0' }), why = whyBox();
  const paint = () => {
    chips.replaceChildren(...picks.map((s) => h('button', { type: 'button', 'aria-label': `Remove ${s}`, onclick: () => { if (picks.length < 2) return; picks = picks.filter((x) => x !== s); err.textContent = ''; paint(); } }, h('i', { style: `width:14px;height:3px;background:${colorOf(s)}` }), s, picks.length > 1 ? ' ×' : '')));
    const cut = Date.now() - days * 86_400_000, weekly = days > 731, lists = picks.map((s) => data[`${s} ${span()}`].filter((p) => weekly || p.t >= cut)), a = ind.alignDays(lists, weekly ? ind.weekKey : ind.dayKey);
    note.textContent = '';
    if (a.times.length < 2) { head.textContent = 'Compare stocks'; box.replaceChildren(h('p', { class: 'soft empty' }, 'These stocks have no days in common.')); out.replaceChildren(); return; }
    const youngest = lists.reduce((n, l, i) => (l[0].t > lists[n][0].t ? i : n), 0);
    note.textContent = [weekly && a.times[0] > cut + 45 * 86_400_000 && `${picks[youngest]} prices only go back to ${dYear(a.times[0])}, so ${picks.length > 1 ? 'every line starts' : 'the line starts'} there.`, weekly && 'Dividends are left out.'].filter(Boolean).join(' ');
    why.set(picks.length > 1 ? 'Why the difference?' : 'Explain this move', picks, { 92: '3M', 183: '6M', 366: '1Y', 731: '2Y' }[days] ?? span());
    const total = a.closes.map((c) => c.at(-1) / c[0] - 1), best = total.indexOf(Math.max(...total));
    head.textContent = picks.length > 1 ? `${picks[best]} did best, ${total[best] >= 0 ? 'up' : 'down'} ${plainPct(Math.abs(total[best]))}` : `${picks[0]} is ${total[0] >= 0 ? 'up' : 'down'} ${plainPct(Math.abs(total[0]))}`;
    chart(box, { label: 'Change since the start of the period', times: a.times, height: 380, ends: true, fmt: (v) => `${v > 0 ? '+' : ''}${(+(v * 100).toFixed(1)).toLocaleString('en-US')}%`, when: dFull, xfmt: days > 200 ? dYear : dMonth, series: picks.map((s, i) => ({ name: s, color: colorOf(s), values: a.closes[i].map((c) => c / a.closes[i][0] - 1) })) });
    out.replaceChildren(h('h2', {}, 'Side by side'), table(['Stock', 'Change', 'Yearly volatility', 'Worst drop', 'Return per unit of risk'], picks.map((s, i) => { const v = ind.volatility(a.closes[i], weekly ? 52 : 252), yearly = (1 + total[i]) ** (365 / Math.max(30, (a.times.at(-1) - a.times[0]) / 86_400_000)) - 1; return [h('a', { href: link(s) }, s), h('span', { class: tint(total[i]) }, pct(total[i], 1)), plainPct(v), plainPct(ind.maxDrawdown(a.closes[i])), v ? (yearly / v).toFixed(2) : '–']; })),
      ...(picks.length > 1 ? [h('h2', { style: 'margin-top:36px' }, 'Do they move together?'), h('p', {}, `1 means they rise and fall in the same ${weekly ? 'weeks' : 'days'}, 0 means no link. Low numbers spread your risk better.`),
        table(['', ...picks], picks.map((s, i) => [h('b', {}, s), ...picks.map((_, j) => (i === j ? '–' : (ind.correlation(a.closes[i], a.closes[j]) ?? NaN).toFixed(2).replace('NaN', '–')))]), '')] : []));
  };
  // A stock keeps its colour while it is on the chart.
  const slots = {};
  const colorOf = (s) => { for (const k in slots) if (!picks.includes(k)) delete slots[k]; slots[s] ??= [0, 1, 2, 3].find((i) => !Object.values(slots).includes(i)); return seriesColors[slots[s]]; };
  const form = h('form', { class: 'row', style: 'align-items:end;flex:1 1 320px' }, h('div', { style: 'flex:0 1 260px;position:relative' }, h('label', { for: 'cmp' }, 'Add a stock (up to 4)'), input, hits), h('button', { class: 'btn' }, 'Add'));
  const add = async (s) => {
    err.textContent = ''; box.classList.add('busy');
    try {
      if (picks.includes(s)) throw new Error(`${s} is already on the chart.`);
      if (picks.length > 3) throw new Error('Remove one first. Four is the most that stays readable.');
      const r = span(); await load(s, r); if (data[`${s} ${r}`].length < 2) { delete data[`${s} ${r}`]; throw new Error(`There are not enough prices for ${s}.`); }
      await Promise.all([...picks, s].map((x) => load(x))); // the range may have changed meanwhile
      if (picks.includes(s) || picks.length > 3) return;
      picks = [...picks, s]; input.value = ''; paint();
    } catch (e) { err.textContent = e.message; } finally { box.classList.remove('busy'); }
  };
  suggest(input, hits, form, add, (message) => { err.textContent = message; });
  const setDays = async (v) => {
    err.textContent = ''; const mine = ++turn; box.classList.add('busy');
    try {
      let ready; // a stock may be added while the prices load
      do { ready = picks; await Promise.all(ready.map((s) => load(s, span(v)))); } while (ready !== picks);
      if (alive() && mine === turn) { days = v; paint(); }
    } catch (e) { if (mine === turn) err.textContent = e.message; } finally { if (mine === turn) box.classList.remove('busy'); }
  };
  await Promise.all(picks.map((s) => load(s)));
  if (!alive()) return null;
  root.replaceChildren(h('section', { class: 'band' }, h('div', { class: 'stack-y' }, head, h('div', { class: 'row between', style: 'align-items:end' }, form, choices([[92, '3 months'], [183, '6 months'], [366, '1 year'], [731, '2 years'], [1826, '5 years'], [3653, '10 years'], [7305, '20 years']], days, setDays, 'Time range')), err, chips, box, note, why.el)), h('section', { class: 'band wash' }, out));
  paint();
  return null;
}

// ---- calculators ----
async function toolsView(root) {
  const day = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const calc = (title, text, fields, button, run) => {
    const err = errorLine(), out = h('div', { 'aria-live': 'polite' }), form = h('form', { class: 'stack-y' }, fields, err, h('button', { class: 'btn', style: 'justify-self:start' }, button), out);
    submit(form, err, async () => { out.replaceChildren(); out.append(...[await run()].flat()); });
    return { el: h('div', { class: 'card' }, h('h2', {}, title), h('p', { class: 'soft', style: 'min-height:6em' }, text), form), form };
  };
  const n = (id, label, value, note) => field(id, label, { type: 'number', min: 0, step: 'any', inputmode: 'decimal', value, required: true }, note);
  const val = (id) => { const v = Number($(id).value); if (!(v > 0)) throw new Error('Every number must be above zero.'); return v; };
  const answer = (big, text) => [h('div', { class: 'mid' }, big), h('p', {}, text)];

  const past = calc('What if I had bought?', 'See what an amount put into a stock on a past day would be worth now, next to the whole market.', [
    field('wi-s', 'Ticker', { value: meta.popular[2], required: true }), n('wi-a', 'Dollars invested', 1000), field('wi-d', 'Day bought', { type: 'date', required: true, value: day(Date.now() - 365 * 86_400_000), min: day(Date.now() - 1825 * 86_400_000), max: day(Date.now() - 86_400_000) }, 'Up to five years back. Dividends are left out.')], 'Calculate', async () => {
    const s = $('wi-s').value.trim().toUpperCase(), dollars = val('wi-a'), [y, m, d] = $('wi-d').value.split('-').map(Number), t = new Date(y, m - 1, d).getTime();
    const growth = async (sym) => {
      const recent = (await get(`/api/history/${enc(sym)}?range=2Y`)).points, pts = t >= recent[0].t ? recent : (await get(`/api/history/${enc(sym)}?range=5Y`)).points;
      const i = pts.findIndex((p) => p.t >= t);
      if (i < 0 || (i === 0 && pts[0].t - t > 10 * 86_400_000)) throw new Error(`${sym} has no prices that far back.`);
      return { x: recent.at(-1).c / pts[i].c, p: pts[i] };
    };
    const [a, m2] = await Promise.all([growth(s), growth(meta.benchmark)]);
    return answer(usd.format(dollars * a.x), `${s} changed ${pct(a.x - 1, 1)} from its ${dFull(a.p.t)} price of ${usd.format(a.p.c)}. The same money in ${meta.benchmark}, a fund that follows the market, would be ${usd.format(dollars * m2.x)}.`);
  });
  const size = calc('How many shares should I buy?', 'Decide the most you are willing to lose, and get the number of shares that keeps you to it.', [
    n('ps-a', 'Money in your account', 10000), n('ps-r', 'Most you would lose, in percent', 1), n('ps-e', 'Price you buy at', 100), n('ps-x', 'Price where you would give up and sell', 92)], 'Calculate', () => {
    const acct = val('ps-a'), risk = val('ps-r'), buy = val('ps-e'), stop = val('ps-x');
    if (stop >= buy) throw new Error('The sell price must be below the buy price.');
    if (risk > 100) throw new Error('You can lose at most 100%.');
    const byRisk = Math.floor((acct * risk) / 100 / (buy - stop)), byCash = Math.floor(acct / buy), k = Math.min(byRisk, byCash);
    return answer(`${k.toLocaleString('en-US')} shares`, `They cost ${usd.format(k * buy)}. If the price falls to ${usd.format(stop)}, you lose ${usd.format(k * (buy - stop))}.${byCash < byRisk ? ' Your cash is the limit here, not the risk.' : ''}`);
  });
  const avg = calc('What if I buy more?', 'Find your new average price after adding shares, and how far the price must move for you to break even.', [
    n('av-n', 'Shares you own', 10), n('av-p', 'Average price you paid', 120), n('av-m', 'Shares you would add', 10), n('av-q', 'Price now', 95)], 'Calculate', () => {
    const a = val('av-n'), p = val('av-p'), m = val('av-m'), q = val('av-q'), mean = (a * p + m * q) / (a + m);
    return answer(usd.format(mean), `That is your average for ${num(a + m)} shares. The price ${q < mean ? `must rise ${plainPct(mean / q - 1)} to break even, instead of ${plainPct(Math.max(0, p / q - 1))} without buying more.` : 'is already above it, so you are ahead.'}`);
  });
  root.replaceChildren(h('section', { class: 'band' }, h('div', { class: 'stack-y', style: 'gap:28px' }, h('h1', {}, 'Calculators'), h('div', { class: 'three' }, past.el, size.el, avg.el))));
  [past, size, avg].forEach((c) => c.form.requestSubmit());
  return null;
}

// ---- search ----
suggest($('q'), $('hits'), $('find'), (s) => { $('q').value = ''; location.hash = link(s); });

// ---- routing ----
let turn = 0;
async function route() {
  const mine = ++turn, alive = () => mine === turn, [, name, arg] = location.hash.match(/^#(portfolio|watchlist|stock|options|compare|tools)(?:-(.+))?$/) ?? [0, 'portfolio'];
  stopView(); stopView = () => {};
  document.querySelectorAll('nav a').forEach((a) => (a.hash === `#${name}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  const root = $('view'); root.replaceChildren(h('section', { class: 'band' }, h('p', { class: 'soft' }, 'Loading…')));
  scrollTo(0, 0);
  let symbol; try { symbol = arg && decodeURIComponent(arg).toUpperCase(); } catch { symbol = arg; }
  document.title = ['stock', 'options'].includes(name) && symbol ? `${symbol.split('/')[0]} | Paperfolio` : 'Paperfolio';
  try {
    const refresh = await (name === 'stock' && symbol ? stockView(root, alive, symbol) : name === 'options' && symbol ? optionsView(root, alive, symbol) : name === 'compare' ? compareView(root, alive, symbol) : name === 'watchlist' ? watchlistView(root, alive) : name === 'tools' ? toolsView(root) : portfolioView(root, alive));
    if (!alive() || !refresh) return;
    const timer = setInterval(() => { if (!document.hidden) Promise.resolve(refresh()).catch(() => {}); }, 30_000);
    stopView = () => clearInterval(timer);
  } catch (e) {
    if (alive() && !$('top').hidden) root.replaceChildren(h('section', { class: 'band' }, h('div', { class: 'stack-y' }, h('h1', {}, 'That did not load'), h('p', {}, e.message), h('div', { class: 'row' }, h('button', { class: 'btn', onclick: route }, 'Try again'), h('a', { href: '#portfolio' }, 'Back to my portfolio')))));
  }
}
async function start() {
  meta = await get('/api/meta');
  $('top').hidden = $('foot').hidden = false;
  $('notice').hidden = !meta.demo;
  $('notice').textContent = globalThis.PREVIEW_NOTE ?? 'Sample mode: these companies, prices and headlines are made up.';
  await route();
}
addEventListener('hashchange', () => { if (meta && !$('top').hidden) route(); });
$('out').addEventListener('click', async () => { turn++; await post('/api/logout').catch(() => {}); showSignIn(); });
try { if ((await get('/api/me')).email) await start(); else showSignIn(); } catch (e) { $('view').replaceChildren(h('section', { class: 'band' }, h('p', { class: 'err' }, e.message))); }
