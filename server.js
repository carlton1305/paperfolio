// Runs the site on your own computer. Online, Vercel uses api/index.js instead.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { demoMarket } from './public/shared/demo.js';
import { Accounts } from './lib/accounts.js';
import { createHandler, HEADERS } from './lib/app.js';
import { createExplainer } from './lib/explain.js';
import { createMailer } from './lib/mail.js';
import { liveMarket } from './lib/market.js';
import { FileStore, PostgresStore } from './lib/store.js';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const PUBLIC = here('./public/');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

async function file(pathname) {
  try {
    const path = normalize(join(PUBLIC, decodeURIComponent(pathname === '/' ? '/index.html' : pathname)));
    if (!path.startsWith(PUBLIC.endsWith(sep) ? PUBLIC : PUBLIC + sep) || !TYPES[extname(path)]) return null;
    return { type: TYPES[extname(path)], data: await readFile(path) };
  } catch { return null; }
}

export function createApp(options) {
  const respond = createHandler(options);
  return createServer(async (req, res) => {
    const path = req.url.split('?')[0];
    if (path.startsWith('/api/')) return respond(req, res);
    const f = await file(path);
    if (!f) return res.writeHead(404, HEADERS).end('Not found');
    res.writeHead(200, { ...HEADERS, 'content-type': f.type, 'cache-control': 'no-cache' }).end(f.data);
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try { process.loadEnvFile(here('./settings.env')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const demo = process.argv.includes('--demo'), market = demo ? demoMarket : liveMarket;
  const port = Number(process.env.PORT) || 3000, host = process.env.HOST || '127.0.0.1';
  const store = process.env.DATABASE_URL ? new PostgresStore(process.env.DATABASE_URL) : new FileStore(here(demo ? './data/demo.json' : './data/paperfolio.json'));
  const accounts = new Accounts(store, createMailer());
  createApp({ market, accounts, why: createExplainer(market) }).listen(port, host, () => {
    console.log(`Paperfolio is running${demo ? ' with made-up prices' : ''}. Open http://localhost:${port}`);
  }).on('error', (e) => {
    console.error(e.code === 'EADDRINUSE' ? `Port ${port} is already in use. Is Paperfolio already open? Try http://localhost:${port}` : e.message);
    process.exit(1);
  });
}
