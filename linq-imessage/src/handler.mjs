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

function resolvePathname(req) {
  const url = new URL(req.url || "/", "http://localhost");
  const forwarded = url.searchParams.get("__path");
  if ((url.pathname === "/api/index" || url.pathname === "/api/index.mjs") && forwarded !== null) {
    return forwarded.startsWith("/") ? forwarded : `/${forwarded}`;
  }
  return url.pathname;
}

export async function handleRequest(req, res, env = process.env) {
  const method = (req.method || "GET").toUpperCase();
  const pathname = resolvePathname(req);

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
      linqConfigured: Boolean(
        (env.LINQ_API_KEY || "").trim() &&
          (env.LINQ_API_KEY || "").trim() !== "your-linq-api-key"
      ),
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
      if (sigCheck.reason === "replayed_webhook") {
        // Return 200 on already-processed delivery IDs per Standard Webhooks idempotency.
        return sendJson(res, 200, { ok: true, duplicate: true });
      }
      console.warn(`[linq-webhook] rejected signature: ${sigCheck.reason}`);
      const status = sigCheck.reason === "replay_cache_full" ? 429 : 401;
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
    const webhookLlmTimeoutMs = Number(env.WEBHOOK_LLM_TIMEOUT_MS || 6000);
    const llmResult = await completeWithLlm(event.text, {
      env,
      timeoutMs: Number.isFinite(webhookLlmTimeoutMs) && webhookLlmTimeoutMs > 0 ? webhookLlmTimeoutMs : 6000,
    });
    if (llmResult.error) {
      console.error(`[linq-webhook] llm error (${llmResult.provider}): ${llmResult.error}`);
    }

    const delivery = await sendLinqReply({
      chatId: event.chatId,
      to: event.sender,
      text: llmResult.text,
      env,
    });
    if (!delivery.sent && delivery.reason !== "no_api_key") {
      console.error(
        `[linq-webhook] delivery failed: status=${delivery.status ?? "none"} code=${delivery.code ?? delivery.reason ?? "unknown"}`
      );
    }

    const shouldRecordTurn = delivery.sent || delivery.reason === "no_api_key";
    const turn = shouldRecordTurn
      ? appendTurn(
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
        )
      : null;

    const [pingOutcome] = await Promise.allSettled([ping]);
    if (pingOutcome.status === "fulfilled" && !pingOutcome.value?.sent && pingOutcome.value?.reason !== "missing_config") {
      console.warn(
        `[linq-webhook] shipmas telemetry failed: status=${pingOutcome.value?.status ?? "none"} reason=${pingOutcome.value?.reason ?? "http_error"}`
      );
    }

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
