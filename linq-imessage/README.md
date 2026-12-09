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

1. Push this repo to GitHub and import it in Vercel with **Root Directory** set to `linq-imessage`.
2. Add your `.env` keys under Vercel Project Settings -> Environment Variables.
3. Point your [Linq webhook subscription](https://docs.linqapp.com/channel/imessage/guides/webhooks/) to `https://YOUR-APP.vercel.app/api/linq/webhook`.
   Set `LINQ_WEBHOOK_SECRET` to the subscription's `whsec_` signing secret.
4. Submit your Linq E.164 phone number (`+1...`) and public companion URL (`https://YOUR-APP.vercel.app`) in `app.merryshipmas.com`.

The starter rejects timestamps outside five minutes and recent duplicate IDs within each process.
For deduplication across Vercel instances or restarts, use a shared store.
Linq allows 10 seconds for the webhook to respond. Use a queue if your workflow needs longer.

Need help? Ask in `#help-linq` at [merryshipmas.com/chat](https://merryshipmas.com/chat).
