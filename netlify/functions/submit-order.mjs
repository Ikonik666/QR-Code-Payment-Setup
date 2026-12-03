/**
 * DesiTease Storefront — Serverless Order & Pre-Payment Notification Endpoint
 *
 * Handles:
 *  - stage="paypal_initiated": Instant pre-payment lock alert when buyer opens PayPal
 *  - stage="order_submitted": Full order + compressed screenshot forwarding to Telegram admins
 *
 * Secrets (TELEGRAM_BOT_TOKEN, TELEGRAM_ADMIN_IDS) live strictly in Netlify Env Vars.
 */

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getEnv(name) {
  if (typeof Netlify !== "undefined" && Netlify?.env?.get) {
    return Netlify.env.get(name) || process.env[name] || "";
  }
  return process.env[name] || "";
}

function normalizeTelegramHandle(raw) {
  const cleaned = String(raw || "").trim().replace(/^@+/, "");
  // Telegram public usernames: 5-32 chars, letters/digits/underscores, starting with a letter
  return /^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(cleaned) ? cleaned : null;
}

function istTimestamp() {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date()) + " IST";
  } catch {
    return new Date().toISOString();
  }
}

function buildMessage({ stage, orderRef, items, amount, usdAmount, method, telegram, paymentNote, locationText }) {
  const isInit = stage === "paypal_initiated";
  const header = isInit
    ? "🟡 <b>PAYPAL CHECKOUT OPENED (PRE-PAYMENT)</b>"
    : `🚨 <b>NEW WEBSITE ORDER — ${escapeHtml(method || "PAYMENT")}</b>`;

  const lines = [
    header,
    "",
    orderRef ? `🆔 <b>Order Ref:</b> <code>${escapeHtml(orderRef)}</code>` : null,
    `👤 <b>Telegram:</b> <code>${escapeHtml(telegram || "Not provided")}</code>`,
    `💳 <b>Method:</b> <b>${escapeHtml(method || "UPI")}</b>`,
    `💰 <b>Amount:</b> <b>${escapeHtml(amount || "—")}</b>${usdAmount ? ` (${escapeHtml(usdAmount)})` : ""}`,
    `📦 <b>Packs Selected:</b>\n${escapeHtml(items || "Not specified")}`,
    paymentNote ? `🧾 <b>Payment Note / TxID:</b> <code>${escapeHtml(paymentNote)}</code>` : null,
    locationText ? `🌍 <b>Location:</b> ${escapeHtml(locationText)}` : null,
    `🕒 <b>Time:</b> ${escapeHtml(istTimestamp())}`,
    "",
    isInit
      ? "<i>ℹ️ Buyer was just redirected to PayPal. Even if they forget to return &amp; submit proof, you can verify their PayPal payment against these packs above.</i>"
      : "<i>⚡ Verify screenshot / payment and deliver private vault invite links!</i>",
  ].filter(Boolean);

  return lines.join("\n");
}

async function sendTextMessage(token, chatId, text, replyMarkup) {
  const payload = {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
  };
  if (replyMarkup) payload.reply_markup = replyMarkup;

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(`sendMessage failed (${res.status}): ${data.description || "unknown error"}`);
  }
  return data;
}

async function sendMediaWithFallback(token, chatId, caption, file, replyMarkup) {
  const safeCaption = caption.length > 1000 ? caption.slice(0, 997) + "..." : caption;
  const filename = file.name || "payment-proof.jpg";
  const buffer = await file.arrayBuffer();
  const contentType = file.type || "image/jpeg";

  // 1. Try sendPhoto first (best mobile preview)
  for (const [endpoint, fieldName] of [
    ["sendPhoto", "photo"],
    ["sendDocument", "document"],
  ]) {
    try {
      const fd = new FormData();
      fd.append("chat_id", String(chatId));
      fd.append("caption", safeCaption);
      fd.append("parse_mode", "HTML");
      if (replyMarkup) fd.append("reply_markup", JSON.stringify(replyMarkup));
      fd.append(fieldName, new Blob([buffer], { type: contentType }), filename);

      const res = await fetch(`https://api.telegram.org/bot${token}/${endpoint}`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) return data;
    } catch {
      // fall through to next method
    }
  }

  // 2. Final fallback: always deliver the order text so admin is never left blind
  return sendTextMessage(
    token,
    chatId,
    caption + "\n\n⚠️ <i>Note: Image upload could not be attached to Telegram; please ask customer on Telegram for screenshot if needed.</i>",
    replyMarkup
  );
}

export default async (req, context) => {
  if (req.method !== "POST") {
    return Response.json({ ok: false, error: "Method not allowed" }, { status: 405 });
  }

  const botToken = getEnv("TELEGRAM_BOT_TOKEN");
  const adminIdsRaw = getEnv("TELEGRAM_ADMIN_IDS");
  const adminIds = adminIdsRaw
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);

  if (!botToken || adminIds.length === 0) {
    return Response.json(
      { ok: false, error: "Order notification backend is not configured." },
      { status: 500 }
    );
  }

  let stage = "order_submitted";
  let orderRef = "";
  let items = "";
  let amount = "";
  let usdAmount = "";
  let method = "";
  let telegram = "";
  let paymentNote = "";
  let screenshotFile = null;
  let botField = "";

  const contentType = req.headers.get("content-type") || "";
  try {
    if (contentType.includes("application/json")) {
      const body = await req.json();
      stage = String(body.stage || "order_submitted");
      orderRef = String(body.orderRef || "");
      items = String(body.items || "");
      amount = String(body.amount || "");
      usdAmount = String(body.usdAmount || "");
      method = String(body.method || "");
      telegram = String(body.telegram || "");
      paymentNote = String(body.paymentNote || "");
      botField = String(body["bot-field"] || "");
    } else {
      const fd = await req.formData();
      stage = String(fd.get("stage") || "order_submitted");
      orderRef = String(fd.get("orderRef") || "");
      items = String(fd.get("items") || "");
      amount = String(fd.get("amount") || "");
      usdAmount = String(fd.get("usdAmount") || "");
      method = String(fd.get("method") || "");
      telegram = String(fd.get("telegram") || "");
      paymentNote = String(fd.get("paymentNote") || "");
      botField = String(fd.get("bot-field") || "");
      const file = fd.get("screenshot");
      if (file && typeof file === "object" && "arrayBuffer" in file && file.size > 0) {
        screenshotFile = file;
      }
    }
  } catch (err) {
    return Response.json({ ok: false, error: "Invalid request payload." }, { status: 400 });
  }

  // Quietly drop honeypot bot spam
  if (botField.trim()) {
    return Response.json({ ok: true, orderRef });
  }

  if (!items.trim() || !telegram.trim()) {
    return Response.json(
      { ok: false, error: "Missing packs or Telegram username." },
      { status: 400 }
    );
  }

  const city = context?.geo?.city;
  const country = context?.geo?.country?.name || context?.geo?.country?.code;
  const locationText = [city, country].filter(Boolean).join(", ");

  const cleanHandle = normalizeTelegramHandle(telegram);
  const replyMarkup = cleanHandle
    ? {
        inline_keyboard: [
          [{ text: `💬 Message @${cleanHandle}`, url: `https://t.me/${cleanHandle}` }],
        ],
      }
    : undefined;

  const messageText = buildMessage({
    stage,
    orderRef,
    items,
    amount,
    usdAmount,
    method,
    telegram,
    paymentNote,
    locationText,
  });

  const results = await Promise.allSettled(
    adminIds.map((chatId) =>
      screenshotFile
        ? sendMediaWithFallback(botToken, chatId, messageText, screenshotFile, replyMarkup)
        : sendTextMessage(botToken, chatId, messageText, replyMarkup)
    )
  );

  const succeeded = results.filter((r) => r.status === "fulfilled").length;
  if (succeeded === 0) {
    const firstErr = results[0]?.reason?.message || "Telegram delivery failed";
    console.error("All admin notifications failed:", firstErr);
    return Response.json(
      { ok: false, error: "Could not deliver order notification. Please contact @DesiTease_4." },
      { status: 502 }
    );
  }

  return Response.json({
    ok: true,
    orderRef,
    deliveredTo: succeeded,
  });
};

export const config = {
  path: "/api/submit-order",
  method: ["POST"],
};
