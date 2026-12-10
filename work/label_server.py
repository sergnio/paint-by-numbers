import datetime, hashlib, json, os, subprocess, sys, threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
# Serves the whole app; Edit mode saves hand edits to work/hand_numbers.json and rebuilds the label map.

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


def static_tag(path):
    if os.path.isdir(path): path = os.path.join(path, "index.html")
    if not os.path.isfile(path): return None
    stat = os.stat(path)
    return f'"{stat.st_mtime_ns:x}-{stat.st_size:x}"'


# Matches "*" or any tag across all the header's lines, ignoring the weak W/ prefix (RFC 9110 13.1.2).
def tag_listed(header_lines, tag):
    listed = [part.strip() for line in header_lines for part in line.split(",")]
    return "*" in listed or any(part.removeprefix("W/") == tag.removeprefix("W/") for part in listed)


class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"  # keeps connections open, so the page's many small files don't queue for new ones
    file_tag = None

    def send_json(self, body, code=200, etag=None):
        data = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        if etag: self.send_header("ETag", etag)
        self.end_headers()
        self.wfile.write(data)

    def end_headers(self):
        if self.path.startswith("/api/"): self.send_header("Cache-Control", "no-store")
        else:
            # Browsers keep files but check the tag each time, so a rebuilt label map is never stale.
            self.send_header("Cache-Control", "no-cache")
            if self.file_tag: self.send_header("ETag", self.file_tag)
        super().end_headers()

    def do_GET(self):
        if self.path == "/api/hand-numbers":
            raw = read_raw()
            return self.send_json(json.loads(raw), etag=version(raw))
        if not self.unchanged(): super().do_GET()

    def do_HEAD(self):
        if not self.unchanged(): super().do_HEAD()

    def unchanged(self):
        self.file_tag = static_tag(self.translate_path(self.path))
        if not self.file_tag or not tag_listed(self.headers.get_all("If-None-Match", []), self.file_tag): return False
        self.send_response(304)
        self.end_headers()
        return True

    def do_PUT(self):
        body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        if self.path != "/api/hand-numbers": return self.send_json({"error": "not found"}, 404)
        entries = json.loads(body)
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
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8642
    print(f"http://localhost:{port}/")
    ThreadingHTTPServer(("", port), partial(Handler, directory="app/public")).serve_forever()
