import crypto from "node:crypto";

const DEFAULT_LINQ_API_BASE_URL = "https://api.linqapp.com/api/partner/v2";

function safeEqualHex(a, b) {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifies Linq webhook HMAC-SHA256 signatures.
 * Accepts both raw-body HMAC and "<timestamp>.<rawBody>" HMAC formats.
 */
export function verifyLinqSignature({ rawBody, signatureHeader, timestampHeader, secret, nodeEnv = process.env.NODE_ENV }) {
  const trimmedSecret = String(secret || "").trim();
  if (!trimmedSecret) {
    if (nodeEnv === "production") {
      return { valid: false, reason: "missing_webhook_secret" };
    }
    return { valid: true, reason: "dev_bypass_no_secret" };
  }

  const rawSig = String(signatureHeader || "").trim();
  if (!rawSig) {
    return { valid: false, reason: "missing_signature_header" };
  }

  const normalized = rawSig.replace(/^sha256=/i, "").toLowerCase();
  const bodyExpected = crypto.createHmac("sha256", trimmedSecret).update(rawBody).digest("hex");
  if (safeEqualHex(normalized, bodyExpected)) {
    return { valid: true, reason: "body_hmac" };
  }

  if (timestampHeader) {
    const tsPayload = `${timestampHeader}.${rawBody}`;
    const tsExpected = crypto.createHmac("sha256", trimmedSecret).update(tsPayload).digest("hex");
    if (safeEqualHex(normalized, tsExpected)) {
      return { valid: true, reason: "timestamp_body_hmac" };
    }
  }

  return { valid: false, reason: "signature_mismatch" };
}

/**
 * Normalizes inbound Linq webhook payloads and filters out outbound echo events.
 */
export function extractInboundEvent(payload) {
  const eventType = String(payload?.event_type || payload?.event || payload?.type || "message.received").toLowerCase();
  const data = payload?.data || payload || {};
  const msg = data?.message || data;

  const isFromMe = Boolean(
    msg?.is_from_me ??
    msg?.from_me ??
    data?.is_from_me ??
    eventType.includes("sent")
  );

  const text = String(
    msg?.text ??
    msg?.body ??
    msg?.parts?.find((p) => p?.type === "text")?.value ??
    data?.text ??
    ""
  ).trim();

  const sender = String(
    msg?.from ??
    msg?.sender_handle?.handle ??
    msg?.sender ??
    data?.from ??
    data?.from_phone ??
    ""
  ).trim();

  const chatId = String(
    data?.chat_id ??
    msg?.chat_id ??
    payload?.chat_id ??
    ""
  ).trim();

  return {
    eventType,
    isFromMe,
    isInbound: !isFromMe && Boolean(text),
    text,
    sender,
    chatId,
  };
}

/**
 * Sends a text reply back through the Linq API.
 * Never throws on missing local dev key so local smoke tests work offline.
 */
export async function sendLinqReply({ chatId, to, text, env = process.env }) {
  const apiKey = (env.LINQ_API_KEY || "").trim();
  const apiBaseUrl = (env.LINQ_API_BASE_URL || DEFAULT_LINQ_API_BASE_URL).replace(/\/+$/, "");

  if (!apiKey) {
    return { sent: false, reason: "no_api_key" };
  }

  const endpoint = chatId
    ? `${apiBaseUrl}/chats/${encodeURIComponent(chatId)}/messages`
    : `${apiBaseUrl}/messages`;

  const body = chatId
    ? { message: { parts: [{ type: "text", value: text }] } }
    : { to, text };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);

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
    return { sent: response.ok, status: response.status };
  } catch (err) {
    return { sent: false, reason: err instanceof Error ? err.message : "network_error" };
  } finally {
    clearTimeout(timer);
  }
}
