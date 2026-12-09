# Merry Shipmas Starter (`shipmas-starter`)

Go from zero to a live, testable product in under 15 minutes.

Each folder in this repo is independent. Choose a starter and copy its `.env.example` to `.env`.
See [Merry Shipmas](https://app.merryshipmas.com) for current event rules and dates.

## What is inside

| Folder | What it gives you | Best for |
| --- | --- | --- |
| [`ai-system/`](./ai-system/) | Open-standard AI Machine (`AGENTS.md`, `PLAN.md`, `SHIP-LOG.md`, `NEXT-30-DAYS.md`, `.agents/skills/`) and Builder MCP setup | Every builder |
| [`linq-imessage/`](./linq-imessage/) | Zero-DynamoDB Node 20+ / Vercel iMessage starter with Standard Webhooks verification, 1-tap `sms:` Error 2008 bypass, live last-5-turns web mirror, and telemetry | Linq (`One Text Away`) |
| [`fetch-agent/`](./fetch-agent/) | Python uAgents / Agentverse starter with a reply timeout, structured responses, registration helper, and telemetry | Fetch.ai (`Get your agent hired`) |
| [`nebius-open/`](./nebius-open/) | TypeScript + Python OpenAI-SDK drop-in adapter for Nebius Token Factory (`NEBIUS_MODEL_ID` from env) + runtime model/latency badge | Nebius (`Run it on open models`) |

## 1-minute setup

```bash
git clone https://github.com/nerdconf/shipmas-starter.git
cd shipmas-starter
cp .env.example .env
```

Need help? Join the official event chat at [merryshipmas.com/chat](https://merryshipmas.com/chat): `#help`, `#help-linq`, `#help-fetch`, `#help-nebius`, or `#help-shelled`.

---

## Linq iMessage Agent

Run locally with zero dependencies (Node 20+):

```bash
cd linq-imessage
cp .env.example .env
npm start
```

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fnerdconf%2Fshipmas-starter&root-directory=linq-imessage&project-name=shipmas-linq-agent&env=LINQ_API_KEY,LINQ_WEBHOOK_SECRET,NEXT_PUBLIC_LINQ_PHONE,NEBIUS_API_KEY,NEBIUS_MODEL_ID,MS_PROJECT_SLUG,MS_PROJECT_ID,MS_INGEST_KEY&envDescription=Copy%20your%20Linq%20sandbox%2C%20Nebius%20Token%20Factory%2C%20and%20Merry%20Shipmas%20keys&envLink=https%3A%2F%2Fgithub.com%2Fnerdconf%2Fshipmas-starter%2Fblob%2Fmain%2Flinq-imessage%2F.env.example)

Deploy to Vercel in 1 click (pre-configured with `root-directory=linq-imessage`). `vercel.json` routes both the public companion page (`/`) and the webhook (`/api/linq/webhook`). See [`linq-imessage/README.md`](./linq-imessage/README.md) for the optional First Dollar Stripe Payment Link + Apple Pay recipe.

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

1. **Web apps and companion pages (1 line):** copy your snippet from your Build tab (`/ms/build`) and paste it before `</body>`:
   ```html
   <script defer src="https://app.merryshipmas.com/u.js" data-project="your-project-slug"></script>
   ```
   The Linq starter adds this script automatically once you set `MS_PROJECT_SLUG`.

2. **Linq iMessage agents (5-line Node.js snippet, client-side HMAC):**
   ```js
   import { createHmac } from "node:crypto";
   const digest = createHmac("sha256", process.env.MS_INGEST_KEY)
     .update(`${process.env.MS_PROJECT_ID}:linq:${sender}`).digest("hex");
   await fetch("https://app.merryshipmas.com/api/v1/public/users", {
     method: "POST",
     headers: { "Content-Type": "application/json", "X-MS-Ingest-Key": process.env.MS_INGEST_KEY },
     body: JSON.stringify({ project_id: process.env.MS_PROJECT_ID, channel: "linq", hashed_person_id: `u_${digest.slice(0, 24)}` }),
   });
   ```

3. **Fetch.ai ASI:One agents (5-line Python snippet, client-side HMAC):**
   ```python
   import hmac, json, os, urllib.request
   key, pid = os.environ["MS_INGEST_KEY"], os.environ["MS_PROJECT_ID"]
   h = "u_" + hmac.digest(key.encode(), f"{pid}:fetch:{sender}".encode(), "sha256").hex()[:24]
   req = urllib.request.Request("https://app.merryshipmas.com/api/v1/public/users", method="POST",
     data=json.dumps({"project_id": pid, "channel": "fetch", "hashed_person_id": h}).encode(),
     headers={"Content-Type": "application/json", "X-MS-Ingest-Key": key})
   urllib.request.urlopen(req, timeout=3)
   ```

Keep raw phone numbers and wallet/agent addresses on your server. Never send raw sender IDs in the telemetry body.
