import crypto from "node:crypto";

const DEFAULT_LINQ_API_BASE_URL = "https://api.linqapp.com/api/partner/v3";
const WEBHOOK_WINDOW_SECONDS = 300;
const MAX_REPLAY_ENTRIES = 4096;
const seenWebhooks = new Map();

function decodeBase64(value) {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return null;
  const decoded = Buffer.from(value, "base64");
  const canonical = decoded.toString("base64");
  return value === canonical || value === canonical.replace(/=+$/, "") ? decoded : null;
}

function safeEqual(actual, expected) {
  return actual?.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function withinWindow(timestamp, now) {
  return Number.isFinite(timestamp) && Math.abs(now - timestamp) <= WEBHOOK_WINDOW_SECONDS;
}

function claimWebhook(id, timestamp, now) {
  for (const [key, expiry] of seenWebhooks) {
    if (expiry < now) seenWebhooks.delete(key);
  }
  if (seenWebhooks.has(id)) return { valid: false, reason: "replayed_webhook" };
  if (seenWebhooks.size >= MAX_REPLAY_ENTRIES) {
    return { valid: false, reason: "replay_cache_full" };
  }
  // Keep future-dated deliveries until their signed timestamp also expires.
  seenWebhooks.set(id, Math.max(now, timestamp) + WEBHOOK_WINDOW_SECONDS);
  return { valid: true };
}

/**
 * Verify the exact request bytes and claim each signed delivery once per process.
 */
export function verifyLinqSignature({
  rawBody, headers = {}, secret, allowUnsigned = false, now = Math.floor(Date.now() / 1000),
}) {
  const trimmedSecret = String(secret || "").trim();
  if (!trimmedSecret) {
    return allowUnsigned
      ? { valid: true }
      : { valid: false, reason: "missing_webhook_secret" };
  }

  const normalizedHeaders = {};
  for (const [k, v] of Object.entries(headers || {})) {
    normalizedHeaders[k.toLowerCase()] = v;
  }

  const id = normalizedHeaders["webhook-id"];
  const timestamp = normalizedHeaders["webhook-timestamp"];
  const signature = normalizedHeaders["webhook-signature"];
  if (id !== undefined || timestamp !== undefined || signature !== undefined) {
    // Partial or invalid Standard Webhooks headers must never trigger legacy verification.
    if (typeof id !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(id) ||
        typeof timestamp !== "string" || !/^\d{1,12}$/.test(timestamp) ||
        typeof signature !== "string") {
      return { valid: false, reason: "invalid_webhook_headers" };
    }
    const signedAt = Number(timestamp);
    if (!withinWindow(signedAt, now)) return { valid: false, reason: "stale_webhook" };
    const key = trimmedSecret.startsWith("whsec_") && decodeBase64(trimmedSecret.slice(6));
    if (!key) return { valid: false, reason: "invalid_webhook_secret" };

    const expected = crypto.createHmac("sha256", key)
      .update(`${id}.${timestamp}.`).update(rawBody).digest();
    const valid = signature.trim().split(/\s+/).some((entry) =>
      entry.startsWith("v1,") && safeEqual(decodeBase64(entry.slice(3)), expected)
    );
    if (!valid) return { valid: false, reason: "signature_mismatch" };
    return claimWebhook(id, signedAt, now);
  }

  // The documented v2 fallback signs only the body with the old plaintext secret.
  // Use its signed created_at, not the unsigned X-Webhook-Timestamp header.
  const legacy = normalizedHeaders["x-webhook-signature"];
  if (trimmedSecret.startsWith("whsec_") || typeof legacy !== "string" ||
      !/^(?:sha256=)?[0-9a-f]{64}$/i.test(legacy)) {
    return { valid: false, reason: "missing_signature_header" };
  }
  const expected = crypto.createHmac("sha256", trimmedSecret).update(rawBody).digest();
  if (!safeEqual(Buffer.from(legacy.replace(/^sha256=/i, ""), "hex"), expected)) {
    return { valid: false, reason: "signature_mismatch" };
  }
  let createdAt;
  try {
    createdAt = JSON.parse(rawBody)?.created_at;
  } catch {
    return { valid: false, reason: "invalid_webhook_body" };
  }
  const signedAt = typeof createdAt === "string" ? Date.parse(createdAt) / 1000 : NaN;
  if (!withinWindow(signedAt, now)) return { valid: false, reason: "stale_webhook" };
  return claimWebhook(`legacy:${expected.toString("hex")}`, signedAt, now);
}

/**
 * Normalizes inbound Linq webhook payloads and filters out outbound echo events.
 */
export function extractInboundEvent(payload) {
  const eventType = String(payload?.event_type || payload?.event || payload?.type || "message.received").toLowerCase();
  const data = payload?.data || payload || {};
  const msg = data?.message || data;
  const senderHandle = data?.sender_handle ?? msg?.sender_handle;
  const parts = Array.isArray(msg?.parts) ? msg.parts : [];

  const isFromMe = eventType === "message.sent" ||
    data?.direction === "outbound" || msg?.direction === "outbound" ||
    senderHandle?.is_me === true || msg?.is_from_me === true ||
    msg?.from_me === true || data?.is_from_me === true;

  const partsText = parts
    .filter((p) => (p?.type === "text" || p?.type === "link") && p?.value)
    .map((p) => p.value)
    .join("\n");

  const text = String(
    msg?.text ||
    msg?.body ||
    partsText ||
    data?.text ||
    ""
  ).trim();

  const sender = String(
    senderHandle?.handle ??
    msg?.from ??
    msg?.sender ??
    data?.from ??
    data?.from_phone ??
    ""
  ).trim();

  const chatId =
    data?.chat?.id ??
    data?.chat_id ??
    msg?.chat_id ??
    payload?.chat_id ??
    "";

  return {
    eventType,
    isFromMe,
    isInbound: eventType === "message.received" && !isFromMe && Boolean(text),
    text,
    sender,
    chatId,
  };
}

/**
 * Sends a text reply back through the Linq API.
 * Never throws on missing local dev key so local smoke tests work offline.
 */
export async function sendLinqReply({ chatId = "", to, text, env = process.env }) {
  const apiKey = (env.LINQ_API_KEY || "").trim();
  const apiBaseUrl = (env.LINQ_API_BASE_URL || DEFAULT_LINQ_API_BASE_URL).replace(/\/+$/, "");

  if (chatId !== "" && (typeof chatId !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(chatId))) {
    return { sent: false, reason: "invalid_chat_id" };
  }
  if (!chatId && !to) {
    return { sent: false, reason: "missing_recipient" };
  }
  if (!apiKey || apiKey === "your-linq-api-key") {
    return { sent: false, reason: "no_api_key" };
  }

  const endpoint = chatId
    ? `${apiBaseUrl}/chats/${encodeURIComponent(chatId)}/messages`
    : `${apiBaseUrl}/messages`;

  const message = { parts: [{ type: "text", value: text }] };
  const body = chatId ? { message } : { to: [to], message };

  const replyTimeoutMs = Number(env.LINQ_REPLY_TIMEOUT_MS || 3500);
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    Number.isFinite(replyTimeoutMs) && replyTimeoutMs > 0 ? replyTimeoutMs : 3500
  );

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (response.ok) {
      return { sent: true, status: response.status };
    }
    const rawErr = await response.text().catch(() => "");
    let code = null;
    try {
      const parsed = JSON.parse(rawErr);
      code = parsed?.code ?? parsed?.error?.code ?? null;
    } catch {}
    return {
      sent: false,
      status: response.status,
      ...(code !== null ? { code } : {}),
      error: rawErr.slice(0, 160) || `HTTP ${response.status}`,
    };
  } catch (err) {
    return { sent: false, reason: err instanceof Error ? err.message : "network_error" };
  } finally {
    clearTimeout(timer);
  }
}
