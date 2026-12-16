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


def api_key(variable="ECO_COUNTER_API_KEY"):
    if value := os.environ.get(variable):
        return value.strip()
    config = ROOT / ".env.local"
    if config.is_file():
        for line in config.read_text(encoding="utf-8-sig").splitlines():
            name, _, value = line.partition("=")
            if name.strip() == variable:
                return value.strip().strip('"').strip("'")
    return ""


class Dashboard(BaseHTTPRequestHandler):
    def do_POST(self):
        host = self.headers.get("Host")
        if host not in {f"localhost:{PORT}", f"127.0.0.1:{PORT}"} or self.headers.get("Origin") != "http://" + host:
            return self.reply(403, b'{"error":"Local origin required"}')
        if self.path != "/api/chat":
            return self.reply(404, b'{"error":"Unknown route"}')
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 32768:
                raise ValueError()
            body = json.loads(self.rfile.read(size))
            messages = body["messages"]
            if not isinstance(messages, list) or not 1 <= len(messages) <= 9 or any(
                m["role"] not in ("user", "assistant") or not isinstance(m["content"], str)
                or not 0 < len(m["content"]) <= 4000 for m in messages
            ) or messages[-1]["role"] != "user":
                raise ValueError()
        except (ValueError, KeyError, TypeError):
            return self.reply(400, b'{"error":"Invalid chat message"}')
        key = api_key("GROQ_API_KEY")
        if not key:
            return self.reply(503, b'{"error":"Missing GROQ_API_KEY"}')
        prompt = "You are the Cityside dashboard assistant. Answer in the user's language. Use the supplied dashboard snapshot for metrics. Scores are illustrative. Acknowledge unavailable information. Snapshot: " + json.dumps(body.get("context", {}))
        payload = {"model":"openai/gpt-oss-20b","max_completion_tokens":450,
                   "messages":[{"role":"system","content":prompt}] + [{"role":m["role"],"content":m["content"]} for m in messages]}
        conn = http.client.HTTPSConnection("api.groq.com", timeout=25)
        try:
            conn.request("POST", "/openai/v1/chat/completions", json.dumps(payload),
                         {"Authorization":"Bearer " + key,"Content-Type":"application/json"})
            response = conn.getresponse()
            if response.status != 200:
                return self.reply(502, json.dumps({"error":f"Groq HTTP {response.status}"}).encode())
            reply = json.load(response)["choices"][0]["message"]["content"]
            self.reply(200, json.dumps({"reply":reply}).encode())
        except (OSError, ValueError, KeyError, TypeError, IndexError, http.client.HTTPException):
            self.reply(502, b'{"error":"Groq response unavailable"}')
        finally:
            conn.close()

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
        elif url.path == "/assets/markdown-it/markdown-it.min.js":
            file = ROOT / url.path[1:]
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
