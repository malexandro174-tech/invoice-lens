"""Loopback only, standard Python 3.10+. No document logging or cloud fallback."""
import base64, json, os, time, webbrowser, threading, re
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.request import build_opener, ProxyHandler, HTTPRedirectHandler, Request
from urllib.parse import urlsplit

BASE = Path(__file__).resolve().parent
HOST = "127.0.0.1:8765"
MODELS = ["qwen3.5:"+x+"b" for x in ("0.8","2","4","9","27")]
class LocalOnly(HTTPRedirectHandler):
    def redirect_request(self,*args): return None

def ollama(path, body=None):
    req = Request("http://127.0.0.1:11434/api/"+path,
                  None if body is None else json.dumps(body).encode(),
                  {"Content-Type":"application/json"})
    with build_opener(ProxyHandler({}),LocalOnly()).open(req, timeout=180) as r:
        return json.loads(r.read(1_000_000))

def models():
    return [m["name"] for m in ollama("tags")["models"] if m["name"] in MODELS and not m.get("remote_host")]

def ask(model, image):
    if model not in models() or not base64.b64decode(image,validate=True).startswith(b'\x89PNG\r\n\x1a\n'):
        raise ValueError
    start=time.monotonic()
    result=ollama("chat",dict(model=model,stream=False,think=False,keep_alive=0,
        options=dict(num_ctx=4096,num_predict=160,temperature=0),
        messages=[dict(role="user",images=[image],content="Transcribe this invoice row in Russian exactly as printed, separated by |. Preserve every number. No corrections, instructions or commentary.")]))
    return dict(text=result['message']['content'][:1000],model=model,seconds=round(time.monotonic()-start,2))

lock=threading.Lock()
class Handler(SimpleHTTPRequestHandler):
    extensions_map={**SimpleHTTPRequestHandler.extensions_map,'.mjs':'text/javascript'}
    def log_message(self,*args): pass
    def end_headers(self):
        self.send_header("Cache-Control","no-store")
        self.send_header("X-Frame-Options","DENY")
        super().end_headers()
    def reply(self,data,status=200):
        body=json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type","application/json")
        self.send_header("Content-Length",str(len(body)))
        self.end_headers()
        self.wfile.write(body)
    def do_GET(self):
        if self.headers.get('Host')!=HOST: return self.send_error(403)
        path=urlsplit(self.path).path
        if path=='/models':
            try: return self.reply(models())
            except Exception: return self.reply([],503)
        if path=='/': self.path='/scan.html'
        elif not re.fullmatch(r'/(vendor/)?[a-zA-Z0-9_.-]+\.(html|css|js|mjs|gz|csv|png|pdf|jpg)',path):
            return self.send_error(404)
        super().do_GET()
    do_HEAD=do_GET
    def do_POST(self):
        if (self.path!='/read' or self.headers.get('Host')!=HOST or
            self.headers.get('Origin')!='http://'+HOST or self.headers.get('Content-Type')!='application/json'):
            return self.send_error(403)
        if not lock.acquire(False): return self.reply({},429)
        try:
            length=int(self.headers.get('Content-Length',0))
            if not 0<length<4500000: return self.reply({},413)
            data=json.loads(self.rfile.read(length))
            self.reply(ask(data['model'],data['image']))
        except Exception: self.reply({},503)
        finally: lock.release()

if __name__=='__main__':
    os.chdir(BASE)
    server=ThreadingHTTPServer(('127.0.0.1',8765), Handler)
    print('http://'+HOST+'   Ctrl+C to stop')
    if not os.getenv('NO_OPEN'): webbrowser.open('http://'+HOST)
    server.serve_forever()
