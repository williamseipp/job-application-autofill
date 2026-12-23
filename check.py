"""Exercise the real userscript in Firefox against application fixtures."""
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
const links = {linkedin:'https://www.linkedin.com/in/william-seipp-8250b196/',github:'https://github.com/williamseipp',project:'https://latticeplatform.io/'};
const GM_getValue = () => ({});
let edit, saved;
const GM_registerMenuCommand = (name, callback) => { if (name === 'Edit application links') edit = callback; };
const GM_setValue = (_, value) => saved = value;
const cases = [
 ['Linkedin Profile','type=url','linkedin'],
 ['LinkedIn URL ','','linkedin'],
 ['LinkedIn (optional)','type=url','linkedin'],
 ['Please provide a link to your LinkedIn profile:','','linkedin'],
 ['Please provide a link to your LinkedIn profile, if available:','','linkedin'],
 ['Please leave your GitHub or portfolio link if you have one:',''],
 ['Please leave your GitHub link if you have one:','','github'],
 ['GitHub','','github'],
 ['Project URL *','type=url','project'],
 ['','aria-label="Link to your project URL"','project'],
 ['LinkedIn, GitHub or portfolio','name=github'],
 ['Optional GitHub, Project, or other links','placeholder=LinkedIn'],
 ['Portfolio','id=project_url'],
 ['Website','type=url','project'],
 ['Personal website URL','','project'],
 ['Company website','type=url'],
 ['GitHub username','name=github'],
 ['GitHub repository URL','name=github'],
 ['LinkedIn','id=github'],
 ['GitHub','value=Keep',null,'Keep'],
 ['Link to your project','','project'],
 ['GitHub','disabled'],
 ['Project URL','readonly'],
 ['GitHub','type=hidden'],
];
for (const [label,attrs] of cases) document.body.insertAdjacentHTML('beforeend', '<label>'+label+'<input '+attrs+'></label>');
const questions = [
 ['Are you legally authorized to work in the United States?','Y'],
 ['Will you now, or in the future, require visa sponsorship?','N'],
 ['Are you eligible to work in the U.S.?','Y'],
 ['Are you authorized to work in Canada?',''],
 ['Will you require security clearance?',''],
 ['Will you NOT require visa sponsorship?',''],
 ['Are you authorized to work in the United States and Canada?',''],
 ['Are you legally authorized to work in the United States?','N','N'],
];
for (const [question,,initial] of questions) document.body.insertAdjacentHTML('beforeend', '<label>'+question+'<select><option value="">Select...</option><option value="Y">Yes</option><option value="N" '+(initial?'selected':'')+'>No</option></select></label>');
const salaryCases = [
 ['Expected Salary','required',true],
 ['What are your salary expectations?','aria-required="true"',true],
 ['What is your desired salary range?','',false],
 ['Expected Salary','required type=number',false],
 ['Expected Salary','required inputmode=decimal',false],
 ['Expected Salary','required pattern="[0-9]+"',false],
 ['Expected Salary','required maxlength=20',false],
 ['Minimum acceptable salary','required',false],
 ['Expected hourly pay','required',false],
 ['Expected Salary','required value=Keep',false,'Keep'],
 ['Expected Salary','required role=combobox',false],
];
for (const [label,attrs] of salaryCases) document.body.insertAdjacentHTML('beforeend','<label>'+label+'<input '+attrs+'></label>');
document.body.insertAdjacentHTML('beforeend','<label>Salary expectations<textarea required id="salary-text"></textarea></label>');
let events = 0;
document.addEventListener('input', () => events++);
document.addEventListener('change', () => events++);
''' + script.replace("location.hostname === 'jobs.gem.com'", "true") + '''
const inputs = [...document.querySelectorAll('input')];
const expected = ['William','Seipp','William Seipp','Keep','','','','','','',''];
const results = expected.map((v,i) => ["field " + i, inputs[i].value === v]);
results.push(['input/change events', events === 6 + 2*cases.filter(c=>c[2]).length + 12]);
const salaryAnswer = 'Open to compensation within the posted range, depending on responsibilities and the overall package.';
salaryCases.forEach(([label,,fills,initial],i)=>results.push([label+' salary '+i,inputs[11+cases.length+i].value === (initial || (fills?salaryAnswer:''))]));
results.push(['salary textarea',document.getElementById('salary-text').value === salaryAnswer]);
inputs[11+cases.length].value = '';
const selects = [...document.querySelectorAll('select')];
questions.forEach(([question,expected],i)=>results.push([question+' '+i,selects[i].value === expected]));
selects[0].value = '';
cases.forEach(([label,attrs,key,initial],i)=>results.push([label+' '+attrs,inputs[expected.length+i].value === (initial || links[key] || '')]));
window.prompt = () => '';
edit();
results.push(['clear saved links',Object.keys(saved).length === 3 && Object.values(saved).every(v=>v==='')]);
document.body.insertAdjacentHTML('beforeend','<div>LinkedIn URL<div><div><input id="gem"></div></div></div><div>GitHub<input id="ambiguous"><input></div>');
inputs[0].value = '';
inputs[expected.length].value = '';
const late = document.createElement('input');
late.setAttribute('aria-label','Full name'); document.body.append(late);
setTimeout(() => {
 results.push(['Gem caption', document.getElementById('gem').value === links.linkedin]);
 results.push(['shared caption', document.getElementById('ambiguous').value === '']);
 results.push(['late field', late.value === 'William Seipp']);
 results.push(['cleared field stays empty', inputs[0].value === '']);
 results.push(['cleared URL stays empty', inputs[expected.length].value === '']);
 results.push(['cleared authorization stays empty', selects[0].value === '']);
 results.push(['cleared salary stays empty', inputs[11+cases.length].value === '']);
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
