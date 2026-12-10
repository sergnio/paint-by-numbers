import json, os, subprocess, sys, threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
# Serves the app plus label.html, which saves clicked numbers to work/hand_numbers.json and rebuilds the label map.

HAND = "work/hand_numbers.json"
saving = threading.Lock()


def load():
    return json.load(open(HAND)) if os.path.exists(HAND) else []


class Handler(SimpleHTTPRequestHandler):
    def send_json(self, body, code=200):
        data = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        if self.path == "/api/hand-numbers": return self.send_json(load())
        super().do_GET()

    def do_PUT(self):
        if self.path != "/api/hand-numbers": return self.send_json({"error": "not found"}, 404)
        entries = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        with saving:
            json.dump(entries, open(HAND, "w"), indent=1)
            build = subprocess.run([sys.executable, "work/export.py"], capture_output=True, text=True,
                                   env={**os.environ, "PYTHONPATH": "work"})
        if build.returncode: return self.send_json({"error": build.stderr[-2000:]}, 500)
        self.send_json({"saved": len(entries), "summary": build.stdout.strip()})


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8643
    print(f"http://localhost:{port}/label.html")
    ThreadingHTTPServer(("", port), partial(Handler, directory="app/public")).serve_forever()
