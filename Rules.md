# Engineering Rules & Security Guardrails: DesiTease Storefront

## 1. Repository & Secrets Hygiene
- **CRITICAL (`public_repo: true`):** NEVER commit API keys, Telegram Bot Tokens, webhooks, or credentials to `Ikonik666/QR-Code-Payment-Setup`.
- All secrets MUST be stored strictly in Netlify Environment Variables (`Env Vars -> Secret`, scoped to Functions/Runtime) and read via `Netlify.env.get()` / `process.env`.

## 2. Static Publish Isolation
- `netlify.toml` builds static assets into `dist/` (`publish = "dist"`) so `netlify/functions/*`, `PRD.md`, `Architecture.md`, `Rules.md`, `Phases.md`, `Design.md`, `Memory.md`, and `tools/` are never served statically over HTTPS.
- Root-level asset files referenced by `index.html` and `success.html` must always be included in the copy command into `dist/`.

## 3. UI & Checkout Safety Rules
- Maintain DOM-driven pricing architecture (`data-price`, `data-old`, `data-specs`, `data-blurb` on `.pack` elements in `index.html`).
- Respect UPI plain-text ID layout (`7973341301@okbizaxis` + QR image + download link — do NOT re-add blocked/broken `upi://` intent buttons unless explicitly requested).
- Never trap submit buttons in a permanent `disabled` state: always implement timeout handling (`AbortController`), error recovery, manual Telegram fallback link, and `pageshow` bfcache reset.
- Cache-bust updated static assets (`style.css?v=...`, `script.js?v=...`, `success-script.js?v=...`) when modifying JS/CSS so mobile browsers and Telegram WebViews load fresh bundles immediately.

## 4. Content Security Policy (`_headers`)
- Preserve Telegram Mini App embedding (`frame-ancestors 'self' https://web.telegram.org https://*.telegram.org https://t.me https://*.t.me`) and Telegram WebApp SDK (`script-src` includes `https://telegram.org https://*.telegram.org`).
- Keep `connect-src 'self' https://api.coinbase.com` and `img-src 'self' data: blob: https:` (allowing `<canvas>` screenshot compression).
