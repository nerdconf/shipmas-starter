# Merry Shipmas Starter (`shipmas-starter`)

Go from zero to a live, testable product in under 15 minutes.

Every folder in this repo is independent. Pick the track(s) you are building, copy `.env.example` to `.env`, and ship a working URL on Day 1.

## What is inside

| Folder | What it gives you | Best for |
| --- | --- | --- |
| [`ai-system/`](./ai-system/) | Day-1 `PLAN.md`, `AGENTS.md`, `SHIP-LOG.md`, and Builder MCP config so your project stays alive after Sun 20 Dec | Every builder |
| [`linq-imessage/`](./linq-imessage/) | Zero-DynamoDB Node 20+ / Vercel iMessage starter with webhook HMAC check, 1-tap `sms:` Error 2008 bypass, live last-5-turns web mirror, and telemetry | Linq (`Text me your agent`) |
| [`fetch-agent/`](./fetch-agent/) | Python uAgents / Agentverse starter with a 15s SLA timeout guard, structured responses, Day-1 registration script, and `fetch_users_ping.py` | Fetch.ai (`Get your agent hired`) |
| [`nebius-open/`](./nebius-open/) | TypeScript + Python OpenAI-SDK drop-in adapter for Nebius Token Factory (`NEBIUS_MODEL_ID` from env) + runtime model/latency badge | Nebius (`Run it on open models`) |

## 1-minute setup

```bash
git clone https://github.com/nerdconf/shipmas-starter.git
cd shipmas-starter
cp .env.example .env
```

Need help? Ask in Slack: `#help`, `#linq`, `#fetchai`, `#nebius`, or `#shelled-ai`.

---

## Linq iMessage Agent {#linq-imessage-agent}

Run locally with zero dependencies (Node 20+):

```bash
cd linq-imessage
cp .env.example .env
npm start
```

Deploy to Vercel in 1 click: set the root directory to `linq-imessage` and add your `.env` values in Vercel Project Settings. `vercel.json` routes both the public companion page (`/`) and the webhook (`/api/linq/webhook`).

### Error 2008 {#error-2008}

Linq sandbox numbers require the user to text first before your agent can message them (otherwise outbound sends fail with Error 2008).

`linq-imessage` solves this automatically:
1. Your public companion URL (`/`) renders a one-tap `sms:+1...?&body=START` button so any tester or judge starts the thread in one tap.
2. Every completed turn is scrubbed of phone numbers and emails and appended to a 5-turn ring buffer served at `/api/turns`, so desktop and Android judges can verify live replies in the browser.

See [`linq-imessage/README.md`](./linq-imessage/README.md) for full setup and smoke tests.

---

## Fetch Agentverse Agent {#fetch-agentverse-agent}

Agentverse-to-ASI:One search indexing can lag 8 to 24 hours. Register your stub on Day 1 (Sat 12 or Sun 13 Dec) before polishing features:

```bash
cd fetch-agent
cp .env.example .env
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python3 register_stub.py
python3 agent.py
```

What is wired out of the box:
- Hard 15-second reply SLA guard (`asyncio.wait_for`) with a clean fallback so ASI:One never hangs on `"Reasoning..."`.
- `fetch_users_ping.py` calling `POST https://app.merryshipmas.com/api/v1/public/users` (`channel: "fetch"`) non-blocking on every incoming message.
- Structured response helper for clean ASI:One replies.

See [`fetch-agent/README.md`](./fetch-agent/README.md) for the 60-second Day-1 registration checklist.

---

## Nebius Token Factory {#nebius-token-factory}

Both `linq-imessage/` and `fetch-agent/` use Nebius Token Factory as their default OpenAI-compatible inference backend, or you can copy `nebius-open/ts/` or `nebius-open/python/` directly into any existing app.

1. Set `NEBIUS_API_KEY` and `NEBIUS_MODEL_ID` in `.env` using an active model ID from the live Nebius Token Factory catalog. Do not hardcode retired model names.
2. Render `<NebiusModelBadge />` (React) or the JSON telemetry helper in your UI so judges see live model ID and latency in milliseconds.

See [`nebius-open/README.md`](./nebius-open/README.md) for TypeScript and Python examples.

---

## Unified Merry Shipmas Telemetry

Every project separates outside users from peer testers automatically:

1. **Web apps & companion pages:** include `<script defer src="https://app.merryshipmas.com/u.js" data-project="YOUR_PROJECT_SLUG"></script>` (already embedded in `linq-imessage`).
2. **Headless agents (Linq & Fetch.ai):** send a non-blocking server ping when an outside user interacts:
   - Endpoint: `POST https://app.merryshipmas.com/api/v1/public/users`
   - Header: `X-MS-Ingest-Key: <MS_INGEST_KEY>`
   - Body: `{"project_id": "<MS_PROJECT_ID>", "channel": "linq" | "fetch", "person_id": "<sender>"}`
   - The server hashes `person_id` with `MS_USERS_SALT`. No raw phone numbers or sender addresses are stored.
