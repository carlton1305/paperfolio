// The site's server on Vercel. vercel.json sends every /api/ address here; Vercel serves public/ itself.
import { attachDatabasePool, waitUntil } from '@vercel/functions';
import { Accounts } from '../lib/accounts.js';
import { createHandler } from '../lib/app.js';
import { createExplainer } from '../lib/explain.js';
import { createMailer } from '../lib/mail.js';
import { liveMarket } from '../lib/market.js';
import { PostgresStore } from '../lib/store.js';

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
let respond;
function start() {
  const store = new PostgresStore(url);
  attachDatabasePool(store.pool);
  return createHandler({ market: liveMarket, why: createExplainer(liveMarket), online: true, accounts: new Accounts(store, createMailer(), { later: waitUntil }) });
}

export default function handler(req, res) {
  if (!url) return res.writeHead(503, { 'content-type': 'application/json' }).end(JSON.stringify({ error: 'This site has no database yet. The owner needs to connect one in Vercel.' }));
  respond ??= start();
  return respond(req, res);
}
