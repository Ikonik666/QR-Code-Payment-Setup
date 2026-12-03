# Design System & UX Guidelines: DesiTease Storefront

## 1. Visual Identity
- **Theme:** Midnight obsidian dark surface (`#07090e` -> `#111728`), high-contrast slate ink (`#f8fafc`, `#cbd5e1`, `#94a3b8`).
- **Accents:** Crimson coral (`#ff3b4e` / `#ff6b3d`), Emerald confirmation (`#2fbf71` / `#2ed573`), PayPal Royal Blue CTA (`#0070ba` / `#003087`), Gold highlights (`#f5c451`).
- **Typography:** `Baloo 2` (display numbers, prices, headings) + `Montserrat` (UI body & controls).

## 2. Checkout Modal Ergonomics (Mobile-First)
- **Top-to-Bottom Clarity:** Opening checkout starts cleanly at scroll top so the Order Bill Card and Step 1 Telegram handle are immediately visible without hiding behind an unexpected auto-scroll jump.
- **Step Flow:**
  1. Compact Order Summary + Order Ref badge (`#DT-XXXXXX`).
  2. Step 1: Customer Telegram Username / Phone (captured once for all payment tabs, pre-filled if revisited).
  3. Step 2: Payment Method (`UPI` | `PayPal` | `Crypto`) with clear amount display and actionable links (`<a target="_blank">` for PayPal so mobile WebViews never popup-block).
  4. Step 3: Payment Proof (`Upload Screenshot` with instant preview + compression feedback, OR `PayPal Name / Transaction ID / Note` input) + prominent `Submit & Get Access` button with spinner, error banner, and direct Telegram rescue fallback.
- **Pack Detail Modal (`#detailDialog`):** Always offer a direct `Checkout →` action once an item is added so users never feel trapped behind the darkened backdrop.
