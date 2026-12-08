"""
Day-1 Agentverse registration helper.
Prints your agent1q... address, @handle deep link, and readiness checks
so you register on Saturday and avoid the 8-24 hour ASI:One indexing lag.
"""

from __future__ import annotations

import os

try:
    from dotenv import load_dotenv

    load_dotenv()
except ImportError:
    pass


def get_agent_address() -> str:
    seed = os.getenv("AGENT_SEED", "shipmas-dev-seed-change-me")
    name = os.getenv("AGENT_NAME", "shipmas-specialist")
    try:
        from uagents import Agent

        agent = Agent(name=name, seed=seed)
        return str(agent.address)
    except ImportError:
        return "(install requirements.txt to derive your live agent1q... address)"


def main() -> None:
    handle = os.getenv("NEXT_PUBLIC_FETCH_HANDLE", "your-agent-handle").strip().lstrip("@")
    address = get_agent_address()
    project_id = os.getenv("MS_PROJECT_ID", "").strip()
    ingest_key = os.getenv("MS_INGEST_KEY", "").strip()
    model_id = (os.getenv("NEBIUS_MODEL_ID", "") or os.getenv("NEBIUS_MODEL", "")).strip()

    print("=== Fetch.ai Day-1 Registration Card ===")
    print(f"Agent name:         {os.getenv('AGENT_NAME', 'shipmas-specialist')}")
    print(f"Agentverse address: {address}")
    print(f"ASI:One handle:     @{handle}")
    print(f"Direct deep link:   https://asi1.ai/agent/{handle}")
    print(f"Nebius model ID:    {model_id or 'MISSING (set NEBIUS_MODEL_ID)'}")
    print(f"Shipmas telemetry:  {'READY' if (project_id and ingest_key) else 'MISSING MS_PROJECT_ID / MS_INGEST_KEY'}")
    print("")
    print("Next steps (60 seconds):")
    print("1. Run `python3 agent.py` and connect its mailbox in Agentverse.")
    print("2. Enable Chat Protocol on the agent profile so ASI:One indexes it early.")
    print(f"3. Test `@{handle}` in https://asi1.ai and verify a <15s reply.")
    print("4. Paste your agent1q... address in https://app.merryshipmas.com.")


if __name__ == "__main__":
    main()
