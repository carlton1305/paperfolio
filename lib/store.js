// Where accounts, sessions and codes are kept. Both stores have the same methods:
//   get(kind, key)            -> { value, version } or null
//   put(kind, key, value, o)  -> true, or false if someone else changed it first (o.version)
//   remove(kind, key)         -> true if this call removed it
//   removeOwned(kind, owner)  -> remove everything of a kind that belongs to one user
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import pg from 'pg';

const expired = (x, now) => x.until != null && x.until <= now;

/** One JSON file, for running the site on your own computer. */
export class FileStore {
  #saved = ['user', 'session']; // codes and limits stay in memory
  constructor(file, now = Date.now) {
    this.now = now; this.file = file; this.items = new Map();
    try { this.items = new Map(JSON.parse(readFileSync(file, 'utf8')).items); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  }

  #write(kind) {
    if (!this.#saved.includes(kind)) return;
    const items = [...this.items].filter(([, x]) => this.#saved.includes(x.kind) && !expired(x, this.now()));
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(`${this.file}.tmp`, JSON.stringify({ items }), { mode: 0o600 });
    renameSync(`${this.file}.tmp`, this.file);
  }

  #live(kind, key) {
    const x = this.items.get(`${kind}:${key}`);
    return x && !expired(x, this.now()) ? x : null;
  }

  async get(kind, key) {
    const x = this.#live(kind, key);
    return x ? { value: structuredClone(x.value), version: x.version } : null;
  }

  async put(kind, key, value, { owner = null, until = null, version = 0 } = {}) {
    const x = this.#live(kind, key);
    if ((x?.version ?? 0) !== version) return false;
    this.items.set(`${kind}:${key}`, { kind, owner, until, version: version + 1, value: structuredClone(value) });
    if (this.items.size % 500 === 0) for (const [k, v] of this.items) if (expired(v, this.now())) this.items.delete(k);
    this.#write(kind);
    return true;
  }

  async remove(kind, key) {
    const live = Boolean(this.#live(kind, key));
    this.items.delete(`${kind}:${key}`); this.#write(kind);
    return live;
  }

  async removeOwned(kind, owner) {
    for (const [k, x] of this.items) if (x.kind === kind && x.owner === owner) this.items.delete(k);
    this.#write(kind);
  }
}

/** A Postgres table, for running the site online, where several copies of the server share it. */
export class PostgresStore {
  #ready;
  constructor(url, now = Date.now) {
    this.now = now;
    this.pool = new pg.Pool({ connectionString: url, max: 5, idleTimeoutMillis: 5000, connectionTimeoutMillis: 10_000 });
    this.pool.on('error', (e) => console.error('Database connection lost:', e.message));
  }

  async #query(sql, values) {
    this.#ready ??= this.pool.query(`
      select pg_advisory_xact_lock(727001);
      create table if not exists paperfolio_items (
        kind text not null, key text not null, owner text, until bigint, version integer not null, value jsonb not null, primary key (kind, key));
      create index if not exists paperfolio_items_owner on paperfolio_items (kind, owner);`).catch((e) => { this.#ready = null; throw e; });
    await this.#ready;
    return this.pool.query(sql, values);
  }

  async get(kind, key) {
    const { rows } = await this.#query('select value, version from paperfolio_items where kind = $1 and key = $2 and (until is null or until > $3)', [kind, key, this.now()]);
    return rows[0] ?? null;
  }

  async put(kind, key, value, { owner = null, until = null, version = 0 } = {}) {
    const args = [kind, key, JSON.stringify(value), owner, until];
    // Version 0 means "must not exist yet"; an expired row counts as gone.
    const { rowCount } = version === 0
      ? await this.#query(`insert into paperfolio_items as i (kind, key, value, owner, until, version) values ($1, $2, $3, $4, $5, 1)
          on conflict (kind, key) do update set value = excluded.value, owner = excluded.owner, until = excluded.until, version = 1 where i.until <= $6`, [...args, this.now()])
      : await this.#query('update paperfolio_items set value = $3, owner = $4, until = $5, version = version + 1 where kind = $1 and key = $2 and version = $6', [...args, version]);
    if (Math.random() < 0.01) await this.#query('delete from paperfolio_items where until <= $1', [this.now()]);
    return rowCount === 1;
  }

  async remove(kind, key) {
    return (await this.#query('delete from paperfolio_items where kind = $1 and key = $2 and (until is null or until > $3)', [kind, key, this.now()])).rowCount === 1;
  }

  async removeOwned(kind, owner) { await this.#query('delete from paperfolio_items where kind = $1 and owner = $2', [kind, owner]); }
}

/** Read, change and write back, trying again if another request got there first. */
export async function update(store, kind, key, options, change) {
  for (let i = 0; i < 12; i++) {
    const found = await store.get(kind, key);
    const next = await change(found?.value ?? null);
    if (next === undefined) return undefined;
    if (await store.put(kind, key, next, { ...options, version: found?.version ?? 0 })) return next;
    await new Promise((r) => setTimeout(r, Math.random() * 20 * (i + 1)));
  }
  throw new Error(`Too many changes at once to ${kind}`);
}
