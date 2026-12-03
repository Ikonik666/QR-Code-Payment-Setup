# Product Requirements Document (PRD): DesiTease Web Storefront

## 1. Overview
`desiteasestore.netlify.app` is DesiTease's standalone digital storefront for purchasing individual adult content packs (12 vaults), vault bundles (20% / 10% off), or the Full Vault (all 12 packs at 30% off Mon–Sat, 50% off on Sundays) via **UPI**, **PayPal**, and **Cryptocurrency**.

## 2. Customer Persona
- **Indian Buyers (UPI):** Mobile-first users arriving from Instagram (`@desiteasex`) or Telegram, scanning QR codes via GPay/PhonePe/Paytm in-app or switching apps to pay and return.
- **International Buyers (PayPal / Crypto):** Global users paying USD via PayPal (`paypal.me/desitease`) or Crypto (USDT/BTC/ETH/BNB) who need clear INR->USD conversion, minimal friction, and reliable confirmation even if external payment windows don't auto-redirect.

## 3. Core Problems Solved
1. **"Subscription Stuck" on Checkout / Upload:** Large phone screenshots (>8MB) or slow mobile connections stalled on native HTML form submission (`Uploading & Verifying...` locked disabled forever, bfcache lockups, Pack Detail modal trapping users).
2. **Missing Order Notifications / Zero Emails:** Relying exclusively on Netlify Forms (100/mo free-tier cap, Akismet false-positive spam drops, Gmail filtering) caused paid orders to produce zero alerts.
3. **PayPal Drop-Off Blind Spot:** Users clicked `Pay with PayPal` before entering Telegram username, paid on PayPal (`paypal.me` does not redirect back), got lost or blocked by in-app WebView popup blockers / tab reloads, and left the owner receiving money with zero pack/username info.

## 4. Success Criteria
- Zero stuck states on Pack Detail modal, PayPal button, Screenshot upload, or Submit button.
- Every order submitted (and every PayPal initiation) triggers an instant push notification with pack list, amount, Telegram username, and compressed proof photo to Admin Telegram accounts (`@desitease_5`, `@desitease_4`).
- Automatic client-side image compression keeps screenshot uploads under 1 MB for <1s reliable delivery.
- Automatic mobile draft restoration re-opens checkout on return from payment apps.
- Sunday 50% discount applies consistently across UI bill card, PayPal USD button link, `localStorage`, and server notification payloads.
