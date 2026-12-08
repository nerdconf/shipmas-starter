"""Automated unit + HTTP smoke tests for fetch-agent/."""

from __future__ import annotations

import asyncio
import json
import os
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer

import agent
import fetch_users_ping


class _MockServer:
    def __init__(self) -> None:
        self.ingest_calls: list[dict] = []
        self.llm_calls: list[dict] = []
        parent = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, format: str, *args) -> None:
                return

            def do_POST(self) -> None:
                length = int(self.headers.get("Content-Length", "0"))
                raw = self.rfile.read(length).decode("utf-8")
                body = json.loads(raw or "{}")

                if self.path == "/api/v1/public/users":
                    parent.ingest_calls.append(
                        {
                            "ingest_key": self.headers.get("X-MS-Ingest-Key"),
                            "body": body,
                        }
                    )
                    self.send_response(200)
                    self.send_header("Content-Type", "application/json")
                    self.end_headers()
                    self.wfile.write(b'{"ok": true}')
                    return

                if self.path == "/v1/chat/completions":
                    parent.llm_calls.append(
                        {
                            "auth": self.headers.get("Authorization"),
                            "body": body,
                        }
                    )
                    reply = {
                        "model": body.get("model"),
                        "choices": [
                            {
                                "message": {
                                    "content": "Found 2 direct flights and prepared booking options."
                                }
                            }
                        ],
                    }
                    self.send_response(200)
                    self.send_header("Content-Type", "application/json")
                    self.end_headers()
                    self.wfile.write(json.dumps(reply).encode("utf-8"))
                    return

                self.send_response(404)
                self.end_headers()

        self._server = HTTPServer(("127.0.0.1", 0), Handler)
        self.base_url = f"http://127.0.0.1:{self._server.server_address[1]}"
        self._thread = threading.Thread(target=self._server.serve_forever, daemon=True)
        self._thread.start()

    def close(self) -> None:
        self._server.shutdown()
        self._server.server_close()


class FetchAgentSmokeTests(unittest.TestCase):
    def setUp(self) -> None:
        self.mock = _MockServer()
        self._orig_env = dict(os.environ)
        os.environ["NEBIUS_API_KEY"] = "test-nebius-key"
        os.environ["NEBIUS_BASE_URL"] = f"{self.mock.base_url}/v1"
        os.environ["NEBIUS_MODEL_ID"] = "meta-llama/Meta-Llama-3.1-8B-Instruct"

        fetch_users_ping.MS_USERS_ENDPOINT = f"{self.mock.base_url}/api/v1/public/users"
        fetch_users_ping.MS_PROJECT_ID = "proj_fetch_smoke"
        fetch_users_ping.MS_INGEST_KEY = "ingest_secret_fetch"

    def tearDown(self) -> None:
        self.mock.close()
        os.environ.clear()
        os.environ.update(self._orig_env)

    def test_end_to_end_query_and_telemetry(self) -> None:
        async def run():
            reply = await agent.handle_user_query(
                "Find direct flights from SFO to LHR tomorrow",
                sender="agent1qtestuser0001",
                sla_seconds=5.0,
            )
            await asyncio.sleep(0.1)
            return reply

        reply = asyncio.run(run())
        self.assertIn("### Specialist Result", reply)
        self.assertIn("Found 2 direct flights", reply)
        self.assertIn("meta-llama/Meta-Llama-3.1-8B-Instruct", reply)
        self.assertIn("status: completed", reply)

        self.assertEqual(len(self.mock.ingest_calls), 1)
        self.assertEqual(self.mock.ingest_calls[0]["ingest_key"], "ingest_secret_fetch")
        self.assertEqual(
            self.mock.ingest_calls[0]["body"],
            {
                "project_id": "proj_fetch_smoke",
                "channel": "fetch",
                "person_id": "agent1qtestuser0001",
            },
        )
        self.assertEqual(len(self.mock.llm_calls), 1)
        self.assertEqual(
            self.mock.llm_calls[0]["body"]["model"],
            "meta-llama/Meta-Llama-3.1-8B-Instruct",
        )

    def test_sla_timeout_guard_returns_fast_fallback(self) -> None:
        async def slow_worker(_prompt: str) -> dict:
            await asyncio.sleep(2.0)
            return {"text": "too late", "model": "slow", "latency_ms": 2000}

        started = time.perf_counter()
        reply = asyncio.run(
            agent.handle_user_query(
                "Slow request",
                sender="agent1qslowtest",
                sla_seconds=0.15,
                worker=slow_worker,
                track_usage=False,
            )
        )
        elapsed = time.perf_counter() - started
        self.assertLess(elapsed, 0.8)
        self.assertIn("Fast Fallback (SLA Guard Triggered)", reply)
        self.assertIn("status: fallback_timeout", reply)

    def test_telemetry_never_raises_on_network_failure(self) -> None:
        fetch_users_ping.MS_USERS_ENDPOINT = "http://127.0.0.1:1/unreachable"
        fetch_users_ping._post_ping("agent1qunreachable")


if __name__ == "__main__":
    unittest.main(verbosity=2)
