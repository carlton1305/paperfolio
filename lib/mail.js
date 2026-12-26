// Sends sign-in codes by email. Without email settings, codes are printed in the server window instead.
import nodemailer from 'nodemailer';
import { UserError } from '../public/shared/engine.js';

export function createMailer(env = process.env, log = console.log) {
  const { SMTP_HOST: host, SMTP_USER: user, SMTP_PASS: pass } = env;
  if (!host && env.VERCEL) {
    // Online, never put codes in a log.
    const check = () => { throw new UserError('This site cannot send emails yet, so signing in is not possible. The owner needs to add the email settings.', 503); };
    return { hint: null, check, send: async () => check() };
  }
  if (!host) {
    return {
      hint: 'Email is not set up yet, so the code is in the window where the server is running.',
      async send({ to, subject, code }) { log(`\n  [email not set up] To ${to}: ${subject}${code ? `\n  Code: ${code}` : ''}\n`); },
    };
  }
  const port = Number(env.SMTP_PORT) || 465, local = ['localhost', '127.0.0.1'].includes(host);
  const transport = nodemailer.createTransport({
    host, port, secure: port === 465, requireTLS: port !== 465 && !local,
    auth: user ? { user, pass: pass?.replace(/\s/g, '') } : undefined,
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000,
  });
  const from = env.MAIL_FROM || user;
  return {
    hint: null,
    async send({ to, subject, text, code }) {
      const html = `<div style="font:16px/1.5 Helvetica,Arial,sans-serif;color:#32302f;max-width:460px;margin:auto;padding:32px 16px"><p style="font-size:20px;font-weight:700;margin:0 0 24px">Paperfolio</p><p>${text}</p>${code ? `<p style="font-size:34px;font-weight:700;letter-spacing:8px;background:#f5f4f2;border-radius:12px;padding:18px;text-align:center">${code}</p><p style="color:#686664;font-size:14px">The code works for 10 minutes. If you didn't ask for it, ignore this email and don't share the code.</p>` : ''}</div>`;
      try {
        await transport.sendMail({ from, to, subject, html, text: `${text}${code ? `\n\n${code}\n\nThe code works for 10 minutes. If you didn't ask for it, ignore this email and don't share the code.` : ''}` });
      } catch (e) {
        console.error('Could not send email:', e.message);
        throw new UserError('The email could not be sent. Check the email settings, or try again in a minute.', 502);
      }
    },
  };
}
