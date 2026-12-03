# Design System & UX Guidelines: DesiTease Storefront

## 1. Visual Identity
- **Theme:** Midnight obsidian dark surface (`#07090e` -> `#111728`), high-contrast slate ink (`#f8fafc`, `#cbd5e1`, `#94a3b8`).
- **Accents:** Crimson coral (`#ff3b4e` / `#ff6b3d`), Emerald confirmation (`#2fbf71` / `#2ed573`), PayPal Royal Blue CTA (`#0070ba` / `#003087`), Gold highlights (`#f5c451`).
- **Typography:** `Baloo 2` (display numbers, prices, headings) + `Montserrat` (UI body & controls).

## 2. Checkout Modal Ergonomics (Mobile-First)
- **Preserved Original Layout (`55d7294` baseline):**
  1. Compact Order Summary (`#orderSummary` bill card + collapsible items list).
  2. Payment Tabs (`UPI` | `PayPal` | `Crypto`) and active payment pane (`#pane-upi`, `#pane-paypal`, `#pane-crypto`).
  3. Order Form (`Telegram username`, `Upload Payment Screenshot`, `Submit & Get Access` button) + hidden error rescue box (`#checkoutError` shown only if submission fails).
- **Behind-the-Scenes Reliability:** Client-side `<canvas>` screenshot compression, `pageshow`/close button unlock, Sunday discount PayPal USD parity, mobile checkout draft restore, and Telegram Mini App external link opening run invisibly without altering the visual checkout layout.
