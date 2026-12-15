"""Serve Cityside and its read-only Eco-Counter connection on loopback."""
import http.client
import json
import mimetypes
import os
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
PORT = 8765
ROUTES = {
    "tags", "sites", "statistical/adt", "statistical/adt/by/site",
    "statistical/total", "validation/data/jobs", "history/traffic/raw",
    "history/traffic/aggregated", "history/traffic/timestamp",
}


def api_key():
    if value := os.environ.get("ECO_COUNTER_API_KEY"):
        return value.strip()
    config = ROOT / ".env.local"
    if config.is_file():
        for line in config.read_text(encoding="utf-8-sig").splitlines():
            name, _, value = line.partition("=")
            if name.strip() == "ECO_COUNTER_API_KEY":
                return value.strip().strip('"').strip("'")
    return ""


class Dashboard(BaseHTTPRequestHandler):
    def reply(self, status, body, content_type="application/json"):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.headers.get("Host") not in {f"localhost:{PORT}", f"127.0.0.1:{PORT}"}:
            return self.reply(403, b'{"error":"Local access only"}')
        url = urlsplit(self.path)
        if url.path.startswith("/api/eco/"):
            route = url.path.removeprefix("/api/eco/")
            if route in ROUTES or re.fullmatch(r"validation/data/jobs/[a-zA-Z0-9_-]+", route):
                return self.upstream(route, url.query)
        if url.path in {"/", "/index.html"}:
            file = ROOT / "index.html"
        elif re.fullmatch(r"/data/[a-zA-Z0-9_-]+\.(json|geojson|csv)", url.path):
            file = ROOT / url.path[1:]
        else:
            return self.reply(404, b'{"error":"Unknown route"}')
        if not file.is_file():
            return self.reply(404, b'{"error":"File unavailable"}')
        self.reply(200, file.read_bytes(), mimetypes.guess_type(file.name)[0] or "application/octet-stream")

    def upstream(self, route, query):
        key = api_key()
        if not key:
            return self.reply(503, b'{"error":"Configure ECO_COUNTER_API_KEY in .env.local"}')
        conn = http.client.HTTPSConnection("api.eco-counter.com", timeout=20)
        try:
            target = "/api/v2/" + route + ("?" + query if query else "")
            conn.request("GET", target, headers={"X-API-KEY": key, "Accept": "application/json"})
            response = conn.getresponse()
            if response.status != 200:
                message = f"Eco-Counter returned HTTP {response.status}"
                return self.reply(response.status if response.status >= 400 else 502,
                                  json.dumps({"error": message}).encode())
            body = response.read(8_000_001)
            if len(body) > 8_000_000:
                return self.reply(413, b'{"error":"Select a shorter date range"}')
            json.loads(body)
        except (OSError, ValueError, http.client.HTTPException):
            return self.reply(502, b'{"error":"Eco-Counter response unavailable"}')
        finally:
            conn.close()
        self.reply(200, body)


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", PORT), Dashboard) as server:
        print(f"Cityside: http://127.0.0.1:{PORT}", flush=True)
        server.serve_forever()
