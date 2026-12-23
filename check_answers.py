"""Run agreed-answer and custom-control integration checks in desktop Firefox."""
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import json
import subprocess
import tempfile
import threading

root = Path(__file__).parent
results = []
ready = threading.Event()

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header('Content-Type', 'text/javascript; charset=utf-8' if self.path.endswith('.js') else 'text/html; charset=utf-8')
        self.end_headers()
        if self.path == '/autofill.user.js':
            self.wfile.write((root / 'autofill.user.js').read_bytes())
        elif self.path == '/answers-fixture.js':
            self.wfile.write((root / 'answers-fixture.js').read_bytes())
        else:
            self.wfile.write(b'<!doctype html><meta charset="utf-8"><body><script src="/answers-fixture.js"></script>')

    def do_POST(self):
        results.extend(json.loads(self.rfile.read(int(self.headers['Content-Length']))))
        self.send_response(200)
        self.end_headers()
        ready.set()

    def log_message(self, *args):
        pass

with tempfile.TemporaryDirectory() as profile:
    server = HTTPServer(('127.0.0.1', 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    process = subprocess.Popen(['firefox', '--headless', '--no-remote', '--profile', profile,
        f'http://127.0.0.1:{server.server_port}/'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        assert ready.wait(50), 'Firefox did not return agreed-answer results'
        for name, ok in results:
            print(f'{name}: {"PASS" if ok else "FAIL"}')
        assert results and all(ok for _, ok in results), 'Agreed-answer failure'
    finally:
        process.terminate()
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()
        server.shutdown()
