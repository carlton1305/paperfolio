# Paperfolio

A practice stock trading website. Real prices, real news, practice money.

## Start it

1. Install Node.js (version 22 or newer) from https://nodejs.org. Nothing else needs installing if you use the zip. From a bare copy of the code, run `npm install` first.
2. Windows: double-click `start.bat`. Mac: double-click `start.command` (if macOS blocks it, open Terminal in this folder and run `node server.js`). Linux: run `node server.js`.
3. Open http://localhost:3000, choose Create an account, and type the 6-digit code to finish. Until you set up email, the code appears in the server window.

Keep the window open while you use the site. `npm run demo` starts it with made-up companies, which works without internet. `npm test` runs the tests.

## Send the codes by email

Open `settings.env` in a text editor. The steps for Gmail are written inside it. Any other email service that gives you SMTP details works too. Restart the site afterwards. Keep `settings.env` private once it holds a password, and never upload it.

## Turn on the "Why is it up?" button

The button appears once the site has an AI key. Make a free one at https://aistudio.google.com/apikey and add `GEMINI_API_KEY=your key` to `settings.env` (or to the Environment Variables in Vercel), then restart. The AI is sent prices and public headlines, nothing about accounts. Each account can ask 20 new questions a day, and the site 200. It tries a few free Gemini models in turn. `AI_MODEL` picks a different one, or several separated by commas.

## How signing in works

- Creating an account and signing in both need the password and a 6-digit code sent to the email address.
- "Forgot password" sends a code, sets a new password and signs out every other device.
- Codes work once, for 10 minutes, with 5 tries. Each address gets at most 6 codes an hour.
- A device stays signed in for 30 days.

## Install it as an app

It is the same site with the same account, opened from its own icon in its own window. It needs the internet.

- Android, Windows, Mac or Linux, in Chrome or Edge: sign in, then press Install app at the top. If the button isn't there, open the browser's menu and look for Install app or Add to Home screen.
- iPhone or iPad: in Safari, tap Share, then Add to Home Screen.

`public/manifest.webmanifest` holds the name and icons. The icons are stored inside it so installing also works while the site is behind a Vercel login.

## Where the information comes from

| What | Source |
| --- | --- |
| Prices, history, search | Yahoo Finance's public chart service (unofficial, no key) |
| Puts and calls | Estimated from the stock's price and past movement with the Black-Scholes formula (`public/shared/pricing.js`) |
| Discounted cash flow | Company accounts, sector and the 10-year government bond yield from Yahoo Finance (unofficial, no key); the share count is checked against Finviz. The maths is in `public/shared/dcf.js` |
| News | Yahoo Finance feed, Google News feed, and headlines scraped from Finviz |
| Company figures (P/E, margins and so on) | Scraped from Finviz |

These are free and unofficial, so any of them can change or block requests one day. The news page says when a source failed and still shows the rest. If scraping breaks, the code to fix is in `lib/news.js`. Check each site's terms before running this as a public website.

## Good to know

- Only stocks and ETFs priced in US dollars can be traded. Others can be viewed.
- Trades fill at the latest price, with no fees, even when the market is closed.
- Puts and calls: open a stock and choose Puts and calls. You can buy contracts and sell the ones you own. Buys fill at the asking price and sells at the bid, 100 shares a contract. Whatever you still own at expiry is paid out in cash from that day's closing price, instead of shares changing hands. You can't sell contracts you don't own.
- "What it could be worth" on a stock's page is a ten-year discounted cash flow estimate. The starting numbers are worked out from the company's accounts, and you can change them. It is not offered for funds, banks, insurers, property companies, or companies that report in a different currency from their share price.
- Share splits are applied to what you own. Dividends are not paid.
- Accounts are saved in `data/paperfolio.json`. Passwords are stored hashed. Back this file up to keep accounts.
- Started this way, only your own computer can open the site.

## Put it online with Vercel

Vercel doesn't keep files, so online the accounts live in a Postgres database. `vercel.json` and `api/index.js` are already set up for it.

1. In this folder, run `npx vercel` and follow the questions to create the project.
2. Run `npx vercel install neon` and choose the free plan. This adds the database and its `DATABASE_URL` setting.
3. In the project's Settings, under Environment Variables, add `SMTP_HOST`, `SMTP_USER` and `SMTP_PASS`, with the same values as in `settings.env`. Without them nobody can sign in.
4. Run `npx vercel --prod`.

To run the database tests, set `TEST_DATABASE_URL` to an empty Postgres database (its data is erased) and run `npm test`.
