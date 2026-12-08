# Linq iMessage Starter (`linq-imessage/`)

Zero-DynamoDB, zero-dependency Node 20+ starter for the **Text me your agent** challenge. Runs locally with `npm start` or deploys to Vercel in 1 click.

## What is already wired

1. **Webhook handler (`POST /api/linq/webhook`):** HMAC-SHA256 signature verification (`src/linq.mjs`), echo-loop guard, Nebius/OpenAI-compatible LLM adapter with a 12-second timeout (`src/llm.mjs`), and outbound reply call.
2. **Error 2008 bypass (`GET /`):** Auto-hosted public companion page with a one-tap `sms:+1...?&body=START` button so testers always initiate the first text (Linq sandbox numbers reject outbound messages until the user texts first).
3. **Live non-PII web mirror (`GET /api/turns`):** Rolling 5-turn in-memory (or optional JSON file) ring buffer that strips phone numbers and emails so desktop and Android judges can verify live replies.
4. **Merry Shipmas telemetry (`src/ms-ingest.mjs` + `/u.js`):** Non-blocking `POST https://app.merryshipmas.com/api/v1/public/users` (`channel: "linq"`, `X-MS-Ingest-Key`) on every inbound user message plus `<script defer src="https://app.merryshipmas.com/u.js">` on the companion page.

## Run locally (30 seconds)

```bash
cp .env.example .env
npm start
# Open http://localhost:3000
```

## Verify with automated smoke test

```bash
npm run check
npm test
```

## Deploy to Vercel (1 click)

1. Push this repo to GitHub and import it in Vercel with **Root Directory** set to `linq-imessage`.
2. Add your `.env` keys under Vercel Project Settings -> Environment Variables.
3. Point your Linq sandbox webhook URL to `https://YOUR-APP.vercel.app/api/linq/webhook`.
4. Submit your Linq E.164 phone number (`+1...`) and public companion URL (`https://YOUR-APP.vercel.app`) in `app.merryshipmas.com`.
