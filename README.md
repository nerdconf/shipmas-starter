# Merry Shipmas Starter (`shipmas-starter`)

Go from zero to a live, testable product in under 15 minutes.

Each folder in this repo is independent. Choose a starter and copy its `.env.example` to `.env`.
See [Merry Shipmas](https://app.merryshipmas.com) for current event rules and dates.

## What is inside

| Folder | What it gives you | Best for |
| --- | --- | --- |
| [`ai-system/`](./ai-system/) | Project plan, coding agent guidance, ship log, and Builder MCP setup | Every builder |
| [`linq-imessage/`](./linq-imessage/) | Zero-DynamoDB Node 20+ / Vercel iMessage starter with webhook HMAC check, 1-tap `sms:` Error 2008 bypass, live last-5-turns web mirror, and telemetry | Linq (`Text me your agent`) |
| [`fetch-agent/`](./fetch-agent/) | Python uAgents / Agentverse starter with a reply timeout, structured responses, registration helper, and telemetry | Fetch.ai (`Get your agent hired`) |
| [`nebius-open/`](./nebius-open/) | TypeScript + Python OpenAI-SDK drop-in adapter for Nebius Token Factory (`NEBIUS_MODEL_ID` from env) + runtime model/latency badge | Nebius (`Run it on open models`) |

## 1-minute setup

```bash
git clone https://github.com/nerdconf/shipmas-starter.git
cd shipmas-starter
cp .env.example .env
```

Need help? Ask in Slack: `#help`, `#linq`, `#fetchai`, `#nebius`, or `#shelled-ai`.

---

## Linq iMessage Agent

Run locally with zero dependencies (Node 20+):

```bash
cd linq-imessage
cp .env.example .env
npm start
```

Deploy to Vercel in 1 click: set the root directory to `linq-imessage` and add your `.env` values in Vercel Project Settings. `vercel.json` routes both the public companion page (`/`) and the webhook (`/api/linq/webhook`).

### Error 2008

Linq sandbox numbers require the user to text first before your agent can message them (otherwise outbound sends fail with Error 2008).

`linq-imessage` solves this automatically:
1. Your public companion URL (`/`) renders a one-tap `sms:+1...?&body=START` button so any tester or judge starts the thread in one tap.
2. Every completed turn is scrubbed of phone numbers and emails and appended to a 5-turn ring buffer served at `/api/turns`, so desktop and Android judges can verify live replies in the browser.

See [`linq-imessage/README.md`](./linq-imessage/README.md) for full setup and smoke tests.

---

## Fetch Agentverse Agent

Register your agent on Agentverse early so you have time to check its discovery and replies in ASI:One:

```bash
cd fetch-agent
cp .env.example .env
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python3 register_stub.py
python3 agent.py
```

What is wired out of the box:
- A 15-second reply timeout by default, with a fallback message.
- Background telemetry that hashes the sender before each ping.
- Structured response helper for clean ASI:One replies.

See [`fetch-agent/README.md`](./fetch-agent/README.md) for the registration checklist.

---

## Nebius Token Factory

Both `linq-imessage/` and `fetch-agent/` use Nebius Token Factory as their default OpenAI-compatible inference backend, or you can copy `nebius-open/ts/` or `nebius-open/python/` directly into any existing app.

1. Set `NEBIUS_API_KEY` and `NEBIUS_MODEL_ID` in `.env` using an active model ID from the live Nebius Token Factory catalog. Do not hardcode retired model names.
2. Render `<NebiusModelBadge />` (React) or the JSON telemetry helper in your UI so judges see live model ID and latency in milliseconds.

See [`nebius-open/README.md`](./nebius-open/README.md) for TypeScript and Python examples.

---

## Unified Merry Shipmas Telemetry

Every project separates outside users from peer testers automatically:

1. **Web apps and companion pages:** include `<script defer src="https://app.merryshipmas.com/u.js" data-project="YOUR_PROJECT_SLUG"></script>`.
   The Linq starter adds this script once you set `MS_PROJECT_SLUG`.
2. **Linq and Fetch agents:** send a server ping when a user interacts:
   - Endpoint: `POST https://app.merryshipmas.com/api/v1/public/users`
   - Header: `X-MS-Ingest-Key: <MS_INGEST_KEY>`
   - Body example: `{"project_id": "<MS_PROJECT_ID>", "channel": "linq", "hashed_person_id": "<u_ followed by 24 hex characters>"}`. Use `fetch` for Fetch agents.
   - Compute HMAC-SHA256 over `${project_id}:${channel}:${sender}` with `MS_INGEST_KEY`. Take the first 24 lowercase hex characters and add the `u_` prefix.
   - Keep the raw sender on the builder's server. Never include it in the telemetry body.
