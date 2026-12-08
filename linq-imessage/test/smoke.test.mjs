import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
import { handleRequest } from "../src/handler.mjs";
import { resetStore } from "../src/store.mjs";

function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve(`http://127.0.0.1:${addr.port}`);
    });
  });
}

function close(server) {
  return new Promise((resolve) => server.close(resolve));
}

async function run() {
  const ingestCalls = [];
  const llmCalls = [];

  const mockServer = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");

    if (req.url === "/api/v1/public/users") {
      ingestCalls.push({ headers: req.headers, body });
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (req.url === "/v1/chat/completions") {
      llmCalls.push({ headers: req.headers, body });
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          model: body.model,
          usage: { completion_tokens: 16 },
          choices: [{ message: { content: "Booked table for 2 at 7pm. Confirm by replying YES." } }],
        })
      );
      return;
    }

    res.statusCode = 404;
    res.end("not found");
  });

  const mockBase = await listen(mockServer);

  const testEnv = {
    NODE_ENV: "production",
    APP_TITLE: "Smoke Test Linq Agent",
    NEXT_PUBLIC_LINQ_PHONE: "+14155550199",
    MS_APP_ORIGIN: "https://app.merryshipmas.com",
    MS_PROJECT_SLUG: "smoke-linq",
    MS_PROJECT_ID: "proj_smoke_123",
    MS_INGEST_KEY: "test-ingest-secret",
    MS_USERS_ENDPOINT: `${mockBase}/api/v1/public/users`,
    NEBIUS_API_KEY: "test-nebius-key",
    NEBIUS_BASE_URL: `${mockBase}/v1`,
    NEBIUS_MODEL_ID: "meta-llama/Meta-Llama-3.1-8B-Instruct",
    LINQ_WEBHOOK_SECRET: "test-webhook-secret",
  };

  resetStore(testEnv);

  const appServer = http.createServer((req, res) => handleRequest(req, res, testEnv));
  const appBase = await listen(appServer);

  try {
    // 1. Companion landing page contains /u.js + Error 2008 sms: deep link
    const homeRes = await fetch(`${appBase}/`);
    assert.equal(homeRes.status, 200);
    const html = await homeRes.text();
    assert.match(html, /https:\/\/app\.merryshipmas\.com\/u\.js/);
    assert.match(html, /sms:\+14155550199\?&amp;body=START/);

    // 2. Health check
    const health = await (await fetch(`${appBase}/api/health`)).json();
    assert.equal(health.ok, true);
    assert.equal(health.modelConfigured, true);

    // 3. Invalid webhook signature rejected with 401
    const badRes = await fetch(`${appBase}/api/linq/webhook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-linq-signature": "deadbeef",
      },
      body: JSON.stringify({ data: { from: "+14155550100", text: "Hello" } }),
    });
    assert.equal(badRes.status, 401);

    // 4. Valid signed webhooks (6 turns to verify 5-turn ring buffer cap + PII redaction)
    for (let i = 1; i <= 6; i++) {
      const payload = JSON.stringify({
        event_type: "message.received",
        data: {
          chat_id: `chat_${i}`,
          from: "+14155550100",
          text: `Turn ${i}: email me at alice${i}@example.com or call +14155550199`,
        },
      });
      const sig = crypto
        .createHmac("sha256", testEnv.LINQ_WEBHOOK_SECRET)
        .update(payload)
        .digest("hex");

      const hookRes = await fetch(`${appBase}/api/linq/webhook`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-linq-signature": `sha256=${sig}`,
        },
        body: payload,
      });
      assert.equal(hookRes.status, 200);
      const hookJson = await hookRes.json();
      assert.equal(hookJson.ok, true);
      assert.equal(hookJson.telemetry.model, testEnv.NEBIUS_MODEL_ID);
    }

    // 5. Outbound echo event ignored cleanly
    const echoPayload = JSON.stringify({
      event_type: "message.sent",
      data: { is_from_me: true, from: "+14155550199", text: "Echo" },
    });
    const echoSig = crypto
      .createHmac("sha256", testEnv.LINQ_WEBHOOK_SECRET)
      .update(echoPayload)
      .digest("hex");
    const echoRes = await fetch(`${appBase}/api/linq/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-linq-signature": echoSig },
      body: echoPayload,
    });
    const echoJson = await echoRes.json();
    assert.equal(echoJson.ignored, true);

    // Give async non-blocking telemetry pings a brief moment to settle
    await new Promise((r) => setTimeout(r, 80));

    // 6. Verify 5-turn ring buffer & zero raw PII in /api/turns
    const turnsJson = await (await fetch(`${appBase}/api/turns`)).json();
    assert.equal(turnsJson.turns.length, 5);
    const serialized = JSON.stringify(turnsJson.turns);
    assert.ok(!serialized.includes("alice6@example.com"), "Email leaked in /api/turns");
    assert.ok(!serialized.includes("+14155550199"), "Phone leaked in /api/turns");
    assert.ok(!serialized.includes("+14155550100"), "Sender phone leaked in /api/turns");
    assert.ok(serialized.includes("[redacted-email]"));
    assert.ok(serialized.includes("[redacted-phone]"));

    // 7. Verify Merry Shipmas ingest calls used exact header + payload contract
    assert.equal(ingestCalls.length, 6);
    assert.equal(ingestCalls[0].headers["x-ms-ingest-key"], "test-ingest-secret");
    assert.deepEqual(ingestCalls[0].body, {
      project_id: "proj_smoke_123",
      channel: "linq",
      person_id: "+14155550100",
    });

    // 8. Verify Nebius LLM calls used env NEBIUS_MODEL_ID
    assert.equal(llmCalls.length, 6);
    assert.equal(llmCalls[0].body.model, testEnv.NEBIUS_MODEL_ID);

    console.log("linq-imessage smoke test PASSED (8/8 checks)");
  } finally {
    await close(appServer);
    await close(mockServer);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
