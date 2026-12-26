import { UserError } from '../public/shared/engine.js';

const AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

export async function fetchText(url, { allow = [] } = {}) {
  const host = new URL(url).hostname;
  let res;
  try {
    res = await fetch(url, { headers: { 'user-agent': AGENT, 'accept-language': 'en-US,en;q=0.9' }, signal: AbortSignal.timeout(12_000) });
  } catch (cause) {
    throw Object.assign(new UserError(`Could not reach ${host}. Check the internet connection and try again.`, 502), { cause });
  }
  if (!res.ok && !allow.includes(res.status)) {
    throw new UserError(res.status === 429 ? `${host} is limiting requests. Try again in a minute.` : `${host} answered with an error (${res.status}).`, 502);
  }
  return { status: res.status, text: await res.text() };
}

const store = new Map();
/** Share one request between callers and keep its answer for `seconds`. Failures are not kept. */
export function cached(key, seconds, load) {
  const hit = store.get(key);
  if (hit && hit.until > Date.now()) return hit.value;
  const value = load();
  store.set(key, { value, until: Date.now() + seconds * 1000 });
  value.catch(() => { if (store.get(key)?.value === value) store.delete(key); });
  if (store.size > 2000) for (const [k, v] of store) if (v.until < Date.now()) store.delete(k);
  return value;
}
