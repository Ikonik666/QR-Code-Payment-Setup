/* =========================================================
   DesiTease — store front
   The catalogue markup in index.html is the single source of
   truth. Prices, specs and bundles are read from the DOM.
   ========================================================= */
(() => {
  'use strict';

  /* ---------------------------------------------------------
     1. Configuration — tune the business numbers here
     --------------------------------------------------------- */
  const CONFIG = {
    // rupees per 1 US dollar (used until the live USDT rate arrives)
    fxInrPerUsd: 91.68,
    useLiveFx: true,

    // international / on-chain processing margin applied to the INR total
    paypalMarkup: 1.20,
    cryptoMarkup: 1.20,

    paypalHandle: 'desitease',
    upiId: '7973341301@okbizaxis',
    validCoupons: { 'SUNDAY50': 0.50, 'SUNDAY': 0.50, 'DESI50': 0.50 },

    // wallets
    addr: {
      usdtTron: 'TLquccw7uU4A6fTJekDsrsQbJEvnFv1eTD',
      bsc: '0x68cb68cfea2aacf2bec6a5f4c70cd4eb56155c15',
      btc: '114wbEsmXGo9tExmg2HKEZqPXYsAB9S4ei'
    },

    // bundle discounts
    vaultDiscount: 0.20,
    megaDiscount: 0.30,

    // live INR rates — fallback values are only used if the API fails
    fallbackRates: { tether: 91.7, bitcoin: 9200000, ethereum: 320000, binancecoin: 61000 },
    rateEndpoint: 'https://api.coinbase.com/v2/exchange-rates?currency=INR',
    rateTtlMs: 10 * 60 * 1000,

    ageKey: 'desitease.age.v1',
    ageLegacyKey: 'dt-age-verified',
    cartKey: 'desitease.cart.v1',
    orderKey: 'orderData',
    draftKey: 'desitease.checkout.draft.v1',
    telegramSupport: 'DesiTease_4',
    orderApi: '/api/submit-order'
  };

  const COINS = [
    { key: 'usdt-trc20', mark: '₮', name: 'USDT (Tether)', net: 'TRC20 · Tron', addr: CONFIG.addr.usdtTron, coin: 'tether', tag: 'Best' },
    { key: 'usdt-bep20', mark: '₮', name: 'USDT (Tether)', net: 'BEP20 · BSC', addr: CONFIG.addr.bsc, coin: 'tether', tag: 'Cheap' },
    { key: 'usdt-erc20', mark: '₮', name: 'USDT (Tether)', net: 'ERC20 · Ethereum', addr: CONFIG.addr.bsc, coin: 'tether' },
    { key: 'usdt-matic', mark: '₮', name: 'USDT (Tether)', net: 'Polygon · MATIC', addr: CONFIG.addr.bsc, coin: 'tether', tag: 'Cheap' },
    { key: 'btc', mark: '₿', name: 'Bitcoin', net: 'Main network', addr: CONFIG.addr.btc, coin: 'bitcoin', tag: 'Popular' },
    { key: 'btc-bsc', mark: '₿', name: 'Bitcoin', net: 'Wrapped · BSC', addr: CONFIG.addr.bsc, coin: 'bitcoin', tag: 'Cheap' },
    { key: 'eth', mark: 'Ξ', name: 'Ethereum', net: 'ERC20 · Mainnet', addr: CONFIG.addr.bsc, coin: 'ethereum', tag: 'Popular' },
    { key: 'eth-arb', mark: 'Ξ', name: 'Ethereum', net: 'Arbitrum · L2', addr: CONFIG.addr.bsc, coin: 'ethereum', tag: 'Cheap' },
    { key: 'eth-bsc', mark: 'Ξ', name: 'Ethereum', net: 'Wrapped · BSC', addr: CONFIG.addr.bsc, coin: 'ethereum', tag: 'Cheap' },
    { key: 'bnb', mark: 'B', name: 'BNB', net: 'BEP20 · BSC', addr: CONFIG.addr.bsc, coin: 'binancecoin', tag: 'Fast' }
  ];

  const COIN_PRECISION = { bitcoin: 8, ethereum: 6, tether: 2, binancecoin: 4 };

  /* ---------------------------------------------------------
     2. Small helpers
     --------------------------------------------------------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
  const money = n => '₹' + inr.format(Math.round(Number(n) || 0));
  const usd = n => '$' + Number(n || 0).toFixed(2);

  function toast(msg) {
    const el = $('#toast');
    if (!el) return;
    // A native modal dialog lives in the top layer, above ordinary page
    // content. Move the toast inside it so feedback stays visible there.
    const openDialog = $$('dialog').find(dialog => dialog.open);
    const host = openDialog || document.body;
    if (el.parentElement !== host) host.appendChild(el);
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('is-on'), 2600);
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(area);
      area.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      area.remove();
      return ok;
    }
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[char]));
  }

  function parseSpecs(raw) {
    if (!raw) return [];
    return raw.split(';')
      .map(part => {
        const i = part.indexOf(':');
        return i < 0
          ? { label: part.trim(), value: '' }
          : { label: part.slice(0, i).trim(), value: part.slice(i + 1).trim() };
      })
      .filter(spec => spec.label);
  }

  /* ---------------------------------------------------------
     3. Read the catalogue out of the DOM
     --------------------------------------------------------- */
  const VAULT_LABELS = {
    top: 'Top Picks',
    new: 'New Vault',
    prem: 'Premium Vault',
    premium: 'Premium Vault',
    series: 'Dark Vault',
    library: 'Top Picks',
    studio: 'Premium Vault',
    atelier: 'Dark Vault'
  };

  const packs = $$('.pack').map(el => ({
    id: el.dataset.id,
    price: Number(el.dataset.price),
    old: Number(el.dataset.old),
    vault: el.closest('[data-vault]')?.dataset.vault || 'other',
    name: $('.pack__name', el).textContent.trim(),
    desc: $('.pack__desc', el).textContent.trim(),
    blurb: el.dataset.blurb || '',
    specs: parseSpecs(el.dataset.specs),
    type: $('.pack__type', el)?.textContent.trim() || 'Collection',
    img: $('img', el)?.getAttribute('src') || '',
    el
  }));

  const packById = new Map(packs.map(pack => [pack.id, pack]));

  const vaults = $$('.vault[data-vault]').map(el => {
    const key = el.dataset.vault;
    const own = packs.filter(pack => pack.vault === key);
    const subtotal = own.reduce((sum, pack) => sum + pack.price, 0);
    const discount = el.dataset.discount !== undefined ? parseFloat(el.dataset.discount) : CONFIG.vaultDiscount;
    return {
      key,
      label: VAULT_LABELS[key] || el.querySelector('.vault__title')?.textContent.replace('◆', '').trim() || key,
      packs: own,
      subtotal,
      discount,
      price: Math.round(subtotal * (1 - discount))
    };
  });

  const vaultByKey = new Map(vaults.map(v => [v.key, v]));

  const allSubtotal = packs.reduce((sum, pack) => sum + pack.price, 0);
  const mega = {
    price: Math.round(allSubtotal * (1 - CONFIG.megaDiscount)),
    was: allSubtotal,
    count: packs.length
  };

  /* ---------------------------------------------------------
     4. State
     --------------------------------------------------------- */
  function readStoredCart() {
    try {
      const raw = JSON.parse(localStorage.getItem(CONFIG.cartKey) || '[]');
      if (!Array.isArray(raw)) return [];
      return raw.filter(id => packById.has(id));
    } catch (e) {
      return [];
    }
  }

  const state = {
    cart: new Set(readStoredCart()),
    rates: { ...CONFIG.fallbackRates },
    ratesLive: false,
    rateTime: null,
    fx: CONFIG.fxInrPerUsd,
    detailId: null
  };

  /* ---------------------------------------------------------
     5. Pricing engine (pure)
     --------------------------------------------------------- */
  function cartTotal(ids = state.cart) {
    if (ids.size === 0) return 0;
    if (packs.length > 0 && packs.every(pack => ids.has(pack.id))) return mega.price;

    let total = 0;
    for (const vault of vaults) {
      const idsInVault = vault.packs.map(pack => pack.id);
      const complete = idsInVault.every(id => ids.has(id));
      if (complete) {
        total += vault.price;
      } else {
        for (const id of idsInVault) {
          if (ids.has(id)) total += packById.get(id).price;
        }
      }
    }
    return total;
  }

  function cartLines() {
    const lines = [];
    let saved = 0;

    if (packs.length > 0 && packs.every(pack => state.cart.has(pack.id))) {
      saved = mega.was - mega.price;
      return {
        mega: true,
        lines: [{ name: `Full Vault — all ${mega.count} packs`, price: mega.price, isMega: true, vault: 'mega' }],
        saved
      };
    }

    for (const vault of vaults) {
      const ids = vault.packs.map(pack => pack.id);
      const inVault = ids.filter(id => state.cart.has(id));
      if (!inVault.length) continue;

      if (inVault.length === ids.length) {
        lines.push({ name: `${vault.label} bundle (${ids.length} packs)`, price: vault.price, vault: vault.key });
        saved += vault.subtotal - vault.price;
      } else {
        for (const id of inVault) {
          const pack = packById.get(id);
          lines.push({ name: pack.name, price: pack.price, id });
        }
      }
    }

    return { mega: false, lines, saved };
  }

  function persistCart() {
    try {
      localStorage.setItem(CONFIG.cartKey, JSON.stringify([...state.cart]));
    } catch (e) {
      /* private browsing can refuse storage */
    }
  }

  /* ---------------------------------------------------------
     6. Rendering
     --------------------------------------------------------- */
  function renderBundleLabels() {
    for (const vault of vaults) {
      const label = $(`[data-bundle-label="${vault.key}"]`);
      const button = $(`.bundle[data-bundle="${vault.key}"]`);
      const complete = vault.packs.length > 0 && vault.packs.every(pack => state.cart.has(pack.id));
      if (label) {
        label.textContent = complete
          ? `${vault.label} bundle added ✓`
          : `Save ${Math.round(vault.discount * 100)}% · Bundle ${money(vault.price)}`;
      }
      if (button) button.setAttribute('aria-pressed', String(complete));
    }
  }

  function renderMega() {
    const isSunday = isSundayActive();
    const now = $('[data-mega-price]');
    const was = $('[data-mega-was]');
    const save = $('[data-mega-save]');
    const btn = $('#megaBtn');
    if (isSunday) {
      if (now) now.textContent = '₹834';
      if (was) was.textContent = '₹1,668';
      if (save) save.textContent = 'SAVE 50% TODAY';
      if (btn) btn.textContent = 'Get Complete Vault · ₹834';
    } else {
      if (now) now.textContent = money(mega.price);
      if (was) was.textContent = money(mega.was);
      if (save) save.textContent = 'SAVE 30%';
      if (btn) btn.textContent = `Get Complete Vault · ${money(mega.price)}`;
    }

    const list = $('[data-mega-list]');
    if (list) {
      list.innerHTML = packs.map(pack => `
        <li>
          <svg class="ico" aria-hidden="true"><use href="#i-check"/></svg>
          <span>${escapeHtml(pack.name)}</span>
          <b>${money(pack.price)}</b>
        </li>`).join('');
    }
  }

  function renderStats() {
    const elPacks = $('[data-stat="packs"]');
    if (elPacks) elPacks.textContent = String(packs.length);
    const elFiles = $('[data-stat="files"]');
    if (elFiles) elFiles.textContent = '350K+';
  }

  function renderBadges() {
    packs.forEach(pack => {
      const badge = pack.el.dataset.badge;
      if (!badge || pack.el.querySelector('.pack__flag')) return;
      const flag = document.createElement('span');
      flag.className = 'pack__flag';
      flag.setAttribute('aria-hidden', 'true');
      flag.textContent = badge;
      $('.pack__media', pack.el)?.appendChild(flag);
    });
  }

  function updateDetailButton() {
    if (!state.detailId) return;
    const button = $('#detailAdd');
    const checkoutBtn = $('#detailCheckout');
    if (!button) return;
    const inCart = state.cart.has(state.detailId);
    button.textContent = inCart ? 'Remove' : 'Add to cart';
    button.dataset.add = state.detailId;
    if (checkoutBtn) checkoutBtn.hidden = !inCart;
  }

  function renderCart() {
    const total = cartTotal();
    const count = state.cart.size;

    $$('.pack').forEach(card => {
      const on = state.cart.has(card.dataset.id);
      card.classList.toggle('is-added', on);
      const button = $('.add', card);
      if (button) {
        button.innerHTML = on
          ? '<svg class="ico" aria-hidden="true"><use href="#i-check"/></svg><span>Added</span>'
          : '<svg class="ico" aria-hidden="true"><use href="#i-cart"/></svg><span>Add</span>';
        button.setAttribute('aria-pressed', String(on));
      }
    });

    const bar = $('#cartBar');
    if (bar) bar.hidden = count === 0;
    const countEl = $('#cartBarCount');
    if (countEl) countEl.textContent = `${count} item${count === 1 ? '' : 's'}`;
    const totalEl = $('#cartBarTotal');
    if (totalEl) totalEl.textContent = money(total);

    const badge = $('#topCartCount');
    if (badge) {
      badge.hidden = count === 0;
      badge.textContent = count ? String(count) : '';
    }

    const topCart = $('#topCartBtn');
    if (topCart) {
      topCart.setAttribute('aria-label',
        count ? `Open cart, ${count} item${count === 1 ? '' : 's'}, ${money(total)}` : 'Open cart');
    }

    renderBundleLabels();
    updateDetailButton();
    persistCart();
    if (checkoutDialog?.open) renderCheckout();
  }

  /* ---------------------------------------------------------
     7. Pack detail dialog
     --------------------------------------------------------- */
  const detailDialog = $('#detailDialog');
  const checkoutDialog = $('#checkoutDialog');

  function openDetail(id) {
    const pack = packById.get(id);
    if (!pack || !detailDialog) return;
    state.detailId = id;

    $('#detailTitle').textContent = pack.name;
    const image = $('#detailImg');
    if (image) {
      image.src = pack.img;
      image.alt = `${pack.name} cover`;
    }
    $('#detailDesc').textContent = pack.blurb || pack.desc;
    $('#detailWas').textContent = money(pack.old);
    $('#detailNow').textContent = money(pack.price);

    $('#detailSpecs').innerHTML = pack.specs.map(spec => `
      <div><dt>${escapeHtml(spec.label)}</dt><dd>${escapeHtml(spec.value)}</dd></div>`).join('');

    updateDetailButton();

    if (!detailDialog.open) {
      detailDialog._opener = document.activeElement;
      detailDialog.showModal();
    }
  }

  /* ---------------------------------------------------------
     8. Checkout
     --------------------------------------------------------- */
  let activeCoin = COINS[0];
  let processedScreenshotFile = null;
  let lastNotifiedPayPalKey = '';
  const DRAFT_TTL_MS = 30 * 60 * 1000;

  function readCheckoutDraft() {
    try {
      const raw = JSON.parse(localStorage.getItem(CONFIG.draftKey) || 'null');
      if (!raw || typeof raw !== 'object') return {};
      if (raw.updatedAt && Date.now() - raw.updatedAt > DRAFT_TTL_MS) {
        return { telegram: raw.telegram || '' };
      }
      return raw;
    } catch {
      return {};
    }
  }

  function generateOrderRef() {
    const rand = Math.random().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
    const ts = Date.now().toString(36).toUpperCase().slice(-4);
    return `DT-${ts}${rand}`.slice(0, 10);
  }

  function ensureOrderRef() {
    const draft = readCheckoutDraft();
    if (!state.orderRef) {
      state.orderRef = draft.orderRef || generateOrderRef();
    }
    return state.orderRef;
  }

  function saveCheckoutDraft(patch = {}) {
    try {
      const prev = readCheckoutDraft();
      const next = {
        ...prev,
        orderRef: ensureOrderRef(),
        tabId: $('.tab.is-active')?.id || prev.tabId || 'tab-upi',
        telegram: ($('#telegramInput')?.value ?? prev.telegram ?? '').trim(),
        paymentNote: ($('#paymentNoteInput')?.value ?? prev.paymentNote ?? '').trim(),
        updatedAt: Date.now(),
        ...patch
      };
      localStorage.setItem(CONFIG.draftKey, JSON.stringify(next));
    } catch {
      /* ignore private browsing storage errors */
    }
  }

  function getActiveMethodName() {
    const activeTab = $('.tab.is-active');
    const methods = { 'tab-upi': 'UPI', 'tab-paypal': 'PayPal', 'tab-crypto': 'Crypto' };
    return methods[activeTab?.id] || 'UPI';
  }

  function grabMega() {
    packs.forEach(pack => state.cart.add(pack.id));
    renderCart();
  }

  function openCheckout(options = {}) {
    if (state.cart.size === 0) {
      toast('Your cart is empty');
      return;
    }
    if (!checkoutDialog) return;
    $('#toast')?.classList.remove('is-on');
    clearCheckoutError();

    const draft = readCheckoutDraft();
    const tgWebAppUser = window.Telegram?.WebApp?.initDataUnsafe?.user;
    const autoTgHandle = tgWebAppUser?.username ? `@${tgWebAppUser.username}` : '';
    if ($('#telegramInput') && !$('#telegramInput').value) {
      if (draft.telegram) {
        $('#telegramInput').value = draft.telegram;
      } else if (autoTgHandle) {
        $('#telegramInput').value = autoTgHandle;
      }
    }
    if (draft.paymentNote && $('#paymentNoteInput') && !$('#paymentNoteInput').value) {
      $('#paymentNoteInput').value = draft.paymentNote;
    }
    if (options.tabId) {
      const targetTab = $('#' + options.tabId);
      if (targetTab) selectTab(targetTab, { skipSave: true });
    } else if (draft.open && draft.tabId) {
      const targetTab = $('#' + draft.tabId);
      if (targetTab) selectTab(targetTab, { skipSave: true });
    }

    const statusBox = $('#paypalStatusBox');
    if (statusBox) {
      statusBox.hidden = !draft.paypalInitiated;
    }

    renderCheckout();
    if (!checkoutDialog.open) {
      checkoutDialog._opener = document.activeElement;
      checkoutDialog.showModal();
      const tgInput = $('#telegramInput');
      if (tgInput && !tgInput.value.trim()) {
        tgInput.focus({ preventScroll: true });
      } else {
        $('.tab.is-active', checkoutDialog)?.focus({ preventScroll: true });
      }
    }
    saveCheckoutDraft({ open: true });

    requestAnimationFrame(() => {
      const dlgBody = checkoutDialog.querySelector('.dlg__body');
      if (dlgBody && !options.preserveScroll) {
        dlgBody.scrollTop = 0;
      }
    });
  }

  function clearCheckoutError() {
    const errBox = $('#checkoutError');
    if (errBox) errBox.hidden = true;
    $('#telegramField')?.classList.remove('is-invalid');
    $('#screenshotField')?.classList.remove('is-invalid');
    $('#paymentNoteField')?.classList.remove('is-invalid');
  }

  function showCheckoutError(msg) {
    const errBox = $('#checkoutError');
    const errText = $('#checkoutErrorText');
    const errTg = $('#checkoutErrorTg');
    const { items, finalTotal } = getPricingBreakdown();
    const orderRef = ensureOrderRef();
    const method = getActiveMethodName();
    const tg = ($('#telegramInput')?.value || '').trim();
    const note = ($('#paymentNoteInput')?.value || '').trim();

    if (errText) errText.textContent = msg;
    if (errTg) {
      const lines = [
        'Hi DesiTease — need help submitting my payment order',
        `Order Ref: ${orderRef}`,
        `Method: ${method}`,
        `Total: ${money(finalTotal)}`,
        tg ? `My Telegram: ${tg}` : null,
        note ? `Ref / TxID: ${note}` : null,
        'Packs: ' + items.map(i => i.name).join(', '),
      ].filter(Boolean);
      errTg.href = `https://t.me/${CONFIG.telegramSupport}?text=${encodeURIComponent(lines.join('\n'))}`;
    }
    if (errBox) {
      errBox.hidden = false;
      errBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  function closeDialog(dlg) {
    if (!dlg) return;
    if (dlg === checkoutDialog) {
      saveCheckoutDraft({ open: false });
      resetSubmitButton();
    }
    if (dlg.open) dlg.close();
  }

  function resetSubmitButton() {
    const submitBtn = $('#orderSubmitBtn') || $('.order button[type="submit"]');
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.style.pointerEvents = '';
      submitBtn.style.opacity = '';
      submitBtn.innerHTML = '<i class="fas fa-check-circle"></i> Submit &amp; Get Access';
    }
  }

  function getPricingBreakdown() {
    const { mega: isMega, lines, saved } = cartLines();
    const baseTotal = cartTotal();
    const itemsList = packs.filter(pack => state.cart.has(pack.id));
    const isSunday = isSundayActive();

    const isFullCollection = isMega;
    let couponDiscount = 0;
    const couponKey = (state.coupon || '').trim().toUpperCase();
    const hasSundayCoupon = isSunday || (couponKey === 'SUNDAY50' || couponKey === 'SUNDAY' || couponKey === 'DESI50');

    if (hasSundayCoupon && isFullCollection) {
      couponDiscount = Math.round(mega.price * 0.50);
    }
    const finalTotal = Math.max(0, baseTotal - couponDiscount);
    const totalSaved = (hasSundayCoupon && isFullCollection) ? (mega.was - finalTotal) : saved;

    let originalPrice = baseTotal;
    let discountAmount = 0;
    let discountLabel = '';
    let savingsText = '';

    if (hasSundayCoupon && isFullCollection) {
      originalPrice = mega.price;
      discountAmount = couponDiscount;
      discountLabel = '🎉 Sunday Special (50% OFF)';
      savingsText = `🔥 You save ${money(couponDiscount)} (50% OFF) on this order!`;
    } else if (isMega) {
      originalPrice = mega.was;
      discountAmount = saved;
      discountLabel = '🔥 The Full Vault (30% OFF)';
      savingsText = `🔥 You save ${money(saved)} (30% OFF) on this order!`;
    } else if (saved > 0) {
      originalPrice = baseTotal + saved;
      discountAmount = saved;
      const discountPercent = Math.round((discountAmount / originalPrice) * 100);
      discountLabel = `🎉 Bundle Discount (${discountPercent}% OFF)`;
      savingsText = `🎉 You save ${money(saved)} (${discountPercent}% OFF) on this order!`;
    }

    return {
      isMega,
      lines,
      items: itemsList,
      baseTotal,
      saved: totalSaved,
      isSunday,
      isFullCollection,
      hasSundayCoupon,
      couponDiscount,
      finalTotal,
      originalPrice,
      discountAmount,
      discountLabel,
      savingsText,
      usdAmount: paypalUsd(finalTotal)
    };
  }

  function renderCheckout() {
    const pricing = getPricingBreakdown();
    const { lines, items: itemsList, isFullCollection, hasSundayCoupon, finalTotal, originalPrice, discountAmount, discountLabel, savingsText, usdAmount } = pricing;
    const orderRef = ensureOrderRef();

    const summaryBox = $('#orderSummary');
    if (summaryBox) {
      let discountRowHtml = '';
      if (discountAmount > 0) {
        discountRowHtml = `
          <div class="co-bill-row co-bill-discount-row">
            <span class="co-bill-lbl">${discountLabel}</span>
            <span class="co-bill-val co-bill-saved">-${money(discountAmount)}</span>
          </div>
        `;
      }

      let warningHtml = '';
      if (hasSundayCoupon && !isFullCollection) {
        warningHtml = `
          <div class="co-bill-savings-tag" style="background: rgba(255, 177, 66, 0.15); border-color: rgba(255, 177, 66, 0.5); color: #ffb142; margin-bottom: 8px;">
            <span>⚠️ SUNDAY50 gives 50% OFF only on The Full Collection!</span>
            <button type="button" class="coupon-chip" id="upgradeToMegaBtn" style="margin-left: 6px; padding: 2px 8px;">Upgrade for ₹834</button>
          </div>
        `;
      }

      let savingsTagHtml = '';
      if (savingsText) {
        savingsTagHtml = `<div class="co-bill-savings-tag">${savingsText}</div>`;
      }

      const rowsHtml = lines.map(line => `
        <div class="summary__row">
          <span>${escapeHtml(line.name)}</span>
          <span>${money(line.price)}<button class="summary__rm" type="button" ${line.id ? `data-remove="${line.id}"` : `data-remove-vault="${line.vault}"`} aria-label="Remove ${escapeHtml(line.name)}">&times;</button></span>
        </div>`).join('');

      const itemSummaryText = isFullCollection
        ? `The Full Vault (all 12 packs)`
        : `${lines.length} pack${lines.length === 1 ? '' : 's'} selected`;

      summaryBox.innerHTML = `
        ${warningHtml}
        <div class="co-bill-card">
          <div class="co-bill-row">
            <span class="co-bill-lbl">Order Ref</span>
            <span class="co-ref-row">#${escapeHtml(orderRef)}</span>
          </div>
          <div class="co-bill-row">
            <span class="co-bill-lbl">Order</span>
            <span class="co-bill-val">${itemSummaryText}</span>
          </div>
          <div class="co-bill-row">
            <span class="co-bill-lbl">Price</span>
            <span class="co-bill-val ${discountAmount > 0 ? 'co-bill-was' : ''}">${money(originalPrice)}</span>
          </div>
          ${discountRowHtml}
          <div class="co-bill-divider"></div>
          <div class="co-bill-row co-bill-total-row">
            <span class="co-bill-total-lbl">Total Payable</span>
            <span class="co-bill-total-val" id="coTotal">${money(finalTotal)}</span>
          </div>
          ${savingsTagHtml}
        </div>
        <details class="summary__collapse"${lines.length <= 1 ? ' open' : ''}>
          <summary class="summary__toggle">
            <span>Packs in order (${lines.length})</span>
            <span class="summary__arrow">▾</span>
          </summary>
          <div class="summary__content">${rowsHtml}</div>
        </details>
      `;
    }

    // Update UPI and payment elements
    const payableStr = money(finalTotal);
    const upiAmount = $('#upiAmount');
    if (upiAmount) upiAmount.textContent = payableStr;

    // Update PayPal values & real anchor href (never popup-blocked & matches discounted total)
    if ($('#paypalInr')) $('#paypalInr').textContent = payableStr;
    if ($('#paypalUsd')) $('#paypalUsd').textContent = usd(usdAmount);
    const paypalBtn = $('#paypalBtn');
    const paypalUrl = `https://paypal.me/${CONFIG.paypalHandle}/${usdAmount.toFixed(2)}USD`;
    if (paypalBtn) paypalBtn.href = paypalUrl;
    const paypalBtnText = $('#paypalBtnText');
    if (paypalBtnText) {
      paypalBtnText.textContent = `Pay ${usd(usdAmount)} USD with PayPal`;
    }
    if ($('#paypalRefBadge')) $('#paypalRefBadge').textContent = `#${orderRef}`;
    if ($('#paypalRefHint')) $('#paypalRefHint').textContent = `#${orderRef}`;
    const note = $('#paypalNote');
    if (note) {
      note.textContent = state.ratesLive
        ? `includes ${Math.round((CONFIG.paypalMarkup - 1) * 100)}% international processing · live rate`
        : `includes ${Math.round((CONFIG.paypalMarkup - 1) * 100)}% international processing · rate is indicative`;
    }

    // Fill Netlify hidden inputs
    const itemsField = $('#formItems');
    const amountField = $('#formAmount');
    const methodField = $('#formMethod');
    if (itemsField) {
      const couponSuffix = (hasSundayCoupon && isFullCollection) ? ' [Sunday 50% OFF Full Collection]' : '';
      itemsField.value = itemsList.map(item => item.name).join(', ') + couponSuffix;
    }
    if (amountField) amountField.value = payableStr;
    if (methodField) methodField.value = getActiveMethodName();

    updateProofLabelsForMethod($('.tab.is-active')?.id || 'tab-upi');
    renderCrypto(finalTotal);
  }

  function updateProofLabelsForMethod(tabId) {
    const sLabel = $('#screenshotLabel');
    const pLabel = $('#paymentNoteLabel');
    const pInput = $('#paymentNoteInput');
    if (!sLabel || !pLabel || !pInput) return;

    if (tabId === 'tab-paypal') {
      sLabel.innerHTML = 'Upload PayPal Screenshot <em class="opt">(optional if TxID/Name filled)</em>';
      pLabel.innerHTML = 'PayPal Name / Email / Transaction ID <b class="req">*</b>';
      pInput.placeholder = 'PayPal email, full name, or Transaction ID';
    } else if (tabId === 'tab-crypto') {
      sLabel.innerHTML = 'Upload Screenshot <em class="opt">(optional if TxHash filled)</em>';
      pLabel.innerHTML = 'Transaction Hash / TxID <b class="req">*</b>';
      pInput.placeholder = 'Paste crypto TxHash / TxID';
    } else {
      sLabel.innerHTML = 'Upload Payment Screenshot <b class="req">*</b>';
      pLabel.innerHTML = 'UPI Reference / UTR No. <em class="opt">(optional backup)</em>';
      pInput.placeholder = '12-digit UPI UTR / Ref ID (optional)';
    }
  }

  function getCartSummary() {
    const pricing = getPricingBreakdown();
    return {
      items: pricing.items,
      total: pricing.finalTotal,
      discount: pricing.saved,
      usdAmount: pricing.usdAmount
    };
  }

  function notifyPayPalInitiated() {
    const telegram = ($('#telegramInput')?.value || '').trim();
    if (!telegram) return;
    const pricing = getPricingBreakdown();
    const orderRef = ensureOrderRef();
    const key = `${orderRef}|${telegram}|${pricing.finalTotal}`;
    if (lastNotifiedPayPalKey === key) return;
    lastNotifiedPayPalKey = key;

    const payload = JSON.stringify({
      stage: 'paypal_initiated',
      orderRef,
      items: pricing.items.map(i => i.name).join(', '),
      amount: money(pricing.finalTotal),
      usdAmount: `${usd(pricing.usdAmount)} USD`,
      method: 'PayPal',
      telegram,
      paymentNote: ($('#paymentNoteInput')?.value || '').trim(),
    });

    try {
      fetch(CONFIG.orderApi, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true
      }).catch(() => {});
    } catch {
      /* ignore pre-payment beacon failures */
    }
  }

  async function compressScreenshot(file) {
    if (!file) return null;
    if (file.size <= 650 * 1024 && /^image\/(jpeg|png|webp)$/i.test(file.type)) {
      return file;
    }
    return new Promise(resolve => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      const cleanup = () => { try { URL.revokeObjectURL(url); } catch {} };

      img.onload = () => {
        try {
          const maxDim = 1600;
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (!w || !h) { cleanup(); resolve(file); return; }
          if (w > maxDim || h > maxDim) {
            const ratio = Math.min(maxDim / w, maxDim / h);
            w = Math.round(w * ratio);
            h = Math.round(h * ratio);
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) { cleanup(); resolve(file); return; }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          canvas.toBlob(blob => {
            cleanup();
            if (!blob || blob.size >= file.size * 1.15 && file.size < 3.5 * 1024 * 1024) {
              resolve(file);
              return;
            }
            const baseName = (file.name || 'payment-proof').replace(/\.[^.]+$/, '');
            resolve(new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' }));
          }, 'image/jpeg', 0.84);
        } catch {
          cleanup();
          resolve(file);
        }
      };
      img.onerror = () => { cleanup(); resolve(file); };
      img.src = url;
    });
  }

  function paypalUsd(totalInr) {
    return (totalInr * CONFIG.paypalMarkup) / state.fx;
  }

  function cryptoAmount(totalInr, coin) {
    const rate = state.rates[coin.coin];
    if (!rate) return null;
    return (totalInr * CONFIG.cryptoMarkup) / rate;
  }

  function fmtCrypto(value, coin) {
    if (value == null) return '—';
    const precision = COIN_PRECISION[coin.coin] ?? 6;
    return value.toFixed(precision);
  }

  function renderCrypto(total) {
    const list = $('#cryptoList');
    if (!list) return;
    const usdEq = (total * CONFIG.cryptoMarkup) / state.fx;

    const warning = state.ratesLive ? '' :
      '<p class="crypto__warn">Live rate unavailable — the amounts below are indicative. Confirm with support before sending.</p>';

    list.innerHTML = warning + COINS.map(coin => {
      const amount = cryptoAmount(total, coin);
      const open = activeCoin.key === coin.key ? ' is-open' : '';
      return `
        <div class="coin${open}" data-coin="${coin.key}">
          <button class="coin__head" type="button" aria-expanded="${activeCoin.key === coin.key}">
            <span class="coin__mark" aria-hidden="true">${coin.mark}</span>
            <span class="coin__id">
              <span class="coin__name">${escapeHtml(coin.name)}</span>
              <span class="coin__net">${escapeHtml(coin.net)}${coin.tag ? ` · ${escapeHtml(coin.tag)}` : ''}</span>
            </span>
            <span class="coin__amt">
              <b>${fmtCrypto(amount, coin)}</b>
              <span>${escapeHtml(coin.mark)} · ≈ ${usd(usdEq)}</span>
            </span>
            <svg class="ico coin__chev" aria-hidden="true"><use href="#i-chevron"/></svg>
          </button>
          <div class="coin__body">
            <p class="coin__addr">${escapeHtml(coin.addr)}</p>
            <div class="coin__cta">
              <button class="coin__btn" type="button" data-copy-addr="${coin.key}"><svg class="ico" aria-hidden="true"><use href="#i-copy"/></svg> Copy address</button>
              <button class="coin__btn coin__btn--pay" type="button" data-copy-all="${coin.key}">Copy amount + address</button>
            </div>
          </div>
        </div>`;
    }).join('');

    const note = $('.pane__foot', $('#pane-crypto'));
    if (note) {
      note.textContent = state.ratesLive
        ? `Amounts include a ${Math.round((CONFIG.cryptoMarkup - 1) * 100)}% crypto-processing margin. Rate refreshed ${state.rateTime ? state.rateTime.toLocaleTimeString() : ''}.`
        : `Amounts include a ${Math.round((CONFIG.cryptoMarkup - 1) * 100)}% crypto-processing margin.`;
    }
  }

  /* ---------------------------------------------------------
     9. Exchange rates
     --------------------------------------------------------- */
  async function refreshRates() {
    try {
      const cached = JSON.parse(sessionStorage.getItem('dt-rates-v2') || 'null');
      if (cached && Date.now() - cached.at < CONFIG.rateTtlMs) {
        applyRates(cached.rates, new Date(cached.at));
        return;
      }
    } catch (e) {
      /* ignore malformed cache */
    }

    const rates = await fetchRates();
    if (!rates) {
      state.ratesLive = false; // keep the static fallback; UI flags it as indicative
      return;
    }

    applyRates(rates, new Date());
    try {
      sessionStorage.setItem('dt-rates-v2', JSON.stringify({ at: Date.now(), rates }));
    } catch (e) {
      /* ignore */
    }
  }

  function applyRates(rates, date) {
    state.rates = { ...state.rates, ...rates };
    state.ratesLive = true;
    state.rateTime = date;
    if (rates.tether > 0 && CONFIG.useLiveFx) state.fx = rates.tether;
  }

  /** INR price per coin, from Coinbase (1 INR = X coin, so invert). */
  async function fetchRates() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const response = await fetch(CONFIG.rateEndpoint, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
        cache: 'no-store'
      });
      if (!response.ok) return null;
      const data = await response.json();
      const table = data?.data?.rates;
      if (!table) return null;

      const symbols = { bitcoin: 'BTC', ethereum: 'ETH', tether: 'USDT', binancecoin: 'BNB' };
      const out = {};
      for (const coin of COINS) {
        const value = Number(table[symbols[coin.coin]]);
        if (value > 0) out[coin.coin] = 1 / value;
      }
      return out.tether ? out : null;
    } catch (e) {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  /* ---------------------------------------------------------
     10. Cart actions
     --------------------------------------------------------- */
  function addToCart(id) {
    if (!packById.has(id)) return;
    if (state.cart.has(id)) {
      state.cart.delete(id);
      toast('Removed from cart');
    } else {
      state.cart.add(id);
      toast(`${packById.get(id).name} added`);
    }
    renderCart();
  }

  function toggleVault(key) {
    const vault = vaults.find(entry => entry.key === key);
    if (!vault) return;
    const complete = vault.packs.every(pack => state.cart.has(pack.id));
    vault.packs.forEach(pack => complete ? state.cart.delete(pack.id) : state.cart.add(pack.id));
    renderCart();
    toast(complete ? `${vault.label} removed` : `${vault.label} bundle added`);
  }

  function selectTab(tab, opts = {}) {
    if (!tab) return;
    $$('.tab').forEach(button => {
      const active = button === tab;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });
    $$('.pane').forEach(pane => {
      const active = pane.id === tab.getAttribute('aria-controls');
      pane.classList.toggle('is-active', active);
      pane.hidden = !active;
    });
    const methodField = $('#formMethod');
    if (methodField) methodField.value = getActiveMethodName();
    updateProofLabelsForMethod(tab.id);
    clearCheckoutError();
    if (!opts.skipSave) saveCheckoutDraft();
  }

  /* ---------------------------------------------------------
     11. Events
     --------------------------------------------------------- */
  /* ---------------------------------------------------------
     10b. Coupon handling
     --------------------------------------------------------- */
  function applyCoupon(rawCode) {
    const code = (rawCode || '').trim().toUpperCase();
    const msgEl = $('#couponMsg');
    const input = $('#couponInput');
    if (input) input.value = code;

    if (!code) {
      if (msgEl) {
        msgEl.textContent = 'Please enter a coupon code';
        msgEl.className = 'co-coupon-msg is-error';
        msgEl.hidden = false;
      }
      return;
    }

    const isSunday = (code === 'SUNDAY50' || code === 'SUNDAY' || code === 'DESI50');
    const isFullCollection = (packs.length > 0 && packs.every(pack => state.cart.has(pack.id)));

    if (isSunday) {
      if (!isFullCollection) {
        if (msgEl) {
          msgEl.innerHTML = '⚠️ <strong>SUNDAY50</strong> applies only to <strong>The Full Collection (All 12 Packs)</strong>. <button type="button" class="coupon-chip" id="upgradeToMegaBtn">Upgrade to Full Collection for ₹834</button>';
          msgEl.className = 'co-coupon-msg is-error';
          msgEl.hidden = false;
        }
        toast('SUNDAY50 is valid only on The Full Collection (All 12 Packs)');
        return;
      }

      state.coupon = code;
      try {
        sessionStorage.setItem('dt_coupon', code);
      } catch (e) {}
      if (msgEl) {
        msgEl.textContent = `🎉 Coupon ${code} applied! 50% OFF on The Full Collection active (₹834 total).`;
        msgEl.className = 'co-coupon-msg is-success';
        msgEl.hidden = false;
      }
      renderCheckout();
      toast(`Coupon ${code} applied: 50% OFF The Full Collection!`);
    } else {
      if (msgEl) {
        msgEl.textContent = '⚠️ Invalid coupon code. Try SUNDAY50 on the Full Collection.';
        msgEl.className = 'co-coupon-msg is-error';
        msgEl.hidden = false;
      }
      toast('Invalid coupon code. Try SUNDAY50');
    }
  }

  function removeCoupon() {
    state.coupon = null;
    try {
      sessionStorage.removeItem('dt_coupon');
    } catch (e) {}
    const msgEl = $('#couponMsg');
    if (msgEl) {
      msgEl.textContent = 'Coupon removed';
      msgEl.className = 'co-coupon-msg';
      msgEl.hidden = false;
      setTimeout(() => { if (msgEl) msgEl.hidden = true; }, 2500);
    }
    const input = $('#couponInput');
    if (input) input.value = '';
    renderCheckout();
    toast('Coupon removed');
  }

  function bind() {
    document.addEventListener('click', event => {
      const add = event.target.closest('[data-add]');
      if (add) {
        event.preventDefault();
        addToCart(add.dataset.add);
        return;
      }

      const detail = event.target.closest('[data-detail]');
      if (detail) {
        event.preventDefault();
        openDetail(detail.dataset.detail);
        return;
      }

      const bundle = event.target.closest('[data-bundle]');
      if (bundle) {
        event.preventDefault();
        toggleVault(bundle.dataset.bundle);
        return;
      }

      const remove = event.target.closest('[data-remove]');
      if (remove) {
        event.preventDefault();
        state.cart.delete(remove.dataset.remove);
        renderCart();
        if (state.cart.size === 0 && checkoutDialog?.open) {
          closeDialog(checkoutDialog);
          toast('Your cart is empty');
        }
        return;
      }

      const removeVault = event.target.closest('[data-remove-vault]');
      if (removeVault) {
        event.preventDefault();
        const vKey = removeVault.dataset.removeVault;
        if (vKey === 'mega') {
          state.cart.clear();
        } else {
          const v = vaultByKey?.get(vKey) || vaults.find(entry => entry.key === vKey);
          if (v) v.packs.forEach(p => state.cart.delete(p.id));
        }
        renderCart();
        if (state.cart.size === 0 && checkoutDialog?.open) {
          closeDialog(checkoutDialog);
          toast('Your cart is empty');
        }
        return;
      }

      const close = event.target.closest('[data-close]');
      if (close) {
        event.preventDefault();
        closeDialog(close.closest('dialog'));
        return;
      }

      const copyAddr = event.target.closest('[data-copy-addr]');
      if (copyAddr) {
        const coin = COINS.find(entry => entry.key === copyAddr.dataset.copyAddr);
        if (coin) {
          copy(coin.addr).then(ok => {
            if (ok) {
              toast(`${coin.name} address copied`);
              const orig = copyAddr.innerHTML;
              copyAddr.innerHTML = '<svg class="ico" aria-hidden="true" style="color:#2fbf71"><use href="#i-check"/></svg> <span style="color:#2fbf71">Copied!</span>';
              setTimeout(() => { copyAddr.innerHTML = orig; }, 2000);
            } else {
              toast('Copy failed');
            }
          });
        }
        return;
      }

      const copyAll = event.target.closest('[data-copy-all]');
      if (copyAll) {
        const coin = COINS.find(entry => entry.key === copyAll.dataset.copyAll);
        if (coin) {
          const { finalTotal } = getPricingBreakdown();
          const amount = fmtCrypto(cryptoAmount(finalTotal, coin), coin);
          copy(`${amount} ${coin.mark}\n${coin.addr}`).then(ok => {
            if (ok) {
              toast('Amount and address copied');
              const orig = copyAll.innerHTML;
              copyAll.innerHTML = '<svg class="ico" aria-hidden="true" style="color:#2fbf71"><use href="#i-check"/></svg> <span style="color:#2fbf71">Copied!</span>';
              setTimeout(() => { copyAll.innerHTML = orig; }, 2000);
            } else {
              toast('Copy failed');
            }
          });
        }
        return;
      }

      const coinHead = event.target.closest('.coin__head');
      if (coinHead) {
        const coinEl = coinHead.closest('.coin');
        const coin = COINS.find(entry => entry.key === coinEl?.dataset.coin);
        if (coin) activeCoin = coin;
        const open = coinEl.classList.toggle('is-open');
        coinHead.setAttribute('aria-expanded', String(open));
        return;
      }

      const chip = event.target.closest('#chipSunday50, #chipSunday50Checkout, #barCouponClaim, #upgradeToMegaBtn');
      if (chip) {
        event.preventDefault();
        grabMega();
        applyCoupon('SUNDAY50');
        openCheckout();
        return;
      }

      const rmBtn = event.target.closest('#rmCouponBtn');
      if (rmBtn) {
        event.preventDefault();
        removeCoupon();
        return;
      }
    });

    $('#detailCheckout')?.addEventListener('click', () => {
      if (detailDialog?.open) closeDialog(detailDialog);
      openCheckout();
    });

    $('#cartCheckout')?.addEventListener('click', () => openCheckout());
    $('#topCartBtn')?.addEventListener('click', () => openCheckout());
    $('#cartClear')?.addEventListener('click', () => {
      state.cart.clear();
      state.orderRef = null;
      saveCheckoutDraft({ open: false, paypalInitiated: false, orderRef: '' });
      renderCart();
      toast('Cart cleared');
    });

    $('#megaBtn')?.addEventListener('click', () => {
      packs.forEach(pack => state.cart.add(pack.id));
      renderCart();
      openCheckout();
    });

    /* #detailAdd is handled by the delegated [data-add] listener above;
       giving it its own listener would toggle the item twice. */

    $$('.tab').forEach((tab, index) => {
      tab.addEventListener('click', () => selectTab(tab));
      tab.addEventListener('keydown', event => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        event.preventDefault();
        const direction = event.key === 'ArrowRight' ? 1 : -1;
        const next = $$('.tab')[(index + direction + $$('.tab').length) % $$('.tab').length];
        selectTab(next);
        next.focus();
      });
    });
    selectTab($('#tab-upi'), { skipSave: true });

    // Normal Flash Sale 30% Offer CTA & Banner Click -> Smooth scroll to bottom 30% bundle offer
    function scrollToBundle(e) {
      if (e) e.preventDefault();
      const bundle = document.getElementById('bundleOffer') || document.querySelector('.mega');
      if (bundle) {
        bundle.scrollIntoView({ behavior: 'smooth', block: 'start' });
        bundle.classList.remove('bundle-highlight');
        void bundle.offsetWidth;
        bundle.classList.add('bundle-highlight');
      }
    }

    $('#flashClaimBtn')?.addEventListener('click', scrollToBundle);
    $('#barNormal')?.addEventListener('click', (e) => {
      if (e.target.closest('#flashClaimBtn')) return;
      scrollToBundle(e);
    });

    // Sunday Banner CTA and Offer Mode Switch
    $('#sundayClaimBtn, #sundayHeroClaim')?.addEventListener('click', (e) => {
      e.preventDefault();
      grabMega();
      applyCoupon('SUNDAY50');
      openCheckout();
    });

    $('#couponToggle')?.addEventListener('click', () => {
      const exp = $('#couponExpand');
      if (exp) exp.hidden = !exp.hidden;
    });

    $('#applyCouponBtn')?.addEventListener('click', () => {
      const val = $('#couponInput')?.value;
      applyCoupon(val);
    });

    $('#couponInput')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        applyCoupon(e.target.value);
      }
    });

    $('#telegramInput')?.addEventListener('input', () => {
      $('#telegramField')?.classList.remove('is-invalid');
      clearCheckoutError();
      saveCheckoutDraft();
    });

    $('#paymentNoteInput')?.addEventListener('input', () => {
      $('#paymentNoteField')?.classList.remove('is-invalid');
      clearCheckoutError();
      saveCheckoutDraft();
    });

    const screenshotInput = $('#screenshotInput');
    screenshotInput?.addEventListener('change', async () => {
      const rawFile = screenshotInput.files?.[0];
      processedScreenshotFile = null;
      $('#screenshotField')?.classList.remove('is-invalid');
      clearCheckoutError();

      let info = $('#screenshotFeedback');
      if (!info) {
        info = document.createElement('div');
        info.id = 'screenshotFeedback';
        info.style.cssText = 'font-size:0.75rem; color:#2fbf71; font-weight:600; margin-top:6px; display:flex; align-items:center; gap:6px;';
        screenshotInput.parentNode.appendChild(info);
      }

      if (!rawFile) {
        info.textContent = '';
        return;
      }

      info.textContent = 'Preparing screenshot...';
      const readyFile = await compressScreenshot(rawFile);
      processedScreenshotFile = readyFile || rawFile;
      const kb = Math.max(1, Math.round(processedScreenshotFile.size / 1024));
      info.textContent = `✓ ${processedScreenshotFile.name} ready (${kb} KB)`;
    });

    $('#paypalBtn')?.addEventListener('click', event => {
      const tg = ($('#telegramInput')?.value || '').trim();
      if (tg.length < 2) {
        event.preventDefault();
        $('#telegramField')?.classList.add('is-invalid');
        $('#telegramInput')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        $('#telegramInput')?.focus();
        toast('Enter your Telegram username first so we know where to send your packs!');
        return;
      }

      const pricing = getPricingBreakdown();
      const paypalUrl = `https://paypal.me/${CONFIG.paypalHandle}/${pricing.usdAmount.toFixed(2)}USD`;
      const paypalBtn = $('#paypalBtn');
      if (paypalBtn) {
        paypalBtn.href = paypalUrl;
      }

      saveCheckoutDraft({ open: true, tabId: 'tab-paypal', paypalInitiated: true });
      const statusBox = $('#paypalStatusBox');
      if (statusBox) statusBox.hidden = false;

      // Immediately log PayPal payment intent to Telegram admins before user switches tabs/apps
      notifyPayPalInitiated();

      // Inside Telegram Mini App WebView, open external browser cleanly for PayPal
      const twa = window.Telegram?.WebApp;
      if (twa?.openLink && twa?.platform && twa.platform !== 'unknown') {
        event.preventDefault();
        twa.openLink(paypalUrl);
      }
    });

    $$('dialog').forEach(dialog => {
      dialog.addEventListener('click', event => {
        if (event.target === dialog) closeDialog(dialog);
      });
      dialog.addEventListener('close', () => {
        if (dialog === checkoutDialog) {
          saveCheckoutDraft({ open: false });
          resetSubmitButton();
        }
        const opener = dialog._opener;
        dialog._opener = null;
        if (opener && document.contains(opener)) opener.focus();
      });
    });

    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      const open = $$('dialog').find(dialog => dialog.open);
      if (open) {
        event.preventDefault();
        closeDialog(open);
      }
    });

    // Reset frozen submit state if mobile browser restores page from bfcache
    window.addEventListener('pageshow', () => {
      resetSubmitButton();
    });

    const form = $('.order');
    form?.addEventListener('submit', async event => {
      event.preventDefault();
      clearCheckoutError();

      if (state.cart.size === 0) {
        toast('Your cart is empty');
        return;
      }

      const telegram = ($('#telegramInput')?.value || '').trim();
      const paymentNote = ($('#paymentNoteInput')?.value || '').trim();
      const rawFile = screenshotInput?.files?.[0] || null;
      const method = getActiveMethodName();

      if (telegram.length < 2) {
        $('#telegramField')?.classList.add('is-invalid');
        $('#telegramInput')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        $('#telegramInput')?.focus();
        toast('Please enter your Telegram username or phone number');
        return;
      }

      if (!rawFile) {
        if (method === 'UPI' && paymentNote.length < 6) {
          $('#screenshotField')?.classList.add('is-invalid');
          $('#screenshotInput')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          toast('Please upload your UPI payment screenshot (or enter your 12-digit UTR below)');
          return;
        }
        if ((method === 'PayPal' || method === 'Crypto') && paymentNote.length < 3) {
          $('#paymentNoteField')?.classList.add('is-invalid');
          $('#paymentNoteInput')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          $('#paymentNoteInput')?.focus();
          toast(
            method === 'PayPal'
              ? 'Please upload screenshot OR enter your PayPal Name / Email / TxID'
              : 'Please upload screenshot OR paste your Crypto TxID'
          );
          return;
        }
      }

      const order = window.saveOrderData();
      const orderRef = order.orderRef || ensureOrderRef();
      const methodField = $('#formMethod');
      if (methodField) methodField.value = method;

      const submitBtn = $('#orderSubmitBtn') || form.querySelector('button[type="submit"]');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Optimizing &amp; Sending Order...';
      }

      try {
        let uploadFile = null;
        if (rawFile) {
          uploadFile = processedScreenshotFile || await compressScreenshot(rawFile);
          processedScreenshotFile = uploadFile;
        }

        const apiFd = new FormData();
        apiFd.append('stage', 'order_submitted');
        apiFd.append('orderRef', orderRef);
        apiFd.append('items', ($('#formItems')?.value || order.items.map(i => i.name).join(', ')));
        apiFd.append('amount', money(order.total));
        if (method === 'PayPal') {
          apiFd.append('usdAmount', `${usd(order.usdAmount)} USD`);
        }
        apiFd.append('method', method);
        apiFd.append('telegram', telegram);
        if (paymentNote) apiFd.append('paymentNote', paymentNote);
        if (uploadFile) apiFd.append('screenshot', uploadFile, uploadFile.name || 'screenshot.jpg');

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 25000);

        let apiOk = false;
        let apiError = '';
        try {
          const res = await fetch(CONFIG.orderApi, {
            method: 'POST',
            body: apiFd,
            signal: controller.signal
          });
          const data = await res.json().catch(() => ({}));
          apiOk = res.ok && !!data.ok;
          if (!apiOk) apiError = data.error || `Server error (${res.status})`;
        } catch (err) {
          apiError = err?.name === 'AbortError'
            ? 'Upload timed out on slow network. Please retry or tap Send on Telegram below.'
            : 'Network error while sending order. Please retry or tap Send on Telegram below.';
        } finally {
          clearTimeout(timeoutId);
        }

        // Best-effort non-blocking backup copy to Netlify Forms (never blocks or masks Telegram delivery)
        try {
          const nfFd = new FormData();
          nfFd.append('form-name', 'desi-orders');
          nfFd.append('subject', `🔥 New DesiTease Payment Order — #${orderRef}`);
          nfFd.append('items', $('#formItems')?.value || order.items.map(i => i.name).join(', '));
          nfFd.append('amount', money(order.total));
          nfFd.append('method', paymentNote ? `${method} (${paymentNote})` : method);
          nfFd.append('telegram', telegram);
          if (uploadFile) nfFd.append('screenshot', uploadFile, uploadFile.name || 'screenshot.jpg');

          const nfCtrl = new AbortController();
          const nfTimer = setTimeout(() => nfCtrl.abort(), 1500);
          await fetch('/', { method: 'POST', body: nfFd, signal: nfCtrl.signal }).catch(() => {});
          clearTimeout(nfTimer);
        } catch {
          /* ignore backup form errors */
        }

        if (apiOk) {
          order.deliveredDirect = true;
          try {
            localStorage.setItem('orderData', JSON.stringify(order));
            localStorage.setItem(CONFIG.orderKey, JSON.stringify(order));
            localStorage.setItem(`desitease.order.${orderRef}`, JSON.stringify(order));
          } catch {}
          saveCheckoutDraft({ open: false, paypalInitiated: false, paymentNote: '' });
          window.location.href = `/success?ref=${encodeURIComponent(orderRef)}`;
          return;
        }

        resetSubmitButton();
        showCheckoutError(apiError || 'Could not deliver order automatically. Tap the blue Telegram button below to send your proof instantly!');
      } catch {
        resetSubmitButton();
        showCheckoutError('Upload could not complete. Please retry or tap the Telegram button below to send your order directly.');
      }
    });
  }

  /* ---------------------------------------------------------
     12. Age gate
     --------------------------------------------------------- */
  function focusableIn(root) {
    return $$('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])', root)
      .filter(el => !el.disabled && el.offsetParent !== null);
  }

  function initAgeGate() {
    const gate = $('#ageGate');
    if (!gate) return;

    let accepted = true;
    document.documentElement.dataset.gate = 'accepted';
    gate.hidden = true;
    gate.setAttribute('aria-hidden', 'true');
    return;

    gate.hidden = false;
    document.body.classList.add('is-gated');
    const enter = $('#gateEnter');
    const behind = $$('body > *').filter(el => el !== gate && el.tagName !== 'SCRIPT');
    behind.forEach(el => {
      try { el.inert = true; } catch (e) { /* focus trap is the fallback */ }
    });

    setTimeout(() => enter?.focus({ preventScroll: true }), 60);

    gate.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const items = focusableIn(gate);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });

    enter?.addEventListener('click', () => {
      try {
        localStorage.setItem(CONFIG.ageKey, '1');
        localStorage.removeItem(CONFIG.ageLegacyKey);
      } catch (e) {
        /* entry is still allowed for this view */
      }
      document.documentElement.dataset.gate = 'accepted';
      gate.hidden = true;
      gate.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('is-gated');
      behind.forEach(el => {
        try { el.inert = false; } catch (e) { /* ignore */ }
      });
      $('.brand')?.focus({ preventScroll: true });
    });
  }

  /* ---------------------------------------------------------
     13. Boot
     --------------------------------------------------------- */
  
  /* ---------------------------------------------------------
     Deal Countdown Timer (Urgency Engine)
     --------------------------------------------------------- */
    /* ---------------------------------------------------------
     Urgency & Scheduled Offers Engine
     --------------------------------------------------------- */
  function isSundayActive() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('offer') === 'sunday' || params.get('sunday') === '1' || params.get('sunday') === 'true') {
      return true;
    }
    if (params.get('offer') === 'normal' || params.get('sunday') === '0' || params.get('sunday') === 'false') {
      return false;
    }

    // Automatically activates on Sundays (starts 00:00:00 Sunday, deactivates Monday 00:00:00)
    return new Date().getDay() === 0;
  }

  function initOfferEngine() {
    const isSunday = isSundayActive();
    const barNormal = $('#barNormal');
    const barSunday = $('#barSunday');
    const megaSundayCallout = $('#megaSundayCallout');
    const megaBadge = $('[data-mega-badge]');
    const megaPrice = $('[data-mega-price]');
    const megaWas = $('[data-mega-was]');
    const megaSave = $('[data-mega-save]');
    const megaBtn = $('#megaBtn');
    

    if (isSunday) {
      // 1. Show Sunday sexy banner, hide normal urgency bar
      if (barNormal) barNormal.hidden = true;
      if (barSunday) barSunday.hidden = false;

      // 2. The 30% is completely gone on The Full Vault!
      if (megaBadge) {
        megaBadge.textContent = '🔥 50% OFF SUNDAY DROP';
        megaBadge.classList.add('is-sunday');
      }
      if (megaPrice) megaPrice.textContent = '₹834';
      if (megaWas) megaWas.textContent = '₹1,668';
      if (megaSave) megaSave.textContent = 'SAVE 50% TODAY';
      if (megaBtn) megaBtn.textContent = 'Get Complete Vault · ₹834';
      if (megaSundayCallout) megaSundayCallout.hidden = false;
      

      // Automatically set SUNDAY50 as active coupon on Sunday
      if (!state.coupon) {
        state.coupon = 'SUNDAY50';
      }

      // Ticking timer to Sunday midnight
      function updateSundayTimer() {
        const now = new Date();
        const midnight = new Date(now);
        midnight.setHours(23, 59, 59, 999);
        const diffSecs = Math.max(0, Math.floor((midnight - now) / 1000));
        const h = Math.floor(diffSecs / 3600);
        const m = Math.floor((diffSecs % 3600) / 60);
        const s = diffSecs % 60;

        const hStr = String(h).padStart(2, '0');
        const mStr = String(m).padStart(2, '0');
        const sStr = String(s).padStart(2, '0');

        const elH = $('#sundayHours');
        const elM = $('#sundayMins');
        const elS = $('#sundaySecs');
        if (elH) elH.textContent = hStr;
        if (elM) elM.textContent = mStr;
        if (elS) elS.textContent = sStr;

        const megaTimer = $('#megaTimerText');
        if (megaTimer) megaTimer.textContent = `${hStr}h ${mStr}m ${sStr}s`;
        const coTimer = $('#coTimerText');
        if (coTimer) coTimer.textContent = `${hStr}h ${mStr}m`;
      }
      updateSundayTimer();
      setInterval(updateSundayTimer, 1000);

    } else {
      // Normal Days (Mon - Sat)
      // 1. Show fake off timer urgency bar, hide Sunday banner
      if (barNormal) barNormal.hidden = false;
      if (barSunday) barSunday.hidden = true;

      // 2. Normal 30% discount is active
      if (megaBadge) {
        megaBadge.textContent = '30% OFF ALL 12 PACKS';
        megaBadge.classList.remove('is-sunday');
      }
      if (megaPrice) megaPrice.textContent = '₹1,668';
      if (megaWas) megaWas.textContent = '₹2,383';
      if (megaSave) megaSave.textContent = 'SAVE 30%';
      if (megaBtn) megaBtn.textContent = 'Get Complete Vault · ₹1,668';
      if (megaSundayCallout) megaSundayCallout.hidden = true;
      

      // If Sunday coupon was saved, clear it for normal days
      if (state.coupon === 'SUNDAY50' || state.coupon === 'SUNDAY' || state.coupon === 'DESI50') {
        state.coupon = null;
        try { sessionStorage.removeItem('dt_coupon'); } catch (e) {}
      }

      // Fake 14m 35s rolling timer
      const DURATION_SECS = 14 * 60 + 35;
      const STORAGE_KEY = 'dt_urgency_expiry_v2';

      let expiry = parseInt(sessionStorage.getItem(STORAGE_KEY) || '0', 10);
      const now = Date.now();

      if (!expiry || expiry <= now) {
        expiry = now + DURATION_SECS * 1000;
        sessionStorage.setItem(STORAGE_KEY, String(expiry));
      }

      function updateFakeTimer() {
        const currentTime = Date.now();
        let remainingSecs = Math.max(0, Math.floor((expiry - currentTime) / 1000));

        if (remainingSecs <= 0) {
          expiry = Date.now() + DURATION_SECS * 1000;
          sessionStorage.setItem(STORAGE_KEY, String(expiry));
          remainingSecs = DURATION_SECS;
        }

        const m = Math.floor(remainingSecs / 60);
        const s = remainingSecs % 60;
        const mStr = String(m).padStart(2, '0');
        const sStr = String(s).padStart(2, '0');

        const elMins = $('#timerMins');
        const elSecs = $('#timerSecs');
        if (elMins) elMins.textContent = mStr;
        if (elSecs) elSecs.textContent = sStr;

        const megaTimer = $('#megaTimerText');
        if (megaTimer) megaTimer.textContent = `${mStr}m ${sStr}s`;
        const coTimer = $('#coTimerText');
        if (coTimer) coTimer.textContent = `${mStr}:${sStr}`;
      }

      updateFakeTimer();
      setInterval(updateFakeTimer, 1000);
    }
  }

  function initDealTimer() {
    initOfferEngine();
  }

  function maybeRestoreCheckout() {
    const draft = readCheckoutDraft();
    if (draft.open && draft.updatedAt && Date.now() - draft.updatedAt <= DRAFT_TTL_MS && state.cart.size > 0) {
      openCheckout({ tabId: draft.tabId || 'tab-upi', preserveScroll: true });
    }
  }

  function boot() {
    initAgeGate();
    initOfferEngine();
    renderStats();
    renderBadges();
    renderMega();
    renderCart();
    bind();
    maybeRestoreCheckout();
    refreshRates().then(renderCart);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
  window.saveOrderData = function() {
    const { items, total, discount, usdAmount } = getCartSummary();
    const method = getActiveMethodName();
    const orderRef = ensureOrderRef();
    const order = {
      orderRef,
      items: items.map(item => ({
        id: item.id,
        name: item.name,
        type: item.type,
        price: item.price
      })),
      total,
      saved: discount,
      usdAmount: Number(usdAmount.toFixed(2)),
      method,
      telegram: $('#telegramInput')?.value.trim() || '',
      paymentNote: $('#paymentNoteInput')?.value.trim() || '',
      date: new Date().toISOString()
    };
    try {
      localStorage.setItem('orderData', JSON.stringify(order));
      localStorage.setItem(CONFIG.orderKey, JSON.stringify(order));
    } catch (e) {}
    return order;
  };

})();
