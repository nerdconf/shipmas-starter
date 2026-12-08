"""
Nebius Token Factory drop-in OpenAI-SDK adapter for Python.

Always points to https://api.tokenfactory.nebius.com/v1 and reads NEBIUS_MODEL_ID
from environment variables (never hardcodes retired models).
"""

from __future__ import annotations

import json
import os
import time
import urllib.request
from typing import Any

NEBIUS_DEFAULT_BASE_URL = "https://api.tokenfactory.nebius.com/v1"


def get_nebius_config(env: dict[str, str] | None = None) -> dict[str, str]:
    source = os.environ if env is None else env
    api_key = source.get("NEBIUS_API_KEY", "").strip()
    base_url = (
        source.get("NEBIUS_BASE_URL", NEBIUS_DEFAULT_BASE_URL).strip().rstrip("/")
    )
    model_id = (
        source.get("NEBIUS_MODEL_ID", "").strip()
        or source.get("NEBIUS_MODEL", "").strip()
    )

    if not api_key:
        raise ValueError("Missing NEBIUS_API_KEY in environment.")
    if not model_id:
        raise ValueError(
            "Missing NEBIUS_MODEL_ID in environment. Pick an active model from the Nebius Token Factory catalog."
        )

    return {
        "api_key": api_key,
        "base_url": base_url,
        "model_id": model_id,
    }


def create_openai_client(env: dict[str, str] | None = None):
    """Return an official openai.OpenAI client configured for Nebius Token Factory."""
    from openai import OpenAI

    cfg = get_nebius_config(env)
    return OpenAI(base_url=cfg["base_url"], api_key=cfg["api_key"])


def complete_with_nebius(
    prompt: str,
    *,
    system_prompt: str = "",
    temperature: float = 0.3,
    max_tokens: int = 400,
    timeout_seconds: float = 12.0,
    env: dict[str, str] | None = None,
) -> dict[str, Any]:
    """
    Execute a chat completion against Nebius Token Factory and return text + telemetry.
    Uses the official openai SDK if installed, falling back to Python stdlib HTTP.
    """
    cfg = get_nebius_config(env)
    messages: list[dict[str, str]] = []
    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})
    messages.append({"role": "user", "content": prompt})

    started = time.perf_counter()

    try:
        from openai import OpenAI  # type: ignore

        client = OpenAI(
            base_url=cfg["base_url"],
            api_key=cfg["api_key"],
            timeout=timeout_seconds,
        )
        completion = client.chat.completions.create(
            model=cfg["model_id"],
            messages=messages,
            temperature=temperature,
            max_tokens=max_tokens,
        )
        latency_ms = max(1, int((time.perf_counter() - started) * 1000))
        text = (completion.choices[0].message.content or "").strip()
        model_used = completion.model or cfg["model_id"]
        completion_tokens = (
            completion.usage.completion_tokens if completion.usage else None
        )
    except ImportError:
        payload = json.dumps(
            {
                "model": cfg["model_id"],
                "messages": messages,
                "temperature": temperature,
                "max_tokens": max_tokens,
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
        with urllib.request.urlopen(req, timeout=timeout_seconds) as resp:
            data = json.loads(resp.read().decode("utf-8"))

        latency_ms = max(1, int((time.perf_counter() - started) * 1000))
        choices = data.get("choices") or []
        text = ""
        if choices:
            text = ((choices[0].get("message") or {}).get("content") or "").strip()
        model_used = data.get("model") or cfg["model_id"]
        usage = data.get("usage") or {}
        completion_tokens = usage.get("completion_tokens")

    tokens_per_sec = (
        round((completion_tokens / latency_ms) * 1000, 1)
        if isinstance(completion_tokens, int) and completion_tokens > 0
        else None
    )

    return {
        "text": text,
        "telemetry": {
            "provider": "nebius-token-factory",
            "model": model_used,
            "latency_ms": latency_ms,
            "completion_tokens": completion_tokens,
            "tokens_per_sec": tokens_per_sec,
        },
    }


def format_telemetry_json(result: dict[str, Any]) -> dict[str, Any]:
    """Build a compact JSON payload for rendering a live model/latency badge."""
    t = result.get("telemetry") or {}
    model = str(t.get("model", "unconfigured"))
    latency_ms = int(t.get("latency_ms", 0))
    tps = t.get("tokens_per_sec")
    parts = [model, f"{latency_ms} ms"]
    if tps is not None:
        parts.append(f"{tps} tok/s")
    return {
        "provider": "nebius-token-factory",
        "model": model,
        "latency_ms": latency_ms,
        "tokens_per_sec": tps,
        "badge_text": f"Nebius Token Factory | {' | '.join(parts)}",
    }
