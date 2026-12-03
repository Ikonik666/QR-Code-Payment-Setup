# Living Memory: DesiTease Web Storefront (`desiteasestore.netlify.app`)

## 1. Project Identity
- **Production URL (Active):** `https://desiteasestore.netlify.app/` (Site ID: `cc5b0534-cd23-469d-86b9-c94615b64845`, Team: `gursherweb`, Owner: `gursherweb@gmail.com`, Free plan — swapped from `desiteasenew` on 2026-12-03)
- **Previous URL (Credit-Capped & Renamed):** `https://desiteaseold.netlify.app/` (Site ID: `9482c77f-0277-4929-8124-c78ea71b03b7`, Team: `justgursher`, Free plan — hit 100 form submissions and `account credit usage exceeded`)
- **GitHub Repo:** `https://github.com/Ikonik666/QR-Code-Payment-Setup` (branch `main`, **PUBLIC repo — NO SECRETS**)
- **Order Email Notification Target:** `gursherweb@gmail.com` (Subject: `"DesiTease Payment"`, hook `6b1179f37922cc7fc8dc0270`)
- **Telegram Notification Bot:** `@DesiTeaseStoreBot` -> Admins `8353424261` (`@desitease_5`) and `8562518369` (`@DesiTease_4`)

## 2. Root-Cause Findings (2026-12-03 Diagnostic Audit)
- **Finding 1 — Netlify Forms Quota + Missing Email Alerts:**
  - Netlify Form `desi-orders` reached `submission_count: 99` (`#101`) on Free tier (100/month cap).
  - Relying solely on Netlify email meant any Akismet spam false-positive, quota cap, or Gmail spam filter silently dropped order notifications. Zero PayPal orders appeared in the last 20 Netlify Form submissions.
- **Finding 2 — Checkout "Stuck" Failures:**
  - Client did native full-page `POST /success` with `submitBtn.disabled = true` and `Uploading & Verifying...` spinner; any >8MB phone image (Netlify hard cap) or >30s slow upload left users stuck forever or locked in `bfcache`.
  - Pack Detail modal (`#detailDialog`) lacked a Checkout button when item was added, trapping users behind backdrop.
  - `script.js` had an unclosed `$$('.tab').forEach(...)` wrapping global click/coupon listeners 3x.
- **Finding 3 — PayPal Blind Spot & Bugs:**
  - `#paypalBtn` used `cartTotal()` instead of discounted total (charging 2x on Sundays), referenced nonexistent `#paypalBtnText`, used `window.open()` (blocked by mobile WebViews), did not ask/log Telegram username before opening `paypal.me`, and forced screenshot upload (`required`) even when PayPal payers closed or lacked a screenshot.
- **Finding 4 — Live Deploy CSP / Assets:**
  - Netlify public HUD injects `/netlify/scripts/hud` inline trigger (benign). Site's own CSP enforces `script-src 'self'`.

## 3. Implemented Fixes & Verification (2026-12-03)
- **Serverless Telegram Order Delivery (`/api/submit-order`):**
  - `netlify/functions/submit-order.mjs` receives both `paypal_initiated` (instant alert before user leaves for PayPal) and `order_submitted` (multipart screenshot + order ref + TxID/note), forwarding directly via Telegram Bot API (`sendPhoto` -> `sendDocument` -> `sendMessage` fallback) to `TELEGRAM_ADMIN_IDS` (`8353424261,8562518369`).
  - Bypassed public repo secret leak risk: `TELEGRAM_BOT_TOKEN` and `TELEGRAM_ADMIN_IDS` live only in Netlify environment variables; `netlify.toml` publishes only `dist/`.
  - CSP `_headers` updated (`img-src 'self' data: blob:`) so `<canvas>` screenshot compression works cleanly under strict CSP.
- **Live Production Verification (`https://desiteasestore.netlify.app/`, 2026-12-03):**
  - Migrated & configured active site under new account (`cc5b0534-cd23-469d-86b9-c94615b64845`, initially `desiteasenew`, then swapped domains so old `9482c77f...` became `desiteaseold.netlify.app` and `cc5b0534...` became `desiteasestore.netlify.app`):
    - Added `TELEGRAM_BOT_TOKEN` & `TELEGRAM_ADMIN_IDS` (`8353424261,8562518369`) to Netlify env vars.
    - Enabled Netlify HTML form detection (`ignore_html_forms: false`) and redeployed (`6b11a04895ad6a0e82df0adc`); form `desi-orders` (`6b11a05c5bb365abf82bbd85`) registered cleanly, and live HTML stripped `data-netlify="true"`.
    - Confirmed Netlify email hook (`6b1179f37922cc7fc8dc0270`) sends `submission_created` notifications to `gursherweb@gmail.com` (`"DesiTease Payment"`).
    - Verified `/api/submit-order` loads bot secrets (returns `400 Missing packs or Telegram username.` on `{}` instead of `500`), and live Playwright check on `https://desiteasestore.netlify.app/` passed cleanly with zero console errors.
  - Older site `desiteaseold` (`9482c77f-0277-4929-8124-c78ea71b03b7`) remains archived under `justgursher` (`desiteaseold.netlify.app`).
- **Architectural & Platform Notes (2026-12-03):**
  - Commit `192dc5c` was reverted visually per user direction ("dont change the payment page layout, keep it as it was before.. and i want mail notifications as i was getting before from netlify..").
  - Root cause why `192dc5c` could drop Netlify emails: `nfTimer` aborted `fetch('/', ...)` after 1500ms while real Netlify Forms multipart POST takes ~2.3s–3.6s. Now both `fetch('/')` (25s timeout) and `fetch('/api/submit-order')` (25s timeout) run in parallel via `Promise.all([nfPromise, apiPromise])`.
  - **Powered by Netlify badge (`/.netlify/scripts/hud?variant=public`):** Inspected live HUD script directly; Netlify's edge proxy injects it with `data-account-tier="free"` (`const HIDEABLE = variant !== "public" || ds.accountTier !== "free"`). On Netlify's Free plan (`nf_team_dev`), the badge cannot be disabled without upgrading to Personal/Pro (where Project configuration -> General -> Powered by Netlify badge -> Off is available) or moving off Netlify Free tier. Also note `desi-orders` form `submission_count` is `99` (Netlify Free tier allows 100 form submissions/month).
