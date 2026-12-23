"""Exercise the real userscript in Firefox against name-field fixtures."""
from pathlib import Path
import json
import subprocess
import tempfile

script = Path(__file__).with_name('autofill.user.js').read_text()
with tempfile.TemporaryDirectory() as folder:
    root = Path(folder)
    (root / 'profile').mkdir()
    fixture = root / 'fixture.html'
    fixture.write_text('''<!doctype html><body><h1>Name autofill checks</h1>
<label>First name<input id="first_name"></label>
<label>Last name<input name="lastName"></label>
<input autocomplete="name">
<label>First name<input value="Keep"></label>
<label>Company name<input></label>
<label>Reference first name<input autocomplete="given-name"></label>
<input type="hidden" name="firstname">
<label>First name<input readonly></label>
<label>Last name<input disabled></label>
<label>Email<input type="email"></label>
<label>First name<input style="display:none"></label>
<script>
let events = 0;
document.addEventListener('input', () => events++);
document.addEventListener('change', () => events++);
''' + script + '''
const inputs = [...document.querySelectorAll('input')];
const expected = ['William','Seipp','William Seipp','Keep','','','','','','',''];
const results = expected.map((v,i) => ["field " + i, inputs[i].value === v]);
results.push(['input/change events', events === 6]);
inputs[0].value = '';
const late = document.createElement('input');
late.setAttribute('aria-label','Full name'); document.body.append(late);
setTimeout(() => {
 results.push(['late field', late.value === 'William Seipp']);
 results.push(['cleared field stays empty', inputs[0].value === '']);
 const text = results.map(([label,ok]) => label + ': ' + (ok?'PASS':'FAIL')).join('\\n');
 document.body.innerHTML = '<h1>Fixture results</h1><pre>' + text + '</pre>';
 // Headless Firefox has no DOM dump; send the verdict to a local receiver.
 fetch('/results', {method:'POST',body:JSON.stringify(results)});
}, 600);
</script>''')
    from http.server import BaseHTTPRequestHandler, HTTPServer
    import threading
    verdict = []
    ready = threading.Event()
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200); self.end_headers()
            self.wfile.write(fixture.read_bytes())
        def do_POST(self):
            verdict.extend(json.loads(self.rfile.read(int(self.headers['Content-Length']))))
            self.send_response(200); self.end_headers(); ready.set()
        def log_message(self, *args):
            pass
    server = HTTPServer(('127.0.0.1', 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    process = subprocess.Popen(['firefox', '--headless', '--no-remote', '--profile',
        str(root / 'profile'), f'http://127.0.0.1:{server.server_port}/'],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        assert ready.wait(25), 'Firefox did not return fixture results'
        for name, ok in verdict:
            print(f'{name}: {"PASS" if ok else "FAIL"}')
        assert all(ok for _, ok in verdict), 'Fixture failure'
    finally:
        process.terminate()
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill(); process.wait()
        server.shutdown()
