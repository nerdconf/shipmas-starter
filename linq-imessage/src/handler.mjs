import { appendTurn, listTurns } from "./store.mjs";
import { completeWithLlm, resolveLlmConfig } from "./llm.mjs";
import { extractInboundEvent, sendLinqReply, verifyLinqSignature } from "./linq.mjs";
import { trackShipmasUser } from "./ms-ingest.mjs";
import { renderCompanionPage } from "./page.mjs";

const MAX_BODY_BYTES = 256 * 1024;

async function readRawBody(req) {
  if (typeof req.rawBody === "string") return req.rawBody;
  if (Buffer.isBuffer(req.rawBody)) return req.rawBody.toString("utf8");

  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_BODY_BYTES) {
      throw new Error("Request body too large");
    }
    chunks.push(buf);
  }
  if (chunks.length > 0) {
    return Buffer.concat(chunks).toString("utf8");
  }
  if (req.body && typeof req.body === "object") {
    return JSON.stringify(req.body);
  }
  if (typeof req.body === "string") {
    return req.body;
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
      raw = await readRawBody(req);
    } catch {
      return sendJson(res, 413, { error: "payload_too_large" });
    }

    let parsed = {};
    try {
      parsed = raw ? JSON.parse(raw) : {};
    } catch {
      return sendJson(res, 400, { error: "invalid_json" });
    }

    const text = String(parsed.text || parsed.prompt || "").trim();
    if (!text) {
      return sendJson(res, 400, { error: "text_required" });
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

    const signatureHeader =
      req.headers["x-linq-signature"] ||
      req.headers["x-webhook-signature"] ||
      req.headers["x-hub-signature-256"] ||
      "";
    const timestampHeader =
      req.headers["x-linq-timestamp"] ||
      req.headers["x-webhook-timestamp"] ||
      "";

    const sigCheck = verifyLinqSignature({
      rawBody: raw,
      signatureHeader,
      timestampHeader,
      secret: env.LINQ_WEBHOOK_SECRET,
      nodeEnv: env.NODE_ENV,
    });

    if (!sigCheck.valid) {
      return sendJson(res, 401, { error: "invalid_signature", reason: sigCheck.reason });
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

    // Fire-and-forget Merry Shipmas telemetry ping (channel: "linq").
    void trackShipmasUser(event.sender || event.chatId, { channel: "linq", env });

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
