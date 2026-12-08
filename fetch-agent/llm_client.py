"""
Nebius Token Factory / OpenAI-compatible client for the Fetch.ai starter.
Reads NEBIUS_MODEL_ID from env (never hardcodes retired models) and enforces a 12s timeout.
"""

from __future__ import annotations

import json
import os
import time
import urllib.request
from typing import Any

DEFAULT_NEBIUS_BASE_URL = "https://api.tokenfactory.nebius.com/v1"
DEFAULT_SYSTEM_PROMPT = (
    "You are a fast, specialized Agentverse agent on ASI:One. "
    "Complete the user's request with concrete steps or structured output in under 120 words."
)


def resolve_nebius_config() -> dict[str, str]:
    api_key = os.getenv("NEBIUS_API_KEY", "").strip()
    base_url = os.getenv("NEBIUS_BASE_URL", DEFAULT_NEBIUS_BASE_URL).strip().rstrip("/")
    model_id = (
        os.getenv("NEBIUS_MODEL_ID", "").strip()
        or os.getenv("NEBIUS_MODEL", "").strip()
    )
    return {
        "api_key": api_key,
        "base_url": base_url,
        "model_id": model_id,
    }


def complete_sync(
    user_text: str,
    *,
    system_prompt: str = DEFAULT_SYSTEM_PROMPT,
    timeout_seconds: float | None = None,
) -> dict[str, Any]:
    """Run a chat completion against Nebius Token Factory and return text + telemetry."""
    started = time.perf_counter()
    cfg = resolve_nebius_config()
    timeout = timeout_seconds or float(os.getenv("LLM_TIMEOUT_SECONDS", "12"))
    clean_prompt = (user_text or "").strip()

    if not cfg["api_key"] or not cfg["model_id"]:
        latency_ms = max(1, int((time.perf_counter() - started) * 1000))
        return {
            "text": (
                f'Stub reply for "{clean_prompt or "hello"}". '
                "Set NEBIUS_API_KEY and NEBIUS_MODEL_ID in .env to run live open-model inference."
            ),
            "model": cfg["model_id"] or "unconfigured (set NEBIUS_MODEL_ID)",
            "provider": "local-stub",
            "latency_ms": latency_ms,
        }

    payload = json.dumps(
        {
            "model": cfg["model_id"],
            "temperature": 0.2,
            "max_tokens": 320,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": clean_prompt or "hello"},
            ],
        }
    ).encode("utf-8")

    req = urllib.request.Request(
        f'{cfg["base_url"]}/chat/completions',
        data=payload,
        headers={
            "Content-Type": "application/json",
            "Authorization": f'Bearer {cfg["api_key"]}',
        },
        method="POST",
    )

    with urllib.request.urlopen(req, timeout=timeout) as resp:
        data = json.loads(resp.read().decode("utf-8"))

    latency_ms = max(1, int((time.perf_counter() - started) * 1000))
    choices = data.get("choices") or []
    content = ""
    if choices:
        content = ((choices[0].get("message") or {}).get("content") or "").strip()

    return {
        "text": content or "Done. Reply with a follow-up task if you need another step.",
        "model": data.get("model") or cfg["model_id"],
        "provider": "nebius-token-factory",
        "latency_ms": latency_ms,
    }
