# Linq iMessage Starter (`linq-imessage/`)

Zero-DynamoDB, zero-dependency Node 20+ starter for the **One Text Away** challenge. Runs locally with `npm start` or deploys to Vercel in 1 click.

## What is already wired

1. **Webhook handler (`POST /api/linq/webhook`):** Verifies Standard Webhooks signatures and ignores outgoing messages. Replies through the Linq v3 API.
2. **Error 2008 bypass (`GET /`):** Auto-hosted public companion page with a one-tap `sms:+1...?&body=START` button so testers always initiate the first text (Linq sandbox numbers reject outbound messages until the user texts first).
3. **Live non-PII web mirror (`GET /api/turns`):** Rolling 5-turn in-memory (or optional JSON file) ring buffer that strips phone numbers and emails so desktop and Android judges can verify live replies.
4. **Merry Shipmas telemetry:** Sends a project keyed `hashed_person_id` with each inbound user message. The ping runs alongside reply work and settles before the webhook responds. The companion page loads `/u.js` only when `MS_PROJECT_SLUG` is set.

## Run locally (30 seconds)

```bash
cp .env.example .env
npm start
# Open http://localhost:3000
```

`npm start` loads `.env` from this folder. Set `NEXT_PUBLIC_LINQ_PHONE` to show the SMS button.
Use `ALLOW_UNSIGNED_WEBHOOKS=true` with an empty secret only to test unsigned requests locally.
`POST /api/brain` accepts prompts up to 2,000 characters.

## Verify with automated smoke test

```bash
npm run check
npm test
```

## Deploy to Vercel (1 click)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fnerdconf%2Fshipmas-starter&root-directory=linq-imessage&project-name=shipmas-linq-agent&env=LINQ_API_KEY,LINQ_WEBHOOK_SECRET,NEXT_PUBLIC_LINQ_PHONE,NEBIUS_API_KEY,NEBIUS_MODEL_ID,MS_PROJECT_SLUG,MS_PROJECT_ID,MS_INGEST_KEY&envDescription=Copy%20your%20Linq%20sandbox%2C%20Nebius%20Token%20Factory%2C%20and%20Merry%20Shipmas%20keys&envLink=https%3A%2F%2Fgithub.com%2Fnerdconf%2Fshipmas-starter%2Fblob%2Fmain%2Flinq-imessage%2F.env.example)

Or deploy manually:
1. Fork or push this repo to GitHub and import it in Vercel with **Root Directory** set to `linq-imessage`.
2. Add your `.env` keys under Vercel Project Settings -> Environment Variables.
3. Point your [Linq webhook subscription](https://docs.linqapp.com/channel/imessage/guides/webhooks/) to `https://YOUR-APP.vercel.app/api/linq/webhook`.
   Set `LINQ_WEBHOOK_SECRET` to the subscription's `whsec_` signing secret.
4. Submit your Linq E.164 phone number (`+1...`) and public companion URL (`https://YOUR-APP.vercel.app`) in `app.merryshipmas.com`.

The starter rejects timestamps outside five minutes and recent duplicate IDs within each process.
For deduplication across Vercel instances or restarts, use a shared store.
Linq allows 10 seconds for the webhook to respond. Use a queue if your workflow needs longer.

## Optional: First Dollar in iMessage (Stripe Payment Link + Apple Pay)

To charge for a paid workflow inside the thread without building a login or billing UI, create a Stripe Payment Link (with Apple Pay enabled in Stripe Checkout) and pass a `client_reference_id` so your webhook knows which thread paid. Stripe allows only `[a-zA-Z0-9_-]` in `client_reference_id` (strip `+` for a quick test, or use an opaque server-mapped token in production so raw phone numbers stay out of URLs):

```js
import { sendLinqReply } from "./src/linq.mjs";

// 1. Inside your Linq reply when the user triggers a paid step:
const ref = senderPhone.replace(/\D/g, ""); // or look up an opaque server token mapped to chatId/phone
const payUrl = `${process.env.STRIPE_PAYMENT_LINK}?client_reference_id=${ref}`;
await sendLinqReply({ chatId, text: `Unlock full access (Apple Pay supported): ${payUrl}` });

// 2. Inside POST /api/stripe/webhook after verifying Stripe-Signature on checkout.session.completed:
export async function onCheckoutCompleted(session, unlockUser) {
  const ref = session.client_reference_id; // matches the ref you sent above
  if (!ref) return;
  const to = `+${ref}`; // or resolve phone/chatId from your server token map
  await unlockUser(to);
  await sendLinqReply({ to, text: "Payment confirmed. Your access is unlocked in this thread." });
}
```

Need help? Ask in `#help-linq` at [merryshipmas.com/chat](https://merryshipmas.com/chat).
