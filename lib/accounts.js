// Users, passwords, emailed codes and sessions.
import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { UserError, newAccount } from '../public/shared/engine.js';
import { update } from './store.js';

const derive = promisify(scrypt);
const MINUTE = 60_000;
const SESSION_MS = 30 * 1440 * MINUTE, CODE_MS = 10 * MINUTE, RESEND_MS = 45_000;
const MAX_TRIES = 5, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
const EMAILS_PER_ADDRESS = 6; // an hour
const EMAILS_IN_TOTAL = 400; // a day, below Gmail's own limit of 500
const sha = (s) => createHash('sha256').update(s).digest('hex');

function emailOf(value) {
  const email = String(value ?? '').trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@<>(),;:"\\[\]]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email)) throw new UserError('Enter a valid email address.');
  return email;
}
async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 200) throw new UserError('Use a password of at least 8 characters.');
  const salt = randomBytes(16).toString('hex');
  return { salt, hash: (await derive(password, salt, 64)).toString('hex') };
}

export class Accounts {
  /** @param later keeps work going after the answer is sent; @param now lets tests move the clock */
  constructor(store, mailer, { now = Date.now, later = (p) => p } = {}) {
    Object.assign(this, { store, mailer, now, later });
  }

  /** Allow `max` events per `span` for a key, across every copy of the server. */
  async limit(key, max, span, message) {
    const now = this.now();
    await update(this.store, 'limit', key, { until: now + span }, (times) => {
      const recent = (times ?? []).filter((t) => now - t < span);
      if (recent.length >= max) throw new UserError(message, 429);
      return [...recent, now];
    });
  }

  async #user(email) { return (await this.store.get('user', email))?.value ?? null; }

  // ---- step 1: ask for a code ----
  async signup({ email, password, amount }) {
    const to = emailOf(email), secret = await hashPassword(password);
    newAccount(amount); // refuse a bad amount before sending anything
    // Say the same thing for a used address, so strangers can't find out who has an account.
    if (await this.#user(to)) return this.#challenge({ email: to, purpose: 'signup', real: false, wait: true, notice: 'Someone tried to create a Paperfolio account with this email, but you already have one. Sign in instead, or use "Forgot password" if you need a new password.' });
    return this.#challenge({ email: to, purpose: 'signup', real: true, wait: true, secret, amount });
  }

  async login({ email, password }) {
    const to = emailOf(email), user = await this.#user(to);
    // Do the same work for an unknown address, so timing gives nothing away.
    const given = await derive(String(password ?? '').slice(0, 200), user?.salt ?? 'none', 64);
    if (!user || !timingSafeEqual(given, Buffer.from(user.hash, 'hex'))) throw new UserError('That email and password do not match.', 401);
    return this.#challenge({ email: to, purpose: 'login', real: true, wait: true });
  }

  async forgot({ email }) {
    const to = emailOf(email);
    return this.#challenge({ email: to, purpose: 'reset', real: Boolean(await this.#user(to)), wait: false });
  }

  async resend({ id }) {
    const c = await this.#open(id);
    if (this.now() - c.sentAt < RESEND_MS) throw new UserError('Wait a moment before asking for another code.', 429);
    await this.store.remove('code', sha(id));
    return this.#challenge(c);
  }

  async #challenge({ email, purpose, real, wait, secret, amount, notice }) {
    const now = this.now();
    this.mailer.check?.();
    await this.limit(`email:${email}`, EMAILS_PER_ADDRESS, HOUR, 'Too many codes were sent to this email. Try again in an hour.');
    await this.limit('email:all', EMAILS_IN_TOTAL, DAY, 'The site has sent all the emails it can today. Try again tomorrow.');

    const id = randomBytes(24).toString('base64url'), code = String(randomInt(1_000_000)).padStart(6, '0');
    await this.store.put('code', sha(id), { email, purpose, real, wait, secret, amount, notice, code: sha(`${id}:${code}`), tries: 0, sentAt: now }, { owner: email, until: now + CODE_MS });
    const subject = notice ? 'You already have a Paperfolio account' : `Your Paperfolio code is ${code}`;
    const text = notice ?? { signup: 'Enter this code to confirm your email and open your account.', login: 'Enter this code to finish signing in.', reset: 'Enter this code to choose a new password.' }[purpose];
    if (real || notice) {
      const sending = this.mailer.send({ to: email, subject, text, code: notice ? null : code });
      // For a reset, don't wait: a slower answer would reveal that the account exists. Errors are logged by the mailer.
      if (wait) await sending.catch(async (e) => { await this.store.remove('code', sha(id)); throw e; });
      else this.later(sending.catch(() => {}));
    }
    return { id, email, hint: this.mailer.hint, resendIn: RESEND_MS / 1000 };
  }

  // ---- step 2: type the code in ----
  async #open(id) {
    const c = (await this.store.get('code', sha(String(id))))?.value;
    if (!c) throw new UserError('That code has expired. Start again to get a new one.', 410);
    return c;
  }

  async #check(id, code) {
    const key = sha(String(id)), { email, sentAt } = await this.#open(id);
    // Count the try before looking at the code, so guessing in parallel doesn't help.
    const c = await update(this.store, 'code', key, { owner: email, until: sentAt + CODE_MS }, (x) => {
      if (!x) throw new UserError('That code has expired. Start again to get a new one.', 410);
      return { ...x, tries: x.tries + 1 };
    });
    if (c.tries > MAX_TRIES) throw new UserError('Too many wrong codes. Start again to get a new one.', 410);
    const match = timingSafeEqual(Buffer.from(sha(`${id}:${String(code ?? '').replace(/\s/g, '')}`)), Buffer.from(c.code));
    if (!match || !c.real) throw new UserError('That code is not right. Check the email and try again.');
    return c;
  }

  /** A code works once, even if it is sent twice at the same moment. */
  async #use(id) {
    if (!await this.store.remove('code', sha(String(id)))) throw new UserError('That code was already used.', 410);
  }

  async verify({ id, code }) {
    const c = await this.#check(id, code);
    if (c.purpose === 'reset') throw new UserError('Choose a new password to finish.');
    await this.#use(id);
    if (c.purpose === 'signup') {
      const made = await this.store.put('user', c.email, { email: c.email, ...c.secret, account: newAccount(c.amount) }, { owner: c.email });
      if (!made) throw new UserError('You already have an account. Sign in instead.', 409);
    }
    return this.#startSession(c.email);
  }

  async reset({ id, code, password }) {
    const secret = await hashPassword(password); // before the check, so a weak password doesn't use up the code
    const c = await this.#check(id, code);
    if (c.purpose !== 'reset') throw new UserError('That code is for something else.');
    await this.#use(id);
    await update(this.store, 'user', c.email, { owner: c.email }, (user) => ({ ...user, ...secret }));
    // Sign out everywhere, and drop codes that were asked for with the old password.
    await this.store.removeOwned('session', c.email);
    await this.store.removeOwned('code', c.email);
    return this.#startSession(c.email);
  }

  // ---- sessions ----
  async #startSession(email) {
    const token = randomBytes(32).toString('base64url');
    await this.store.put('session', sha(token), { email }, { owner: email, until: this.now() + SESSION_MS });
    return { token, email };
  }

  async find(token) { return token ? (await this.store.get('session', sha(token)))?.value.email ?? null : null; }
  async logout(token) { if (token) await this.store.remove('session', sha(token)); }

  /** Run `work(account)` and save what it changed. Runs again if another request changed the account meanwhile. */
  async withAccount(email, work) {
    let result;
    await update(this.store, 'user', email, { owner: email }, async (user) => {
      if (!user) throw new UserError('Sign in first.', 401);
      result = await work(user.account);
      return result.changed ? user : undefined;
    });
    return result;
  }
}
