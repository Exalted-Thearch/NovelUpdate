"""Local-only mock service for testing the Node/Python bridge.

This deliberately does not solve challenges or return usable Turnstile tokens.
It verifies that the scraper can reach a separate Python process safely.
"""
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import os


class Handler(BaseHTTPRequestHandler):
    def _send(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            return self._send(200, {"ok": True, "service": "turnstile-bridge-mock"})
        if self.path == "/test":
            return self._send(200, {
                "ok": True,
                "mode": "mock",
                "message": "Bridge communication succeeded; no challenge was solved."
            })
        return self._send(404, {"ok": False, "error": "not_found"})

    def log_message(self, fmt, *args):
        print("[bridge-mock] " + (fmt % args))


if __name__ == "__main__":
    host = "127.0.0.1"
    port = int(os.environ.get("TURNSTILE_BRIDGE_PORT", "8787"))
    print(f"Mock bridge listening on http://{host}:{port}")
    HTTPServer((host, port), Handler).serve_forever()
