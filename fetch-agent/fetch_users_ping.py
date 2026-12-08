"""
Merry Shipmas x Fetch.ai - Drop-in Agent Usage Telemetry Snippet (uAgents / Agentverse)

Counts unique users & messages in real time for Merry Shipmas dashboards.
The server hashes `person_id` using MS_USERS_SALT - no raw PII is stored.
Non-blocking & fail-safe: a network hiccup never interrupts the agent's reply.
"""

import asyncio
import json
import os
import urllib.request

MS_USERS_ENDPOINT = os.getenv(
    "MS_USERS_ENDPOINT",
    "https://app.merryshipmas.com/api/v1/public/users",
)
MS_PROJECT_ID = os.getenv("MS_PROJECT_ID", "")
MS_INGEST_KEY = os.getenv("MS_INGEST_KEY", "")


def _post_ping(sender: str) -> None:
    if not (MS_PROJECT_ID and MS_INGEST_KEY and sender):
        return
    payload = json.dumps(
        {
            "project_id": MS_PROJECT_ID,
            "channel": "fetch",
            "person_id": str(sender),
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        MS_USERS_ENDPOINT,
        data=payload,
        headers={
            "Content-Type": "application/json",
            "X-MS-Ingest-Key": MS_INGEST_KEY,
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=3):
            pass
    except Exception:
        # Never block or crash the builder's agent on telemetry errors.
        pass


def track_shipmas_user(sender: str) -> None:
    """Call inside your uAgents Chat Protocol @chat_proto.on_message(ChatMessage) handler."""
    try:
        loop = asyncio.get_running_loop()
        loop.run_in_executor(None, _post_ping, sender)
    except RuntimeError:
        _post_ping(sender)


# --- Example usage inside an Agentverse / uAgents ChatMessage handler ---
#
# @chat_proto.on_message(ChatMessage)
# async def handle_message(ctx: Context, sender: str, msg: ChatMessage):
#     track_shipmas_user(sender)
#     ...
