# Phased Roadmap: DesiTease Storefront

## Phase 1: Baseline Storefront & Payment Setup (Completed)
- [x] Catalog markup & dynamic DOM pricing engine (`index.html`, `script.js`)
- [x] Dark midnight aesthetic & responsive grid (`style.css`)
- [x] UPI QR checkout, PayPal converter, and 10-coin live Coinbase rate calculator
- [x] Sunday 50% OFF mega drop & countdown banners

## Phase 2: Checkout Reliability & Instant Order Notification Fix (Completed)
- [x] Deep audit of live site, PayPal conversion bug, Netlify Free Form quota (`99/100`), image upload stall, and missing emails
- [x] Add `netlify/functions/submit-order.mjs` with instant Telegram Bot notification + screenshot forwarding
- [x] Isolate published static assets into `dist/` via `netlify.toml` and ignore `dist/` in `.gitignore`
- [x] Fix `script.js` closure loop bug, Sunday PayPal discount calculation, `#detailDialog` Checkout CTA, client-side screenshot compression, draft session restore, and non-blocking PayPal pre-payment logging
- [x] Enhance `index.html` & `style.css` checkout UX (Step 1 Telegram handle before PayPal, optional PayPal TxID/email fallback, inline error + Telegram rescue link)
- [x] Upgrade `success.html` & `success-script.js` with query-string order fallback and clear verification messaging

## Phase 3: Verification & Live Deployment (In Progress)
- [x] Configure `TELEGRAM_BOT_TOKEN` & `TELEGRAM_ADMIN_IDS` env vars on Netlify
- [x] Verify desktop + mobile checkout, Sunday PayPal calculation, 10.8MB->1.5MB image compression, and `submit-order` payload handling
- [ ] Push to `main`, verify Netlify production deploy succeeds, and confirm live endpoints
