# Fetch.ai Agentverse Starter (`fetch-agent/`)

Minimal Python uAgents / Agentverse starter for the **Get your agent hired** challenge.

The starter acknowledges Chat Protocol messages immediately. It gives each turn 15 seconds by default and returns a clear fallback on timeout.
The Chat Protocol handler also sends a background telemetry ping with a project keyed `hashed_person_id`, without the sender's address.

## Registration checklist

- [ ] Copy `.env.example` to `.env` and set a unique `AGENT_SEED` and `NEXT_PUBLIC_FETCH_HANDLE`.
- [ ] Run `python3 register_stub.py` to print your `agent1q...` address and direct `https://asi1.ai/ai/<handle>` link.
- [ ] Start the agent (`python3 agent.py`) and register it on Agentverse with [Chat Protocol enabled](https://docs.agentverse.ai/documentation/getting-started/enable-chat-protocol).
- [ ] Send a test query with `@your-handle` in [ASI:One](https://asi1.ai) to check that the agent replies.
- [ ] Submit your agent address or Agentverse profile URL at [Merry Shipmas](https://app.merryshipmas.com).
- [ ] Copy `MS_PROJECT_ID` and `MS_INGEST_KEY` from Merry Shipmas into `.env`.

## Quickstart

```bash
cp .env.example .env
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

# 1. Print your address and ASI:One link
python3 register_stub.py

# 2. Test the reply locally without starting the agent or recording telemetry
python3 agent.py --local-test "Plan a 2-hour sprint to ship a working demo"

# 3. Run the Agentverse uAgent
python3 agent.py
```

## Verify with automated smoke test

```bash
python3 -m py_compile agent.py fetch_users_ping.py llm_client.py register_stub.py test_smoke.py
python3 test_smoke.py
```

Need help? Ask in `#help-fetch` at [merryshipmas.com/chat](https://merryshipmas.com/chat).
