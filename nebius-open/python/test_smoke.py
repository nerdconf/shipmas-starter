"""Automated smoke tests for nebius-open/python/."""

from __future__ import annotations

import json
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer

import nebius_client


class _MockNebiusServer:
    def __init__(self) -> None:
        self.calls: list[dict] = []
        parent = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, format: str, *args) -> None:
                return

            def do_POST(self) -> None:
                length = int(self.headers.get("Content-Length", "0"))
                body = json.loads(self.rfile.read(length).decode("utf-8") or "{}")
                if self.path == "/v1/chat/completions":
                    parent.calls.append(
                        {
                            "auth": self.headers.get("Authorization"),
                            "body": body,
                        }
                    )
                    reply = {
                        "model": body.get("model"),
                        "usage": {"completion_tokens": 30},
                        "choices": [
                            {"message": {"content": "Python open-model response OK."}}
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


class NebiusPythonSmokeTests(unittest.TestCase):
    def setUp(self) -> None:
        self.mock = _MockNebiusServer()

    def tearDown(self) -> None:
        self.mock.close()

    def test_requires_env_model_id(self) -> None:
        with self.assertRaises(ValueError):
            nebius_client.get_nebius_config({"NEBIUS_API_KEY": "test-key"})

    def test_default_base_url_is_token_factory(self) -> None:
        cfg = nebius_client.get_nebius_config(
            {
                "NEBIUS_API_KEY": "test-key",
                "NEBIUS_MODEL_ID": "meta-llama/Meta-Llama-3.1-8B-Instruct",
            }
        )
        self.assertEqual(cfg["base_url"], "https://api.tokenfactory.nebius.com/v1")

    def test_complete_and_telemetry_badge(self) -> None:
        env = {
            "NEBIUS_API_KEY": "test-py-key",
            "NEBIUS_BASE_URL": f"{self.mock.base_url}/v1",
            "NEBIUS_MODEL_ID": "meta-llama/Meta-Llama-3.1-8B-Instruct",
        }
        result = nebius_client.complete_with_nebius(
            "Give me one crisp sentence.",
            system_prompt="Be concise.",
            env=env,
        )
        self.assertEqual(result["text"], "Python open-model response OK.")
        self.assertEqual(
            result["telemetry"]["model"], "meta-llama/Meta-Llama-3.1-8B-Instruct"
        )
        self.assertGreaterEqual(result["telemetry"]["latency_ms"], 1)
        self.assertGreater(result["telemetry"]["tokens_per_sec"], 0)

        badge = nebius_client.format_telemetry_json(result)
        self.assertEqual(badge["provider"], "nebius-token-factory")
        self.assertIn("Nebius Token Factory | meta-llama/Meta-Llama-3.1-8B-Instruct", badge["badge_text"])

        self.assertEqual(len(self.mock.calls), 1)
        self.assertEqual(self.mock.calls[0]["auth"], "Bearer test-py-key")
        self.assertEqual(
            self.mock.calls[0]["body"]["model"],
            "meta-llama/Meta-Llama-3.1-8B-Instruct",
        )


if __name__ == "__main__":
    unittest.main(verbosity=2)
