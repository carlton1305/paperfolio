// Answers every /api/ request, both on your own computer (server.js) and on Vercel (api/index.js).
import { createApi, symbolOf } from '../public/shared/api.js';
import { UserError } from '../public/shared/engine.js';

export const HEADERS = {
  'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY',
  'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:",
};
const TOO_MANY = 'Too many tries. Wait ten minutes.';

async function readJson(req) {
  // Requiring JSON stops other websites from posting forms here.
  if (!req.headers['content-type']?.startsWith('application/json')) throw new UserError('Send JSON.', 415);
  let text = '';
  for await (const chunk of req) { text += chunk; if (text.length > 10_000) throw new UserError('Too much data.', 413); }
  let body;
  try { body = JSON.parse(text); } catch { throw new UserError('That is not valid JSON.'); }
  if (!body || typeof body !== 'object') throw new UserError('That is not valid JSON.');
  return body;
}

/** @param online true on Vercel, which sets the visitor's address header itself and always uses HTTPS */
export function createHandler({ market, accounts, why = null, online = false }) {
  const handle = createApi(market);
  const cookie = (value, age) => `pf_session=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${age}${online ? '; Secure' : ''}`;

  async function api(req, url) {
    const token = req.headers.cookie?.match(/(?:^|;\s*)pf_session=([\w-]+)/)?.[1];
    const body = req.method === 'POST' ? await readJson(req) : {};
    const route = `${req.method} ${url.pathname}`, step = req.method === 'POST' && url.pathname.slice(5);
    const ip = (online && req.headers['x-real-ip']) || req.socket?.remoteAddress || 'unknown';
    if (['signup', 'login', 'forgot', 'resend'].includes(step)) {
      await accounts.limit(`ask:${ip}`, 15, 600_000, TOO_MANY);
      return { body: await accounts[step](body) };
    }
    if (['verify', 'reset'].includes(step)) {
      await accounts.limit(`check:${ip}`, 40, 600_000, TOO_MANY);
      const s = await accounts[step](body);
      return { body: { email: s.email }, cookie: cookie(s.token, 2_592_000) };
    }
    if (step === 'logout') { await accounts.logout(token); return { body: {}, cookie: cookie('', 0) }; }
    if (route === 'GET /api/meta') { const { body: meta } = await handle('GET', '/api/meta', {}, {}, null); return { body: { ...meta, why: Boolean(why) } }; }
    const email = await accounts.find(token);
    if (route === 'GET /api/me') return { body: { email } };
    if (!email) throw new UserError('Sign in first.', 401);
    const query = Object.fromEntries(url.searchParams);
    if (route === 'GET /api/why' && why) {
      const symbols = [...new Set(String(query.s ?? '').split(',').map(symbolOf))];
      return { body: await why(symbols, query.range, async () => {
        await accounts.limit(`why:${email}`, 20, 86_400_000, 'You have asked the AI 20 times today. Try again tomorrow.');
        await accounts.limit('why:all', 200, 86_400_000, 'The site has asked the AI enough for today. Try again tomorrow.');
      }) };
    }
    // Only these touch the account; prices and news don't need it loaded.
    if (req.method === 'POST' || url.pathname === '/api/portfolio') return accounts.withAccount(email, (acct) => handle(req.method, url.pathname, query, body, acct));
    return handle(req.method, url.pathname, query, body, null);
  }

  return async function respond(req, res) {
    const json = (status, body, extra = {}) => res.writeHead(status, { ...HEADERS, 'content-type': 'application/json', 'cache-control': 'no-store', ...extra }).end(JSON.stringify(body));
    try {
      const r = await api(req, new URL(req.url, 'http://localhost'));
      json(200, r.body, r.cookie ? { 'set-cookie': r.cookie } : {});
    } catch (e) {
      if (e instanceof UserError) return json(e.status, { error: e.message });
      if (e instanceof URIError || e.code === 'ERR_INVALID_URL') return json(400, { error: 'Bad address.' });
      console.error(e);
      json(500, { error: 'Something went wrong on the server.' });
    }
  };
}
