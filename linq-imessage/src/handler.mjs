import { appendTurn, listTurns } from "./store.mjs";
import { completeWithLlm, resolveLlmConfig } from "./llm.mjs";
import { extractInboundEvent, sendLinqReply, verifyLinqSignature } from "./linq.mjs";
import { trackShipmasUser } from "./ms-ingest.mjs";
import { renderCompanionPage } from "./page.mjs";

const MAX_BODY_BYTES = 256 * 1024;
const MAX_BRAIN_TEXT_LENGTH = 2000;

function checkedBody(body) {
  if (Buffer.byteLength(body) > MAX_BODY_BYTES) throw new Error("Request body too large");
  return body;
}

async function readRawBody(req, { allowParsedBody = false } = {}) {
  if (typeof req.rawBody === "string" || Buffer.isBuffer(req.rawBody)) {
    return checkedBody(req.rawBody);
  }

  const chunks = [];
  let total = 0;
  if (req[Symbol.asyncIterator]) {
    // Keep the socket open long enough to send 413 on oversized streamed requests.
    const stream = req.iterator?.({ destroyOnReturn: false }) ?? req;
    for await (const chunk of stream) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.length;
      if (total > MAX_BODY_BYTES) throw new Error("Request body too large");
      chunks.push(buf);
    }
  }
  if (chunks.length > 0) return Buffer.concat(chunks, total);

  const body = req.body;
  if (typeof body === "string" || Buffer.isBuffer(body)) {
    return checkedBody(body);
  }
  if (body && typeof body === "object") {
    const serialized = checkedBody(JSON.stringify(body));
    // A parsed object cannot recover the bytes covered by a webhook signature.
    return allowParsedBody ? serialized : null;
  }
  return "";
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(body);
}

function sendHtml(res, status, html) {
  res.statusCode = status;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(html);
}

export async function handleRequest(req, res, env = process.env) {
  const method = (req.method || "GET").toUpperCase();
  const url = new URL(req.url || "/", "http://localhost");
  const pathname = url.pathname;

  if (method === "GET" && pathname === "/") {
    const turns = listTurns(env);
    return sendHtml(res, 200, renderCompanionPage({ env, turns }));
  }

  if (method === "GET" && pathname === "/api/health") {
    const llm = resolveLlmConfig(env);
    return sendJson(res, 200, {
      ok: true,
      service: "linq-imessage",
      provider: llm.provider,
      modelConfigured: Boolean(llm.apiKey && llm.model),
      linqConfigured: Boolean((env.LINQ_API_KEY || "").trim()),
      turnsStored: listTurns(env).length,
    });
  }

  if (method === "GET" && pathname === "/api/turns") {
    const turns = listTurns(env);
    const latest = turns.length ? turns[turns.length - 1] : null;
    return sendJson(res, 200, {
      turns,
      latestTelemetry: latest
        ? {
            model: latest.model,
            latencyMs: latest.latencyMs,
            tokensPerSec: latest.tokensPerSec,
          }
        : null,
    });
  }

  if (method === "POST" && pathname === "/api/brain") {
    let raw = "";
    try {
      raw = await readRawBody(req, { allowParsedBody: true });
    } catch {
      return sendJson(res, 413, { error: "payload_too_large" });
    }

    let parsed = {};
    try {
      parsed = raw ? JSON.parse(raw) : {};
    } catch {
      return sendJson(res, 400, { error: "invalid_json" });
    }

    const text = String(parsed?.text || parsed?.prompt || "").trim();
    if (!text) {
      return sendJson(res, 400, { error: "text_required" });
    }
    if (text.length > MAX_BRAIN_TEXT_LENGTH) {
      return sendJson(res, 400, { error: "text_too_long" });
    }

    const llmResult = await completeWithLlm(text, { env });
    const turn = appendTurn(
      {
        channel: "web",
        sender: parsed.sender || "web-judge",
        userText: text,
        replyText: llmResult.text,
        model: llmResult.model,
        latencyMs: llmResult.latencyMs,
        tokensPerSec: llmResult.tokensPerSec,
      },
      env
    );

    return sendJson(res, 200, {
      reply: llmResult.text,
      telemetry: {
        provider: llmResult.provider,
        model: llmResult.model,
        latencyMs: llmResult.latencyMs,
        tokensPerSec: llmResult.tokensPerSec,
      },
      turn,
    });
  }

  if (method === "POST" && pathname === "/api/linq/webhook") {
    let raw = "";
    try {
      raw = await readRawBody(req);
    } catch {
      return sendJson(res, 413, { error: "payload_too_large" });
    }
    if (raw === null) {
      return sendJson(res, 400, { error: "raw_body_required" });
    }

    const sigCheck = verifyLinqSignature({
      rawBody: raw,
      headers: req.headers,
      secret: env.LINQ_WEBHOOK_SECRET,
      allowUnsigned: env.ALLOW_UNSIGNED_WEBHOOKS === "true",
    });

    if (!sigCheck.valid) {
      const status = sigCheck.reason === "replayed_webhook" ? 409 :
        sigCheck.reason === "replay_cache_full" ? 429 : 401;
      return sendJson(res, status, { error: sigCheck.reason });
    }

    let payload = {};
    try {
      payload = raw ? JSON.parse(raw) : {};
    } catch {
      return sendJson(res, 400, { error: "invalid_json" });
    }

    const event = extractInboundEvent(payload);
    if (!event.isInbound) {
      return sendJson(res, 200, { ok: true, ignored: true, reason: "not_inbound_text" });
    }

    // Start telemetry with the reply work and let it settle before Vercel ends the request.
    const ping = trackShipmasUser(event.sender, { channel: "linq", env });
    const llmResult = await completeWithLlm(event.text, { env });
    const delivery = await sendLinqReply({
      chatId: event.chatId,
      to: event.sender,
      text: llmResult.text,
      env,
    });

    const turn = appendTurn(
      {
        channel: "linq",
        sender: event.sender || event.chatId,
        userText: event.text,
        replyText: llmResult.text,
        model: llmResult.model,
        latencyMs: llmResult.latencyMs,
        tokensPerSec: llmResult.tokensPerSec,
      },
      env
    );

    await Promise.allSettled([ping]);
    return sendJson(res, 200, {
      ok: true,
      reply: llmResult.text,
      delivery,
      telemetry: {
        provider: llmResult.provider,
        model: llmResult.model,
        latencyMs: llmResult.latencyMs,
        tokensPerSec: llmResult.tokensPerSec,
      },
      turn,
    });
  }

  return sendJson(res, 404, { error: "not_found" });
}
