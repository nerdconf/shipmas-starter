# Linq iMessage Starter (`linq-imessage/`)

Zero-DynamoDB, zero-dependency Node 20+ starter for the **One Text Away** challenge. Runs locally with `npm start` or deploys to Vercel in 1 click.

## Linq 3-stage build funnel (prototype -> real users -> scale)

1. **Step 1 (Prototype and debug locally):** Start with the Linq CLI (`@linqapp/cli` + `linq-ai` plugin) to test your agent flow fast without burning Sandbox days or message quota.
2. **Step 2 (Go live to outside users, Sun 13 -> Sun 20 Dec):** Open your 7-day Linq Sandbox on **Sunday 13 Dec** using the official Merry Shipmas signup link: [dashboard.linqapp.com/sandbox-signup](https://dashboard.linqapp.com/sandbox-signup/?utm_source=sales_team&utm_medium=Ray_Hasebroock). Activating on Sun 13 keeps your Sandbox number alive through submission on **Sun 20 Dec**.
3. **Step 3 (Over 100 messages -> Production graduation):** Passing 100 live messages and ready to keep growing? Graduate to Linq Production (`$260/mo` with Natalie) and **keep your exact same phone number**.

> **Sun 20 Dec submission requirement:** Record a **60-second video on a real iPhone** showing the live iMessage conversation end to end. This guarantees judges can verify your agent during **Dec 21 to Dec 23** judging even if your 7-day Sandbox expires after Sunday.

## What is already wired

1. **Webhook handler (`POST /api/linq/webhook`):** Uses Vercel's Web Standard `fetch` entrypoint so raw request bytes stay intact for Standard Webhooks verification, ignores outbound echoes, caps LLM latency inside Linq's 10-second SLA, and replies through the Linq v3 API.
2. **Error 2008 bypass (`GET /`):** Auto-hosted public companion page with a one-tap `sms:+1...?&body=START` button so testers always initiate the first text (Linq sandbox numbers reject outbound messages until the user texts first).
3. **Live non-PII web mirror (`GET /api/turns` + `POST /api/brain`):** Rolling 5-turn ring buffer that strips phone numbers and emails so desktop and Android judges can verify live replies.
4. **Merry Shipmas telemetry:** Computes `hashed_person_id` server-side (`u_` + 24-char HMAC-SHA256) with each inbound user message and awaits it via `Promise.allSettled` before the webhook responds. The companion page loads `/u.js` in `<head>` once `MS_PROJECT_SLUG` is set.

## Run locally (30 seconds)

```bash
cp .env.example .env
npm start
# Open http://localhost:3000
```

`npm start` loads `.env` from this folder (`linq-imessage/.env`, not the repo root). Set `NEXT_PUBLIC_LINQ_PHONE` to show the SMS button.
Use `ALLOW_UNSIGNED_WEBHOOKS=true` with an empty secret only to test unsigned requests locally.
`POST /api/brain` accepts prompts up to 2,000 characters.

## Verify with automated smoke test

```bash
npm run check
npm test
```

## Deploy to Vercel (1 click)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fnerdconf%2Fshipmas-starter&root-directory=linq-imessage&project-name=shipmas-linq-agent&env=LINQ_API_KEY,NEXT_PUBLIC_LINQ_PHONE,NEBIUS_API_KEY,NEBIUS_MODEL_ID&envDescription=Copy%20your%20Linq%20sandbox%20and%20Nebius%20Token%20Factory%20keys%20(add%20LINQ_WEBHOOK_SECRET%20and%20MS_*%20keys%20right%20after%20deploy)&envLink=https%3A%2F%2Fgithub.com%2Fnerdconf%2Fshipmas-starter%2Fblob%2Fmain%2Flinq-imessage%2F.env.example)

After your first deploy gives you `https://YOUR-APP.vercel.app`:

1. Point your [Linq webhook subscription](https://docs.linqapp.com/channel/imessage/guides/webhooks/) to `https://YOUR-APP.vercel.app/api/linq/webhook`.
2. Copy the subscription's `whsec_` signing secret into Vercel (`LINQ_WEBHOOK_SECRET`).
3. Save `https://YOUR-APP.vercel.app` as your Live link in `app.merryshipmas.com/ms/build`, click **Connect your app**, copy `MS_PROJECT_SLUG`, `MS_PROJECT_ID`, and `MS_INGEST_KEY` into Vercel Project Settings -> Environment Variables, and redeploy.
4. Text `START` from your phone to your Linq number, confirm the **Connected · live** status on `/ms/build`, and record your **60-second real iPhone demo video** before submission closes.

Operational notes:
- The starter rejects timestamps outside five minutes and returns `200 { ok: true, duplicate: true }` on repeated delivery IDs within each process so Linq does not retry-loop.
- For multi-instance iMessage transcript mirroring or cross-instance replay deduplication on Vercel, plug in a small shared store (Upstash Redis, Vercel KV, or Supabase).
- Linq allows 10 seconds for the webhook to respond. The starter caps webhook LLM calls at 6 seconds (`WEBHOOK_LLM_TIMEOUT_MS`) and Linq replies at 3.5 seconds (`LINQ_REPLY_TIMEOUT_MS`) so responses stay inside the SLA.

## Optional: First Dollar in iMessage (Stripe Payment Link + Apple Pay)

To charge for a paid workflow inside the thread without building a login or billing UI, create a Stripe Payment Link (with Apple Pay enabled in Stripe Checkout) and pass an opaque server-side reference token (never raw phone numbers) as `client_reference_id`, mapped to `chatId` so both phone numbers and Apple ID email handles work with zero Error 2008 risk:

```js
import crypto from "node:crypto";
import { sendLinqReply } from "./src/linq.mjs";

// Replace with Upstash Redis, Vercel KV, or Postgres in production:
const checkoutTokens = new Map();

// 1. Inside your Linq reply when the user triggers a paid step:
export async function sendPaymentLink({ chatId }) {
  const token = crypto.randomBytes(12).toString("hex"); // [a-z0-9], zero PII
  checkoutTokens.set(token, { chatId });
  const payUrl = `${process.env.STRIPE_PAYMENT_LINK}?client_reference_id=${token}`;
  await sendLinqReply({
    chatId,
    text: `Unlock full access (Apple Pay supported): ${payUrl}`,
  });
}

// 2. Inside POST /api/stripe/webhook after verifying Stripe-Signature on checkout.session.completed:
export async function onCheckoutCompleted(session, unlockChat) {
  const token = session.client_reference_id;
  const record = token ? checkoutTokens.get(token) : null;
  if (!record) return;
  checkoutTokens.delete(token);
  await unlockChat(record.chatId);
  await sendLinqReply({
    chatId: record.chatId,
    text: "Payment confirmed. Your access is unlocked in this thread.",
  });
}
```

## Ship v2 with Builder MCP and Day-7 Graduation

Once your `v1` is live, copy [`../ai-system/`](../ai-system/) (`AGENTS.md`, `PLAN.md`, `SHIP-LOG.md`, `NEXT-30-DAYS.md`, `.agents/skills/`) into your project root and connect the Merry Shipmas Builder MCP from `/ms/build` so your coding agent tracks versions and prepares your Day-7 `NEXT-30-DAYS.md` growth loop.

Need help? Ask in `#help-linq` at [merryshipmas.com/chat](https://merryshipmas.com/chat). Log reproducible Linq SDK or sandbox bugs via Builder MCP private `sponsor_feedback` (curated into 1 daily deduplicated digest for Linq, never published in `SHIP-LOG.md` or Wrapped).
