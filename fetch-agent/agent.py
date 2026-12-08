"""
Merry Shipmas Fetch.ai uAgents / Agentverse Starter.

Features:
- Immediate ChatAcknowledgement on every inbound ChatMessage
- Non-blocking Merry Shipmas telemetry via fetch_users_ping.track_shipmas_user(sender)
- Hard 15-second SLA guard (asyncio.wait_for) with clean structured fallback
- Structured ASI:One response helper showing live model + latency proof
"""

from __future__ import annotations

import argparse
import asyncio
import os
import time
from datetime import datetime, timezone
from typing import Awaitable, Callable, Sequence
from uuid import uuid4

try:
    from dotenv import load_dotenv

    load_dotenv()
except ImportError:
    pass

from fetch_users_ping import track_shipmas_user
from llm_client import complete_sync

SLA_TIMEOUT_SECONDS = float(os.getenv("AGENT_SLA_SECONDS", "15"))


def format_structured_reply(
    *,
    title: str,
    summary: str,
    actions: Sequence[str] = (),
    model: str = "unconfigured",
    latency_ms: int = 0,
    status: str = "completed",
) -> str:
    """Build a crisp structured reply readable in ASI:One chat cards."""
    lines = [
        f"### {title}",
        "",
        summary.strip(),
    ]
    if actions:
        lines.append("")
        lines.append("**Next actions:**")
        for idx, action in enumerate(actions, start=1):
            lines.append(f"{idx}. {action}")
    lines.append("")
    lines.append(f"`status: {status} | model: {model} | latency: {latency_ms} ms`")
    return "\n".join(lines)


async def run_specialist_task(user_text: str) -> dict:
    """
    Replace or extend this function with your real tool call, external API call,
    or stateful workflow. Keep total runtime well under 15 seconds.
    """
    return await asyncio.to_thread(complete_sync, user_text)


async def handle_user_query(
    user_text: str,
    *,
    sender: str = "local-tester",
    sla_seconds: float | None = None,
    worker: Callable[[str], Awaitable[dict]] = run_specialist_task,
    track_usage: bool = True,
) -> str:
    """Core async query handler enforcing the <15s SLA guard and telemetry ping."""
    if track_usage:
        track_shipmas_user(sender)

    deadline = SLA_TIMEOUT_SECONDS if sla_seconds is None else sla_seconds
    started = time.perf_counter()

    try:
        result = await asyncio.wait_for(worker(user_text), timeout=deadline)
        return format_structured_reply(
            title="Specialist Result",
            summary=result.get("text", ""),
            actions=[
                "Reply with a specific constraint to refine this result.",
                "Ask me to run the next step in your workflow.",
            ],
            model=str(result.get("model", "unconfigured")),
            latency_ms=int(result.get("latency_ms", 0)),
            status="completed",
        )
    except asyncio.TimeoutError:
        elapsed_ms = int((time.perf_counter() - started) * 1000)
        return format_structured_reply(
            title="Fast Fallback (SLA Guard Triggered)",
            summary=(
                "The upstream tool took longer than the 15-second ASI:One reply window, "
                "so I returned early instead of hanging."
            ),
            actions=[
                "Retry with a narrower request or fewer items.",
                "Send 'status' to verify the agent is healthy.",
            ],
            model=os.getenv("NEBIUS_MODEL_ID", "timeout-guard"),
            latency_ms=elapsed_ms,
            status="fallback_timeout",
        )
    except Exception as exc:
        elapsed_ms = int((time.perf_counter() - started) * 1000)
        return format_structured_reply(
            title="Temporary Tool Error",
            summary=f"Could not complete that request right now ({type(exc).__name__}).",
            actions=["Try again in a few seconds with a concrete input."],
            model=os.getenv("NEBIUS_MODEL_ID", "error-guard"),
            latency_ms=elapsed_ms,
            status="fallback_error",
        )


def create_uagent():
    """Construct the uAgents Agent + Chat Protocol instance."""
    from uagents import Agent, Context, Protocol
    from uagents_core.contrib.protocols.chat import (
        ChatAcknowledgement,
        ChatMessage,
        TextContent,
        chat_protocol_spec,
    )

    agent = Agent(
        name=os.getenv("AGENT_NAME", "shipmas-specialist"),
        seed=os.getenv("AGENT_SEED", "shipmas-dev-seed-change-me"),
        port=int(os.getenv("AGENT_PORT", "8001")),
        mailbox=os.getenv("AGENT_MAILBOX", "true").lower() == "true",
    )

    chat_proto = Protocol(spec=chat_protocol_spec)

    @chat_proto.on_message(ChatMessage)
    async def on_chat_message(ctx: Context, sender: str, msg: ChatMessage):
        # 1. Non-blocking Merry Shipmas usage ping (never blocks reply)
        track_shipmas_user(sender)

        # 2. Immediate acknowledgement so ASI:One knows the agent is alive
        await ctx.send(
            sender,
            ChatAcknowledgement(
                timestamp=datetime.now(timezone.utc),
                acknowledged_msg_id=msg.msg_id,
            ),
        )

        # 3. Extract text parts from the inbound message
        text_parts = [
            item.text
            for item in msg.content
            if isinstance(item, TextContent) and getattr(item, "text", "").strip()
        ]
        user_text = "\n".join(text_parts).strip()
        if not user_text:
            return

        # 4. Run specialist workflow under the hard <15s SLA guard
        reply_text = await handle_user_query(
            user_text,
            sender=sender,
            track_usage=False,  # Already tracked in step 1
        )

        await ctx.send(
            sender,
            ChatMessage(
                timestamp=datetime.now(timezone.utc),
                msg_id=uuid4(),
                content=[TextContent(type="text", text=reply_text)],
            ),
        )

    @chat_proto.on_message(ChatAcknowledgement)
    async def on_ack(ctx: Context, sender: str, msg: ChatAcknowledgement):
        ctx.logger.debug(f"Ack from {sender} for {msg.acknowledged_msg_id}")

    agent.include(chat_proto, publish_manifest=True)
    return agent


def main() -> None:
    parser = argparse.ArgumentParser(description="Merry Shipmas Fetch.ai uAgent starter")
    parser.add_argument(
        "--local-test",
        type=str,
        default="",
        help="Run a single query locally and print the structured reply without starting uAgents.",
    )
    args = parser.parse_args()

    if args.local_test:
        output = asyncio.run(handle_user_query(args.local_test, sender="local-cli"))
        print(output)
        return

    agent = create_uagent()
    print(f"Starting Fetch.ai agent: {agent.name}")
    print(f"Agentverse address: {agent.address}")
    agent.run()


if __name__ == "__main__":
    main()
