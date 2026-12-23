"""Exercise saved résumé attachment and upload failures in real Firefox.

Optional --pdf PATH tests private PDF bytes without adding them to Git.
"""
from pathlib import Path
import argparse
import base64
import json
from http.server import BaseHTTPRequestHandler, HTTPServer
import subprocess
import tempfile
import threading

parser = argparse.ArgumentParser()
parser.add_argument('--pdf', type=Path)
args = parser.parse_args()
pdf = args.pdf.read_bytes() if args.pdf else b'%PDF-1.7\nfixture\n%%EOF\n'
assert pdf.startswith(b'%PDF-')
payload = {'name': 'William_Seipp_Resume.pdf', 'base64': base64.b64encode(pdf).decode(), 'lastModified': 0}
script = Path(__file__).with_name('autofill.user.js').read_text()
fixture = '''<!doctype html><meta charset="utf-8"><body><script>
const source = SOURCE;
const savedPDF = PAYLOAD;
const results = [];
const check = (name, ok) => results.push([name, !!ok]);
const wait = () => new Promise(resolve => setTimeout(resolve, 250));
function setup(mode, markup='<label>Résumé<input type=file id=resume accept=".pdf,.docx"></label>') {
 const frame = document.createElement('iframe'); document.body.append(frame);
 const w = frame.contentWindow, doc = w.document;
 doc.body.innerHTML = '<input id=first_name><input id=last_name>' + markup;
 const menus = {};
 let record = mode === 'missing' ? null : mode === 'corrupt' ? {...savedPDF, base64:'invalid'} : savedPDF;
 w.GM_getValue = (key, fallback) => {
  if (key !== 'resumePDF') return fallback;
  if (mode === 'storage-error') throw new Error('storage unavailable');
  return record;
 };
 w.GM_setValue = (key, value) => { if (key === 'resumePDF') record = value; };
 w.GM_registerMenuCommand = (name, callback) => { menus[name] = callback; };
 if (mode === 'transfer-error') w.DataTransfer = function() {throw new Error('unsupported');};
 if (mode === 'setter-error') Object.defineProperty(doc.getElementById('resume'),'files',{get:()=>[],set:()=>{throw new Error('blocked');}});
 let changes = 0;
 doc.addEventListener('change', event => {if (event.target.type === 'file') changes++;});
 if (mode === 'existing') {
  const transfer = new w.DataTransfer(); transfer.items.add(new w.File(['existing'],'Existing.pdf',{type:'application/pdf'}));
  doc.getElementById('resume').files = transfer.files;
 }
 if (mode === 'rejected') doc.getElementById('resume').addEventListener('change', event => {event.target.value='';});
 w.eval(source);
 return {w,doc,frame,menus,record:()=>record,changes:()=>changes};
}
(async () => {
 for (const mode of ['saved','missing','corrupt','storage-error','transfer-error','setter-error','existing','rejected']) {
  const test = setup(mode), input=test.doc.getElementById('resume');
  check(mode+' keeps contact filling',test.doc.getElementById('first_name').value==='William');
  if(mode==='saved') {
   check('PDF attached with original name and MIME',input.files[0]?.name===savedPDF.name && input.files[0]?.type==='application/pdf');
   const bytes = new Uint8Array(await input.files[0].arrayBuffer());
   let binary=''; for(const byte of bytes) binary+=String.fromCharCode(byte);
   check('attached bytes unchanged',btoa(binary)===savedPDF.base64);
   check('one change notification',test.changes()===1);
   input.value=''; test.doc.body.append(test.doc.createElement('div')); await wait();
   check('cleared upload stays empty',input.files.length===0 && test.changes()===1);
  } else if(mode==='existing') check('existing attachment preserved',input.files[0]?.name==='Existing.pdf' && test.changes()===0);
  else if(mode==='rejected') {test.doc.body.append(test.doc.createElement('div'));await wait();check('site rejection does not loop',input.files.length===0 && test.changes()===1);}
  else check(mode+' leaves upload manual',!input.files.length);
  test.frame.remove();
 }
 for(const [name,markup] of [
  ['cover letter','<label>Cover letter<input type=file id=cover></label>'],
  ['generic attachment','<label>Attach<input type=file></label>'],
  ['unsupported accept','<label>Resume<input type=file accept=".docx"></label>'],
  ['disabled upload','<label>Resume<input type=file disabled></label>'],
  ['ambiguous multiple uploads','<label>Resume<input type=file></label><label>CV<input type=file></label>'],
 ]) {
  const test=setup('saved',markup);
  check(name+' untouched',[...test.doc.querySelectorAll('input[type=file]')].every(e=>!e.files.length));
  test.frame.remove();
 }
 const caption=setup('saved','<label>Résumé<input type=file id=random-id></label>');
 check('accented caption without helpful ID',caption.doc.getElementById('random-id').files.length===1);caption.frame.remove();
 const workable=setup('saved','<span id="resume-caption">Resume</span><label for="upload">Choose file</label><input type=file id=upload aria-labelledby="resume-caption" accept=".pdf,.doc,.docx" hidden><label>Photo<input type=file accept="image/*"></label><label>Please upload professional references<input type=file accept=".pdf"></label>');
 check('Workable-style upload filled',workable.doc.getElementById('upload').files.length===1);
 check('photo and references untouched',[...workable.doc.querySelectorAll('input[type=file]')].slice(1).every(e=>!e.files.length));workable.frame.remove();
 const late=setup('saved','<label>Cover letter<input type=file></label>');
 late.doc.body.insertAdjacentHTML('beforeend','<label>CV<input type=file id=late hidden></label>');
 await wait(); check('delayed hidden résumé input filled',late.doc.getElementById('late').files.length===1);
 check('cover letter remains empty',late.doc.querySelector('input[type=file]').files.length===0); late.frame.remove();
 const imported=setup('missing');
 imported.menus['Save résumé for automatic uploads']();
 const picker=imported.doc.querySelector('section input');
 const transfer=new imported.w.DataTransfer();
 transfer.items.add(new imported.w.File([Uint8Array.from(atob(savedPDF.base64),c=>c.charCodeAt(0))],savedPDF.name,{type:'application/pdf'}));
 picker.files=transfer.files;picker.dispatchEvent(new imported.w.Event('change'));await wait();
 check('import persists exact PDF',imported.record()?.base64===savedPDF.base64);
 check('import attaches immediately',imported.doc.getElementById('resume').files.length===1);
 imported.doc.getElementById('resume').value='';
 imported.menus['Forget saved résumé']();await wait();
 imported.doc.body.insertAdjacentHTML('beforeend','<label>Resume<input type=file id=after-forget></label>');await wait();
 check('forget clears saved PDF',imported.record()===null);
 check('forget stops further uploads',imported.doc.getElementById('after-forget').files.length===0);
 imported.frame.remove();
 document.body.innerHTML='<pre>'+results.map(([name,ok])=>name+': '+(ok?'PASS':'FAIL')).join('\\n')+'</pre>';
 await fetch('/results',{method:'POST',body:JSON.stringify(results)});
})().catch(error=>fetch('/results',{method:'POST',body:JSON.stringify([['harness '+error.message,false]])}));
</script>'''.replace('SOURCE', json.dumps(script)).replace('PAYLOAD', json.dumps(payload))

verdict = []
ready = threading.Event()

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.end_headers()
        self.wfile.write(fixture.encode())

    def do_POST(self):
        verdict.extend(json.loads(self.rfile.read(int(self.headers['Content-Length']))))
        self.send_response(200)
        self.end_headers()
        ready.set()

    def log_message(self, *args):
        pass

with tempfile.TemporaryDirectory() as folder:
    server = HTTPServer(('127.0.0.1', 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    process = subprocess.Popen(['firefox', '--headless', '--no-remote', '--profile', folder,
        f'http://127.0.0.1:{server.server_port}/'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        assert ready.wait(30), 'Firefox did not return résumé results'
        for name, ok in verdict:
            print(f'{name}: {"PASS" if ok else "FAIL"}')
        assert verdict and all(ok for _, ok in verdict), 'Résumé check failure'
    finally:
        process.terminate()
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()
        server.shutdown()
