# System Architecture: DesiTease Web Storefront

## 1. Stack & Hosting
- **Frontend:** Vanilla HTML (`index.html`, `success.html`), CSS (`style.css`, `success-style.css`), Modular IIFE JavaScript (`gate-init.js`, `script.js`, `success-script.js`).
- **Hosting & CDN:** Netlify (`desiteasestore.netlify.app`), publishing curated static assets into `dist/` via lightweight copy command in `netlify.toml` so internal docs (`*.md`), `tools/`, and `netlify/functions/` source stay excluded from static CDN.
- **Serverless Backend:** Netlify Function v2 (`netlify/functions/submit-order.mjs`) running on Node 24 (`esbuild` bundler) with 125,000 free invocations/month.

## 2. Order & Payment Notification Pipeline
1. **Checkout Session & Draft Persistence:**
   - Generates unique Order Reference (`DT-XXXXXX`) stored in `localStorage` (`desitease.checkout.draft.v1`) alongside active tab (`UPI` / `PayPal` / `Crypto`), cart items, and Telegram handle.
   - Restores open Checkout automatically if a mobile browser reloads the tab after app-switching to GPay/PhonePe/PayPal.
2. **PayPal Pre-Payment Lock (`stage: "paypal_initiated"`):**
   - Validates Telegram handle BEFORE opening `https://paypal.me/desitease/{USD}USD`.
   - Fires non-blocking `POST /.netlify/functions/submit-order` (`stage: "paypal_initiated"`) so Admins immediately receive a Telegram alert showing Telegram handle, packs, INR/USD amount, and Order Ref before the buyer leaves for PayPal.
3. **Order Submission (`stage: "order_submitted"`):**
   - Compresses screenshots >600 KB client-side on HTML `<canvas>` to JPEG (`max 1600px`, quality `0.84`) with graceful fallback.
   - Submits multipart `FormData` to `/.netlify/functions/submit-order` (25s timeout, full error recovery).
   - Netlify Function sends `sendPhoto` (or `sendMessage` if TxID/PayPal email provided without file) directly via Telegram Bot API to all configured `TELEGRAM_ADMIN_IDS`.
   - Client concurrently dispatches a best-effort non-blocking backup copy to Netlify Forms (`desi-orders`) and redirects to `/success?ref=...`.

## 3. Environment Variables (Netlify Secrets Only)
- `TELEGRAM_BOT_TOKEN`: Secret token for `@DesiTeaseStoreBot` (NEVER committed to repo).
- `TELEGRAM_ADMIN_IDS`: Comma-separated Telegram chat IDs for order dispatch (`8353424261,8562518369`).
