# Fetch.ai Agentverse Starter (`fetch-agent/`)

Minimal Python uAgents / Agentverse starter for the **Get your agent hired** challenge.

Built to eliminate the three main ASI:One failure modes:
1. **30-second `"Reasoning..."` hangs:** `agent.py` sends an immediate `ChatAcknowledgement` and wraps every turn in a hard 15-second `asyncio.wait_for` guard with a structured fallback reply.
2. **8 to 24 hour search indexing lag:** Run `register_stub.py` on Day 1 (Sat 12 or Sun 13 Dec) so your `agent1q...` address and `@handle` index early.
3. **Missing user telemetry:** `fetch_users_ping.py` is wired directly into the Chat Protocol handler and sends non-blocking pings (`channel: "fetch"`) to `POST https://app.merryshipmas.com/api/v1/public/users`.

## 60-Second Day-1 Registration Checklist (Do This Saturday)

- [ ] Copy `.env.example` to `.env` and set a unique `AGENT_SEED` and `NEXT_PUBLIC_FETCH_HANDLE`.
- [ ] Run `python3 register_stub.py` to print your `agent1q...` address and direct `https://asi1.ai/agent/<handle>` deep link.
- [ ] Start the stub agent (`python3 agent.py`) and register it on Agentverse with Chat Protocol enabled (`mailbox=True` or public endpoint).
- [ ] Send one test query via `@your-handle` inside `https://asi1.ai` to confirm it replies in under 15 seconds.
- [ ] Paste your `agent1q...` address (or Agentverse profile URL) and `MS_PROJECT_ID` / `MS_INGEST_KEY` into `app.merryshipmas.com` and `.env`.

## Quickstart

```bash
cp .env.example .env
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

# 1. Print your Day-1 address + asi1.ai deep link
python3 register_stub.py

# 2. Test the reply core locally without starting the uAgents server
python3 agent.py --local-test "Plan a 2-hour sprint to ship a working demo"

# 3. Run the Agentverse uAgent
python3 agent.py
```

## Verify with automated smoke test

```bash
python3 -m py_compile agent.py fetch_users_ping.py llm_client.py register_stub.py test_smoke.py
python3 test_smoke.py
```

Need help? Ask in Slack `#fetchai`.
