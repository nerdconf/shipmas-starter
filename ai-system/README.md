# Day-1 AI Operating System (`ai-system/`)

Copy these files into the root of your project on Day 1 so your coding agent (Cursor, Claude Code, Codex, or Shelled AI) has crisp context all week and your project stays maintainable after Sun 20 Dec.

## Files

- [`PLAN.md`](./PLAN.md): 7-day ship roadmap from Day-1 live URL to post-hackathon milestone.
- [`AGENTS.md`](./AGENTS.md): Ground rules for AI coding agents working in your repo (no login walls, sub-15s reply SLA, PII scrubbing, automated verification).
- [`SHIP-LOG.md`](./SHIP-LOG.md): Versioned changelog that doubles as your Merry Shipmas 2/2/1 iteration proof.
- [`mcp.example.json`](./mcp.example.json): Placeholder configuration to connect the Merry Shipmas Builder MCP inside your IDE or agent host.

## 60-second setup

```bash
cp ai-system/PLAN.md ai-system/AGENTS.md ai-system/SHIP-LOG.md ./
```

Fill in the bracketed fields in `PLAN.md` before writing your first feature. Update `SHIP-LOG.md` every time you push a user-facing change.
