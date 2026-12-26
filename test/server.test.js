import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server.js';
import { Accounts } from '../lib/accounts.js';
import { createMailer } from '../lib/mail.js';
import { FileStore, PostgresStore, update } from '../lib/store.js';
import { demoMarket } from '../public/shared/demo.js';

// Runs against a JSON file, or against Postgres when TEST_DATABASE_URL is set.
const DB = process.env.TEST_DATABASE_URL;
const newFile = () => join(mkdtempSync(join(tmpdir(), 'pf-')), 'a.json');
function openStore(t, file, now) {
  if (!DB) return new FileStore(file, now);
  const store = new PostgresStore(DB, now);
  t.after(() => store.pool.end());
  return store;
}
async function setup(t) {
  const file = newFile(), mails = [], clock = { t: Date.now() }, now = () => clock.t;
  const store = openStore(t, file, now);
  if (DB) { await store.get('user', 'x'); await store.pool.query('truncate paperfolio_items'); }
  const accounts = new Accounts(store, { hint: null, send: async (m) => { mails.push(m); } }, { now });
  const app = createApp({ market: demoMarket, accounts }).listen(0, '127.0.0.1');
  t.after(() => app.close());
  await new Promise((r) => app.once('listening', r));
  const call = async (method, path, body, cookie = '') => {
    const r = await fetch(`http://127.0.0.1:${app.address().port}${path}`, { method, headers: { cookie, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
    return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0], data: await r.json().catch(() => null) };
  };
  const post = (step, body, cookie) => call('POST', `/api/${step}`, body, cookie);
  const join1 = async (email, password = 'longenough') => {
    const { data } = await post('signup', { email, password, amount: 1000 });
    return post('verify', { id: data.id, code: mails.at(-1).code });
  };
  return { store, file, mails, clock, call, post, join1, base: `http://127.0.0.1:${app.address().port}` };
}
const wrong = (code) => (code === '000000' ? '111111' : '000000');

test('sign up and sign in both need the emailed code', async (t) => {
  const { mails, post, call, file, store } = await setup(t);
  const s = await post('signup', { email: ' Ann@Example.com ', password: 'longenough', amount: 1000 });
  assert.equal(s.status, 200); assert.equal(s.cookie, undefined); assert.equal(mails[0].to, 'ann@example.com');
  assert.ok(!JSON.stringify(s.data).includes(mails[0].code));
  assert.equal((await post('verify', { id: s.data.id, code: wrong(mails[0].code) })).status, 400);
  const a = await post('verify', { id: s.data.id, code: mails[0].code });
  assert.equal(a.status, 200);
  assert.equal((await post('verify', { id: s.data.id, code: mails[0].code })).status, 410, 'a code works once');
  assert.equal((await post('login', { email: 'ann@example.com', password: 'wrong-one' })).status, 401);
  assert.equal((await post('login', { email: 'no@example.com', password: 'wrong-one' })).status, 401);
  const l = await post('login', { email: 'ann@example.com', password: 'longenough' });
  assert.equal(l.cookie, undefined);
  assert.equal((await post('verify', { id: l.data.id, code: mails.at(-1).code })).status, 200);
  const raw = DB ? JSON.stringify((await store.pool.query('select * from paperfolio_items')).rows) : readFileSync(file, 'utf8');
  assert.ok(raw.includes('ann@example.com') && !raw.includes('longenough') && !raw.includes(a.cookie.split('=')[1]));
  assert.equal(await new Accounts(openStore(t, file)).find(a.cookie.split('=')[1]), 'ann@example.com', 'survives a restart');
  await post('logout', {}, a.cookie);
  assert.equal((await call('GET', '/api/portfolio', null, a.cookie)).status, 401);
});

test('codes expire, lock after five wrong tries, and are limited per hour', async (t) => {
  const { mails, clock, post, join1 } = await setup(t);
  await join1('ann@example.com');
  const login = () => post('login', { email: 'ann@example.com', password: 'longenough' });
  const one = await login(); clock.t += 11 * 60_000;
  assert.equal((await post('verify', { id: one.data.id, code: mails.at(-1).code })).status, 410);
  const two = await login(), code = mails.at(-1).code;
  for (let i = 0; i < 5; i++) assert.equal((await post('verify', { id: two.data.id, code: wrong(code) })).status, 400);
  assert.equal((await post('verify', { id: two.data.id, code })).status, 410);
  const three = await login();
  assert.equal((await post('resend', { id: three.data.id })).status, 429);
  clock.t += 46_000;
  const again = await post('resend', { id: three.data.id });
  assert.equal((await post('verify', { id: three.data.id, code: mails.at(-1).code })).status, 410, 'the old code stops working');
  assert.equal((await post('verify', { id: again.data.id, code: mails.at(-1).code })).status, 200);
  let last; for (let i = 0; i < 6; i++) last = await login();
  assert.equal(last.status, 429);
});

test('forgot password sets a new one, signs out everywhere, and does not reveal who has an account', async (t) => {
  const { mails, post, call, join1 } = await setup(t);
  const a = await join1('ann@example.com');
  const pending = await post('login', { email: 'ann@example.com', password: 'longenough' }), pendingCode = mails.at(-1).code, before = mails.length;
  const none = await post('forgot', { email: 'nobody@example.com' });
  assert.equal(mails.length, before);
  const f = await post('forgot', { email: 'ann@example.com' }), code = mails.at(-1).code;
  assert.equal(none.status, f.status); assert.deepEqual(Object.keys(none.data), Object.keys(f.data));
  assert.equal((await post('verify', { id: f.data.id, code })).status, 400, 'a reset code cannot sign in by itself');
  assert.equal((await post('reset', { id: f.data.id, code, password: 'short' })).status, 400);
  const r = await post('reset', { id: f.data.id, code, password: 'brand-new-one' });
  assert.equal(r.status, 200);
  assert.equal((await call('GET', '/api/portfolio', null, a.cookie)).status, 401);
  assert.equal((await call('GET', '/api/portfolio', null, r.cookie)).data.cash, 100000);
  assert.equal((await post('verify', { id: pending.data.id, code: pendingCode })).status, 410);
  assert.equal((await post('login', { email: 'ann@example.com', password: 'longenough' })).status, 401);
  const dup = await post('signup', { email: 'ann@example.com', password: 'attacker-pass', amount: 1000 });
  assert.equal(dup.status, 200); assert.equal(mails.at(-1).code, null);
});

test('accounts are separate and bad requests are refused', async (t) => {
  const { post, call, join1 } = await setup(t);
  const a = await join1('ann@example.com'), b = await join1('bob@example.com');
  const buy = (dollars) => post('trade', { symbol: 'BRWN', side: 'buy', dollars }, a.cookie);
  const both = await Promise.all([buy(700), buy(700)]); // together they cost more than the cash
  assert.deepEqual(both.map((x) => x.status).sort(), [200, 400]);
  assert.equal((await call('GET', '/api/portfolio', null, a.cookie)).data.cash, 30000);
  assert.equal((await call('GET', '/api/portfolio', null, b.cookie)).data.cash, 100000);
  assert.equal((await call('GET', '/api/portfolio')).status, 401);
  for (const email of ['nope', 'a@b', 'a@b.com\r\nBcc: x@y.com', '__proto__', '<a@b.com>']) assert.equal((await post('signup', { email, password: 'longenough', amount: 1000 })).status, 400, email);
  assert.equal((await call('GET', '/api/quote/%3Cscript%3E', null, a.cookie)).status, 400);
  assert.equal((await call('GET', '/..%2f..%2fserver.js')).status, 404);
  assert.equal((await call('GET', '/..%2fsettings.env')).status, 404);
});

test('a new account watches nothing, and a reset can be undone', async (t) => {
  const { post, call, join1 } = await setup(t), { cookie } = await join1('ann@example.com');
  const load = async () => (await call('GET', '/api/portfolio', null, cookie)).data;
  const first = await load();
  assert.deepEqual(first.watch, []); assert.equal(first.undo, null);
  await post('trade', { symbol: 'BRWN', side: 'buy', dollars: 700 }, cookie);
  const before = await load();
  assert.equal((await post('restart', { amount: 0 }, cookie)).status, 400);
  assert.equal((await load()).undo, null, 'a refused reset changes nothing');
  const one = (await post('restart', { amount: 5000 }, cookie)).data;
  assert.equal(one.cash, 500000); assert.deepEqual(one.holdings, []); assert.deepEqual(one.trades, []);
  await post('watch', { symbol: 'BRWN', on: true }, cookie);
  await new Promise((r) => setTimeout(r, 5));
  const two = (await post('restart', { amount: 200 }, cookie)).data;
  assert.equal((await post('undo-reset', { at: two.undo.at }, cookie)).data.cash, 500000);
  assert.equal((await post('undo-reset', { at: two.undo.at }, cookie)).status, 409, 'a second click does not undo two resets');
  const back = (await post('undo-reset', { at: one.undo.at }, cookie)).data;
  assert.equal(back.cash, before.cash); assert.equal(back.deposited, before.deposited); assert.deepEqual(back.trades, before.trades);
  assert.equal(back.holdings[0].shares, before.holdings[0].shares); assert.equal(back.undo, null);
  assert.deepEqual(back.watch.map((w) => w.symbol), ['BRWN'], 'the watchlist is not rolled back');
  assert.equal((await load()).cash, before.cash, 'it was saved');
});

test('email goes out over SMTP', async (t) => {
  let got = '';
  const smtp = createServer((s) => {
    let body = false; s.write('220 test\r\n');
    s.on('data', (d) => {
      got += d;
      if (body) { if (got.endsWith('\r\n.\r\n')) { body = false; s.write('250 ok\r\n'); } return; }
      const c = String(d).slice(0, 4).toUpperCase();
      if (c === 'DATA') { body = true; s.write('354 go\r\n'); } else if (c === 'QUIT') s.end('221 bye\r\n'); else s.write('250 ok\r\n');
    });
  }).listen(0, '127.0.0.1');
  t.after(() => smtp.close());
  await new Promise((r) => smtp.once('listening', r));
  await createMailer({ SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtp.address().port), MAIL_FROM: 'site@example.com' }).send({ to: 'ann@example.com', subject: 'Your code', text: 'Hello', code: '123456' });
  assert.match(got, /RCPT TO:<ann@example.com>/); assert.match(got, /123456/);
});

test('guessing in parallel gets no extra tries, and one code opens one session', async (t) => {
  const { mails, post } = await setup(t);
  const { data } = await post('signup', { email: 'ann@example.com', password: 'longenough', amount: 1000 }), code = mails.at(-1).code;
  const both = await Promise.all([1, 2].map(() => post('verify', { id: data.id, code })));
  assert.deepEqual(both.map((x) => x.status).sort(), [200, 410]);
  const l = await post('login', { email: 'ann@example.com', password: 'longenough' }), right = mails.at(-1).code;
  const guesses = await Promise.all(Array.from({ length: 8 }, () => post('verify', { id: l.data.id, code: wrong(right) })));
  assert.equal(guesses.filter((x) => x.status === 400).length, 5);
  assert.equal((await post('verify', { id: l.data.id, code: right })).status, 410);
});

test('changes made at the same time are all kept', async (t) => {
  const { store } = await setup(t), key = randomUUID();
  await Promise.all(Array.from({ length: 6 }, () => update(store, 'count', key, {}, (n) => (n ?? 0) + 1)));
  assert.equal((await store.get('count', key)).value, 6);
});

test('online without email settings, codes are never logged', async () => {
  const logged = [], mailer = createMailer({ VERCEL: '1' }, (x) => logged.push(x));
  await assert.rejects(mailer.send({ to: 'a@example.com', subject: 's', code: '123456' }), /cannot send emails yet/);
  assert.throws(() => mailer.check());
  assert.deepEqual(logged, []);
});

test('the files that make it installable are served', async (t) => {
  const { base } = await setup(t);
  const get = async (path) => { const r = await fetch(base + path); assert.equal(r.status, 200, path); return r; };
  const manifest = await get('/manifest.webmanifest');
  assert.match(manifest.headers.get('content-type'), /manifest\+json/);
  const { icons, start_url, display } = await manifest.json();
  assert.deepEqual([start_url, display], ['/', 'standalone']);
  assert.ok(['192x192', '512x512'].every((size) => ['any', 'maskable'].every((purpose) => icons.some((i) => i.sizes === size && i.purpose === purpose && i.src.startsWith('data:image/png')))));
  assert.match((await get('/sw.js')).headers.get('content-type'), /javascript/);
  await get('/offline.html'); await get('/apple-touch-icon.png');
});
