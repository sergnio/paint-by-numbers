import datetime, hashlib, json, os, subprocess, sys, threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
# Serves the app plus label.html, which saves hand edits to work/hand_numbers.json and rebuilds the label map.

HAND = "work/hand_numbers.json"
HISTORY = "work/hand_numbers.history.jsonl"
saving = threading.Lock()


def read_raw():
    return open(HAND, "rb").read() if os.path.exists(HAND) else b"[]"


def version(raw):
    return '"' + hashlib.sha1(raw).hexdigest() + '"'


def write(entries):
    raw = json.dumps(entries, indent=1).encode()
    with open(HISTORY, "a") as history:  # every save is kept, so no edit is ever lost
        history.write(json.dumps({"at": datetime.datetime.now().isoformat(timespec="seconds"), "entries": entries}) + "\n")
    with open(HAND + ".tmp", "wb") as f: f.write(raw)
    os.replace(HAND + ".tmp", HAND)
    return raw


class Handler(SimpleHTTPRequestHandler):
    def send_json(self, body, code=200, etag=None):
        data = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        if etag: self.send_header("ETag", etag)
        self.end_headers()
        self.wfile.write(data)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        if self.path == "/api/hand-numbers":
            raw = read_raw()
            return self.send_json(json.loads(raw), etag=version(raw))
        super().do_GET()

    def do_PUT(self):
        if self.path != "/api/hand-numbers": return self.send_json({"error": "not found"}, 404)
        entries = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        with saving:
            current = read_raw()
            sent = self.headers.get("If-Match")
            if sent and sent != version(current):  # pages opened before versions existed send none
                return self.send_json({"error": "out of date", "entries": json.loads(current)}, 409, version(current))
            raw = write(entries)
            build = subprocess.run([sys.executable, "work/export.py"], capture_output=True, text=True,
                                   env={**os.environ, "PYTHONPATH": "work"})
        if build.returncode: return self.send_json({"error": build.stderr[-2000:]}, 500, version(raw))
        self.send_json({"saved": len(entries), "summary": build.stdout.strip()}, etag=version(raw))


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8643
    print(f"http://localhost:{port}/label.html")
    ThreadingHTTPServer(("", port), partial(Handler, directory="app/public")).serve_forever()
