# Phased Roadmap: DesiTease Storefront

## Phase 1: Baseline Storefront & Payment Setup (Completed)
- [x] Catalog markup & dynamic DOM pricing engine (`index.html`, `script.js`)
- [x] Dark midnight aesthetic & responsive grid (`style.css`)
- [x] UPI QR checkout, PayPal converter, and 10-coin live Coinbase rate calculator
- [x] Sunday 50% OFF mega drop & countdown banners

## Phase 2: Original Layout Restoration & Dual-Delivery Reliability (Completed)
- [x] Deep audit of live site, PayPal conversion bug, Netlify Free Form quota (`99/100`), image upload stall, and Netlify HUD badge
- [x] Preserve `netlify/functions/submit-order.mjs` parallel Telegram Bot alert + screenshot forwarding alongside Netlify Forms email
- [x] Keep exact original pre-`192dc5c` checkout modal & detail modal layout (`index.html`, `style.css`, `success.html`)
- [x] Restore full 25s Netlify Forms `POST /` submission (`desi-orders`) so Netlify email notifications fire reliably without 1500ms premature abort
- [x] Keep invisible fixes in `script.js`: Sunday PayPal USD discount calculation, `compressScreenshot()` <1MB JPEG optimization, mobile draft restore, Telegram Mini App `openLink` + popup fallback, `pageshow`/error button unlock + Telegram fallback

## Phase 3: Verification & Live Deployment (Completed)
- [x] Configure `TELEGRAM_BOT_TOKEN` & `TELEGRAM_ADMIN_IDS` env vars on Netlify
- [x] Confirm Netlify Free tier (`nf_team_dev`) injects `/.netlify/scripts/hud?variant=public` ("Powered by Netlify" badge) via edge proxy; document official Netlify dashboard toggle / plan requirement
- [x] Run `node --check` & Playwright desktop/mobile E2E checks on reverted original layout + 25s Netlify Forms POST
- [x] Configure `cc5b0534-cd23-469d-86b9-c94615b64845` (`gursherweb`) with `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ADMIN_IDS`, `ignore_html_forms: false`, `desi-orders` form detection, and `gursherweb@gmail.com` email notifications
- [x] Swap Netlify site subdomains (`desiteasestore` -> `desiteaseold.netlify.app`, new site `desiteasenew` -> `desiteasestore.netlify.app`) and verify live HTML, `/api/submit-order`, and Playwright checkout (`allErrors: 0`)
