# Merry Shipmas Starter (`shipmas-starter`)

Go from zero to a live, testable product in under 15 minutes.

Each folder in this repo is independent. Choose a starter and copy that folder's `.env.example` to `.env`.
See [Merry Shipmas](https://app.merryshipmas.com) for live event rules, prizes, and deadlines (`Sat 19 Dec 23:59 PT` / `Sun 20 Dec 07:59 UTC`).

> **Building in v0, Bolt, Replit, or no-code without Git?** You do not need to clone this repo. Open `app.merryshipmas.com/ms/build`, save your deployed URL, click **Connect your app**, and paste the 1-line `/u.js` tag or AI prompt straight into your browser tool.

## What is inside

| Folder | What it gives you | Best for |
| --- | --- | --- |
| [`ai-system/`](./ai-system/) | Open-standard AI Machine (`AGENTS.md`, `PLAN.md`, `SHIP-LOG.md`, `NEXT-30-DAYS.md`, `.agents/skills/`) and Builder MCP setup | Every builder (Open Build, Linq, Fetch.ai) |
| [`linq-imessage/`](./linq-imessage/) | Zero-DynamoDB Node 20+ / Vercel iMessage starter with Web Standard raw-body webhook verification, 1-tap `sms:` Error 2008 bypass, live last-5-turns web mirror, and telemetry | Linq (`One Text Away`) |
| [`fetch-agent/`](./fetch-agent/) | Python uAgents / Agentverse starter with 15s reply SLA, multi-turn memory, Nebius + OpenAI fallback, registration helper, and telemetry | Fetch.ai (`Get your agent hired`) |
| [`nebius-open/`](./nebius-open/) | TypeScript / Next.js + Python OpenAI-SDK drop-in adapter for Nebius Token Factory (`NEBIUS_MODEL_ID` from env) + runtime model/latency badge | Nebius (`Run it on open models`) |

## 1-minute setup

```bash
git clone https://github.com/nerdconf/shipmas-starter.git
cd shipmas-starter
# Then cd into your chosen starter folder and copy its .env.example to .env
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

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fnerdconf%2Fshipmas-starter&root-directory=linq-imessage&project-name=shipmas-linq-agent&env=LINQ_API_KEY,NEXT_PUBLIC_LINQ_PHONE,NEBIUS_API_KEY,NEBIUS_MODEL_ID&envDescription=Copy%20your%20Linq%20sandbox%20and%20Nebius%20Token%20Factory%20keys%20(add%20LINQ_WEBHOOK_SECRET%20and%20MS_*%20keys%20right%20after%20deploy)&envLink=https%3A%2F%2Fgithub.com%2Fnerdconf%2Fshipmas-starter%2Fblob%2Fmain%2Flinq-imessage%2F.env.example)

Deploy to Vercel in 1 click (pre-configured with `root-directory=linq-imessage` and Vercel's Web Standard `fetch` handler so raw webhook bytes stay intact). Follow the 3-stage Linq funnel:
1. Prototype and debug locally with `@linqapp/cli` + `linq-ai` plugin.
2. Activate your 7-day Sandbox on **Sun 13 Dec** via the [official Merry Shipmas Linq Sandbox link](https://dashboard.linqapp.com/sandbox-signup/?utm_source=sales_team&utm_medium=Ray_Hasebroock) (stays live through **Sun 20 Dec**), point your webhook to `https://YOUR-APP.vercel.app/api/linq/webhook`, add `LINQ_WEBHOOK_SECRET` + `MS_*` keys from `/ms/build` -> **Connect your app**, and redeploy.
3. Cross 100 messages? Graduate to Linq Production (`$260/mo` with Natalie) while keeping the exact same phone number.

For submission on **Sun 20 Dec**, include a **60-second video recorded on a real iPhone** (covers Dec 21 to Dec 23 judging if the 7-day Sandbox expires). See [`linq-imessage/README.md`](./linq-imessage/README.md) for the optional First Dollar Stripe Payment Link + Apple Pay recipe.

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
# Generate a unique AGENT_SEED and add it to .env:
python3 -c "import secrets; print(secrets.token_hex(24))"
python3 register_stub.py
python3 agent.py
```

What is wired out of the box:
- A 15-second reply timeout by default, with a clean fallback message.
- Nebius Token Factory primary backend with automatic OpenAI (`OPENAI_API_KEY`) fallback.
- Bounded per-sender multi-turn memory for ASI:One follow-ups.
- Background telemetry that hashes the sender server-side on real text turns only.

See [`fetch-agent/README.md`](./fetch-agent/README.md) for the Agent Inspector + Mailbox registration checklist.

---

## Nebius Token Factory

Both `linq-imessage/` and `fetch-agent/` use Nebius Token Factory as their default OpenAI-compatible inference backend, or you can copy `nebius-open/ts/` (`nebius.ts`, `badge-helper.ts`, `NebiusModelBadge.tsx`) or `nebius-open/python/` directly into any existing Next.js, React, or Python app.

1. Set `NEBIUS_API_KEY` and `NEBIUS_MODEL_ID` in `.env` using an active model ID from the live Nebius Token Factory catalog. Do not hardcode retired model names.
2. Keep `nebius.ts` server-side (Route Handler / Server Action) and render `<NebiusModelBadge />` (React) or the JSON telemetry helper in your UI so judges see live model ID and latency in milliseconds.

See [`nebius-open/README.md`](./nebius-open/README.md) for Next.js App Router, TypeScript, and Python examples.

---

## Unified Merry Shipmas Telemetry

Every project separates outside users from peer testers automatically. Save your live production URL on `app.merryshipmas.com/ms/build` and click **Connect your app** for prefilled snippets and a live **Waiting for first ping... -> Connected · live** indicator:

1. **Web apps and companion pages (1 line in `<head>`, zero secret keys):**
   ```html
   <script defer src="https://app.merryshipmas.com/u.js" data-project="your-project-slug"></script>
   ```
   `/u.js` checks `Origin` against the live URL saved on `/ms/build` (verify in an incognito window on your deployed URL, not localhost or preview iframes). The Linq starter adds this script automatically once you set `MS_PROJECT_SLUG`.

2. **Linq iMessage agents (Node.js 20+, server-side HMAC):**
   ```js
   import { createHmac } from "node:crypto";
   const digest = createHmac("sha256", process.env.MS_INGEST_KEY)
     .update(`${process.env.MS_PROJECT_ID}:linq:${sender}`).digest("hex");
   await fetch("https://app.merryshipmas.com/api/v1/public/users", {
     method: "POST",
     headers: { "Content-Type": "application/json", "X-MS-Ingest-Key": process.env.MS_INGEST_KEY },
     body: JSON.stringify({ project_id: process.env.MS_PROJECT_ID, channel: "linq", hashed_person_id: `u_${digest.slice(0, 24)}` }),
     redirect: "error",
   });
   ```

3. **Fetch.ai ASI:One agents (Python 3, server-side HMAC):**
   ```python
   import hmac, json, os, urllib.request
   key, pid = os.environ["MS_INGEST_KEY"], os.environ["MS_PROJECT_ID"]
   h = "u_" + hmac.digest(key.encode(), f"{pid}:fetch:{sender}".encode(), "sha256").hex()[:24]
   req = urllib.request.Request("https://app.merryshipmas.com/api/v1/public/users", method="POST",
     data=json.dumps({"project_id": pid, "channel": "fetch", "hashed_person_id": h}).encode(),
     headers={"Content-Type": "application/json"})
   req.add_unredirected_header("X-MS-Ingest-Key", key)
   urllib.request.urlopen(req, timeout=3)
   ```

Keep raw phone numbers and wallet/agent addresses on your server. Never send raw sender IDs in the telemetry body, and never expose `MS_INGEST_KEY` in browser code.

## Open Public Leaderboard API

Build dashboards, bots, or alerts on top of live Merry Shipmas traction (`GET https://app.merryshipmas.com/api/v1/public/leaderboard`, CORS `*`, 15s cache, zero PII, live from Thu 10 Dec). See [`ai-system/README.md`](./ai-system/README.md) for the exact JSON shape.
