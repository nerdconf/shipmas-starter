import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { handleFetchRequest } from "../api/index.mjs";
import { handleRequest } from "../src/handler.mjs";
import { extractInboundEvent, sendLinqReply, verifyLinqSignature } from "../src/linq.mjs";
import { renderCompanionPage } from "../src/page.mjs";
import { anonymizeSender, resetStore } from "../src/store.mjs";

const sender = "+14155550100"; // Reserved fictional number.
const publicPhone = "+14155550199"; // Reserved fictional number.
const signingKey = Buffer.from("test fixture used only for local smoke");
const secret = "whsec_" + signingKey.toString("base64");
const ingestKey = "test-ingest-key";

function sign(raw, id, timestamp = Math.floor(Date.now() / 1000)) {
  const mac = crypto.createHmac("sha256", signingKey)
    .update(id + "." + timestamp + ".").update(raw).digest("base64");
  return {
    "webhook-id": id,
    "webhook-timestamp": String(timestamp),
    "webhook-signature": "v1," + mac,
  };
}

async function listen(t, handler) {
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return "http://127.0.0.1:" + server.address().port;
}

function post(base, path, body, headers = {}) {
  return fetch(base + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body,
  });
}

test("serves the companion page and replies to signed Linq v3 events", async (t) => {
  const ingestCalls = [];
  const llmCalls = [];
  const linqCalls = [];
  let completedPings = 0;

  const mockBase = await listen(t, async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString("utf8");
    const body = JSON.parse(raw);
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/api/v1/public/users") {
      ingestCalls.push({ headers: req.headers, body, raw });
      // Return telemetry after the mock LLM and Linq replies.
      await delay(75);
      completedPings++;
      res.end(JSON.stringify({ ok: true }));
    } else if (req.url === "/v1/chat/completions") {
      llmCalls.push(body);
      res.end(JSON.stringify({
        model: body.model,
        usage: { completion_tokens: 16 },
        choices: [{ message: { content: "Booked a table. Reply YES to confirm." } }],
      }));
    } else if (req.url.startsWith("/api/partner/v3/")) {
      linqCalls.push({ path: req.url, auth: req.headers.authorization, body });
      res.statusCode = 201;
      res.end(JSON.stringify({ ok: true }));
    } else {
      res.statusCode = 404;
      res.end("{}");
    }
  });
  const env = {
    APP_TITLE: "Smoke Test Linq Agent",
    NEXT_PUBLIC_LINQ_PHONE: publicPhone,
    NEXT_PUBLIC_FETCH_HANDLE: "@example-agent",
    MS_PROJECT_SLUG: "smoke-linq",
    MS_PROJECT_ID: "proj_smoke_123",
    MS_INGEST_KEY: ingestKey,
    MS_USERS_ENDPOINT: mockBase + "/api/v1/public/users",
    NEBIUS_API_KEY: "test-nebius-key",
    NEBIUS_BASE_URL: mockBase + "/v1",
    NEBIUS_MODEL_ID: "meta-llama/Meta-Llama-3.1-8B-Instruct",
    LINQ_API_KEY: "test-linq-key",
    LINQ_API_BASE_URL: mockBase + "/api/partner/v3",
    LINQ_WEBHOOK_SECRET: secret,
  };
  resetStore(env);
  const appBase = await listen(t, (req, res) => handleRequest(req, res, env));
  const home = await fetch(appBase + "/");
  assert.equal(home.status, 200);
  const html = await home.text();
  assert.ok(html.includes('src="https://app.merryshipmas.com/u.js" data-project="smoke-linq"'));
  assert.ok(html.includes("sms:" + publicPhone + "?&amp;body=START"));
  assert.ok(html.includes("https://asi1.ai/ai/example-agent"));
  assert.doesNotMatch(renderCompanionPage({ env: { MS_PROJECT_SLUG: " " } }), /\/u\.js/);

  const health = await (await fetch(appBase + "/api/health")).json();
  assert.equal(health.ok, true);
  assert.equal(health.modelConfigured, true);

  const webhookPath = "/api/linq/webhook";
  const received = (index) => ({
    event_type: "message.received",
    data: {
      // Omit the chat ID once to exercise the v3 /messages fallback.
      chat: index === 6 ? undefined : { id: "chat_" + index },
      direction: "inbound",
      sender_handle: { handle: sender, is_me: false },
      parts: [{ type: "text", value: "Résumé " + index + ": email me at alice@example.com or call " + publicPhone }],
    },
  });
  const firstBody = JSON.stringify(received(1), null, 2) + "\n";
  const tampered = await post(appBase, webhookPath, firstBody.trim(), sign(firstBody, "tampered"));
  assert.equal(tampered.status, 401);
  await tampered.text();

  for (let i = 1; i <= 6; i++) {
    const raw = JSON.stringify(received(i), null, 2) + "\n";
    const signed = sign(raw, "inbound_" + i);
    // Standard Webhooks may send multiple signatures during rotation.
    signed["webhook-signature"] = "v1,not-a-match " + signed["webhook-signature"];
    const response = await post(appBase, webhookPath, raw, signed);
    const result = await response.json();
    assert.equal(response.status, 200, JSON.stringify(result));
    assert.equal(result.delivery.sent, true);
    assert.equal(result.telemetry.model, env.NEBIUS_MODEL_ID);
    assert.equal(completedPings, i, "response arrived before telemetry settled");
  }
  const duplicate = await post(appBase, webhookPath, firstBody, sign(firstBody, "inbound_1"));
  assert.equal(duplicate.status, 200);
  assert.deepEqual(await duplicate.json(), { ok: true, duplicate: true });

  for (const [i, override] of [
    { direction: "outbound" },
    { sender_handle: { handle: sender, is_me: true } },
  ].entries()) {
    const event = received(i);
    Object.assign(event.data, override);
    const raw = JSON.stringify(event);
    const ignored = await post(appBase, webhookPath, raw, sign(raw, "outbound_" + i));
    assert.equal((await ignored.json()).ignored, true);
  }

  const turns = (await (await fetch(appBase + "/api/turns")).json()).turns;
  assert.equal(turns.length, 5);
  const serialized = JSON.stringify(turns);
  for (const rawPii of ["alice@example.com", publicPhone, sender]) {
    assert.ok(!serialized.includes(rawPii), "transcript exposed raw PII");
  }
  assert.match(serialized, /\[redacted-email\]/);
  assert.match(serialized, /\[redacted-phone\]/);
  assert.match(turns[0].senderTag, /^user-[a-f0-9]{24}$/);
  assert.equal(turns[0].senderTag, turns[4].senderTag);
  assert.notEqual(turns[0].senderTag, anonymizeSender(sender, { MS_INGEST_KEY: "a-different-test-key" }));

  assert.equal(ingestCalls.length, 6);
  for (const ping of ingestCalls) {
    assert.ok(!ping.raw.includes(sender), "ingest payload exposed the raw sender");
    assert.equal(ping.headers["x-ms-ingest-key"], ingestKey);
    assert.deepEqual(ping.body, {
      project_id: "proj_smoke_123",
      channel: "linq",
      hashed_person_id: "u_b173003c7b7835f72e9ae675",
    });
  }
  assert.equal(llmCalls.length, 6);
  assert.equal(llmCalls[0].model, env.NEBIUS_MODEL_ID);
  assert.equal(linqCalls.length, 6);
  const message = { parts: [{ type: "text", value: "Booked a table. Reply YES to confirm." }] };
  assert.deepEqual(linqCalls[0], {
    path: "/api/partner/v3/chats/chat_1/messages",
    auth: "Bearer test-linq-key",
    body: { message },
  });
  assert.deepEqual(linqCalls.at(-1), {
    path: "/api/partner/v3/messages",
    auth: "Bearer test-linq-key",
    body: { to: [sender], message },
  });
  assert.deepEqual(await sendLinqReply({ chatId: "../other", to: sender, text: "No", env }), {
    sent: false, reason: "invalid_chat_id",
  });
  assert.equal(linqCalls.length, 6);
});

test("fails closed and accepts unsigned webhooks only with the explicit opt-in", async (t) => {
  const env = { NODE_ENV: "development" };
  const base = await listen(t, (req, res) => handleRequest(req, res, env));
  const path = "/api/linq/webhook";
  const body = JSON.stringify({ event_type: "message.sent" });
  assert.equal((await post(base, path, body)).status, 401);
  env.ALLOW_UNSIGNED_WEBHOOKS = "true";
  assert.equal((await post(base, path, body)).status, 200);
  env.LINQ_WEBHOOK_SECRET = secret;
  assert.equal((await post(base, path, body)).status, 401);
});

test("rejects stale and future signatures and prevents legacy fallback on partial headers", () => {
  const now = Math.floor(Date.now() / 1000);
  const rawBody = JSON.stringify({ created_at: new Date(now * 1000).toISOString() });
  const verify = (headers) => verifyLinqSignature({ rawBody, headers, secret, now });
  assert.equal(verify(sign(rawBody, "old", now - 301)).reason, "stale_webhook");
  assert.equal(verify(sign(rawBody, "future", now + 301)).reason, "stale_webhook");

  const oldSecret = "test-legacy-key";
  const legacy = (body) => "sha256=" + crypto.createHmac("sha256", oldSecret).update(body).digest("hex");
  const legacyHeaders = { "x-webhook-signature": legacy(rawBody) };
  const check = (headers, raw = rawBody) =>
    verifyLinqSignature({ rawBody: raw, headers, secret: oldSecret, now });
  assert.equal(check({ ...legacyHeaders, "webhook-id": "partial" }).reason, "invalid_webhook_headers");
  assert.equal(check({ "x-linq-signature": legacy(rawBody) }).valid, false);
  assert.equal(check(legacyHeaders).valid, true);
  assert.equal(check(legacyHeaders).reason, "replayed_webhook");
  const stale = JSON.stringify({ created_at: new Date((now - 301) * 1000).toISOString() });
  assert.equal(check({
    "x-webhook-signature": legacy(stale),
    "x-webhook-timestamp": String(now),
  }, stale).reason, "stale_webhook");
});

test("bounds the replay cache and retains future deliveries until their signature expires", async () => {
  // Isolate this test from the other delivery IDs.
  const { verifyLinqSignature: verify } = await import("../src/linq.mjs?capacity-test");
  const now = 1800000000;
  const rawBody = "{}";
  const verifyAt = (id, timestamp, at) => verify({
    rawBody, headers: sign(rawBody, id, timestamp), secret, now: at,
  });
  assert.equal(verifyAt("future", now + 300, now).valid, true);
  for (let i = 1; i < 4096; i++) {
    assert.equal(verifyAt("load_" + i, now, now).valid, true);
  }
  assert.equal(verifyAt("overflow", now, now).reason, "replay_cache_full");
  assert.equal(verifyAt("future", now + 300, now + 600).reason, "replayed_webhook");
  assert.equal(verifyAt("new", now + 601, now + 601).valid, true);
});

test("limits raw bytes and caps browser prompts across body sources", async (t) => {
  const base = await listen(t, (req, res) => handleRequest(req, res, {}));
  const oversized = "é".repeat(128 * 1024 + 1);
  const path = "/api/brain";
  const streamed = await post(base, path, JSON.stringify({ text: oversized }));
  assert.equal(streamed.status, 413);
  const longPrompt = await post(base, path, JSON.stringify({ text: "x".repeat(2001) }));
  assert.equal(longPrompt.status, 400);
  assert.deepEqual(await longPrompt.json(), { error: "text_too_long" });
  for (const url of [path, "/api/linq/webhook"]) {
    for (const fields of [
      { rawBody: oversized },
      { rawBody: Buffer.from(oversized) },
      { body: oversized },
      { body: Buffer.from(oversized) },
      { body: { text: oversized } },
    ]) {
      const req = { method: "POST", url, ...fields };
      const res = { statusCode: 0, setHeader() {}, end() {} };
      await handleRequest(req, res, {});
      assert.equal(res.statusCode, 413);
    }
  }
});

test("Vercel Web Standard fetch adapter preserves rewritten routes and raw webhook bytes", async () => {
  const env = {
    NEXT_PUBLIC_LINQ_PHONE: "+1 (415) 555-0199",
    LINQ_WEBHOOK_SECRET: secret,
    LINQ_API_KEY: "your-linq-api-key",
    NEBIUS_API_KEY: "your-nebius-api-key",
    NEBIUS_MODEL_ID: "your-active-nebius-model-id",
  };
  resetStore(env);

  const homeRes = await handleFetchRequest(
    new Request("https://example.vercel.app/api/index?__path=/"),
    env
  );
  assert.equal(homeRes.status, 200);
  const homeHtml = await homeRes.text();
  assert.ok(homeHtml.includes("sms:+14155550199?&amp;body=START"));

  const healthRes = await handleFetchRequest(
    new Request("https://example.vercel.app/api/index?__path=/api/health"),
    env
  );
  assert.equal(healthRes.status, 200);
  const health = await healthRes.json();
  assert.equal(health.modelConfigured, false);
  assert.equal(health.linqConfigured, false);

  const payload = JSON.stringify({
    event_type: "message.received",
    data: {
      chat: { id: "chat_vercel_1" },
      direction: "inbound",
      sender_handle: { handle: sender, is_me: false },
      text: "",
      parts: [{ type: "text", value: "START from Vercel" }],
    },
  });
  const signedHeaders = sign(payload, "vercel_delivery_1");
  const webhookRes = await handleFetchRequest(
    new Request("https://example.vercel.app/api/index?__path=/api/linq/webhook", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...signedHeaders },
      body: payload,
    }),
    env
  );
  assert.equal(webhookRes.status, 200);
  const webhookJson = await webhookRes.json();
  assert.equal(webhookJson.ok, true);
  assert.match(webhookJson.reply, /START from Vercel/);

  // Verify extractInboundEvent handles empty text string alongside parts and link parts.
  const extracted = extractInboundEvent({
    event_type: "message.received",
    data: {
      text: "",
      sender_handle: { handle: sender, is_me: false },
      parts: [
        { type: "text", value: "Check this:" },
        { type: "link", value: "https://example.com" },
      ],
    },
  });
  assert.equal(extracted.isInbound, true);
  assert.equal(extracted.text, "Check this:\nhttps://example.com");
});
