# Portable AI Machine (`ai-system/`)

A lightweight, open-standard filebase for any coding agent (Claude Code, Cursor, Codex, Antigravity, GitHub Copilot). Zero lock-in: everything lives as plain Markdown in your repo and stays yours after Merry Shipmas ends.

See [app.merryshipmas.com](https://app.merryshipmas.com) for live rules and dates. Need help? Ask in `#help` at [merryshipmas.com/chat](https://merryshipmas.com/chat).

## What is inside

- [`AGENTS.md`](./AGENTS.md): Open-standard working rules for your coding agent (AAIF `AGENTS.md` convention).
- [`PLAN.md`](./PLAN.md): Your single-page living spec: who this is for, working public URL, current rung, and next 1 milestone.
- [`SHIP-LOG.md`](./SHIP-LOG.md): Versioned history (`v1`, `v2`, `v3`) of real user feedback, what changed, and how you verified it.
- [`NEXT-30-DAYS.md`](./NEXT-30-DAYS.md): Post-hackathon graduation template so you keep shipping after Sunday Dec 20.
- [`.agents/skills/ship-and-measure/SKILL.md`](./.agents/skills/ship-and-measure/SKILL.md): Portable Agent Skill for shipping small testable slices and measuring outside users.
- [`mcp.example.json`](./mcp.example.json): OAuth config to connect the Merry Shipmas Builder MCP.

## 1-minute setup

Copy the full open-standard kit into your project root:

```bash
cp ai-system/AGENTS.md ai-system/PLAN.md ai-system/SHIP-LOG.md ai-system/NEXT-30-DAYS.md ./
mkdir -p .agents/skills/ship-and-measure
cp ai-system/.agents/skills/ship-and-measure/SKILL.md .agents/skills/ship-and-measure/
```

Connect the Merry Shipmas Builder MCP by adding [`mcp.example.json`](./mcp.example.json) to your MCP client config (OAuth sign-in, no static token).

### 1-paste kickoff prompt for your coding agent

> Read `AGENTS.md`, `PLAN.md`, and `SHIP-LOG.md`. Connect to the `merry-shipmas` MCP if available and run `ms_next_step`. Ask me 3 quick questions to fill in `PLAN.md`, then help me ship a working public `v1` with zero forced login wall and outside-user tracking installed.

## 5-line outside-user telemetry snippets

Copy your project slug (`MS_PROJECT_SLUG`), project ID (`MS_PROJECT_ID`), and ingest key (`MS_INGEST_KEY`) from your Build tab (`/ms/build`) in `app.merryshipmas.com`.

### Web app or companion page (1 line before `</body>`)

```html
<script defer src="https://app.merryshipmas.com/u.js" data-project="your-project-slug"></script>
```

### Linq iMessage agent (Node.js 20+, client-side HMAC)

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

### Fetch.ai ASI:One agent (Python 3, client-side HMAC)

```python
import hmac, json, os, urllib.request
key, pid = os.environ["MS_INGEST_KEY"], os.environ["MS_PROJECT_ID"]
h = "u_" + hmac.digest(key.encode(), f"{pid}:fetch:{sender}".encode(), "sha256").hex()[:24]
req = urllib.request.Request("https://app.merryshipmas.com/api/v1/public/users", method="POST",
  data=json.dumps({"project_id": pid, "channel": "fetch", "hashed_person_id": h}).encode(),
  headers={"Content-Type": "application/json", "X-MS-Ingest-Key": key})
urllib.request.urlopen(req, timeout=3)
```

Raw phone numbers and agent addresses stay on your server and are never sent to Merry Shipmas.

## After Merry Shipmas ends

Your repo, `AGENTS.md`, `PLAN.md`, `SHIP-LOG.md`, `NEXT-30-DAYS.md`, and `.agents/skills/` stay 100% yours and keep working with any local coding agent. If you want live multi-agent or teammate handoffs after Dec 20, you can also plug this same repo into [Coreo](https://coreo.run).
