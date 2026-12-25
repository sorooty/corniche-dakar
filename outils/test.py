"""Capture le jeu. python3 test.py <préfixe> '<json plans>' ['<json réglages>'] ['<js à évaluer avant chaque plan>']
plan : {"s":5000,"dir":1,"state":"drive"} ou avec caméra libre {"s":..,"cam":[s,d,haut],"look":[s,d,haut]} ; "ui":true garde le menu ; "js":"code" exécuté avant la photo.
Installation : pip install playwright, puis playwright install chromium. Grouper les plans dans un seul appel."""
import sys,json,threading,http.server,functools
from playwright.sync_api import sync_playwright
import os,tempfile
try:import fcntl          # absent sous Windows : là, pas de verrou
except ImportError:fcntl=None
G=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','public');pre=sys.argv[1];shots=json.loads(sys.argv[2]);opts={'quality':'fast',**(json.loads(sys.argv[3]) if len(sys.argv)>3 and sys.argv[3] else {})};q0=sys.argv[4] if len(sys.argv)>4 else ''
if fcntl:lock=open(os.path.join(tempfile.gettempdir(),'dakar.lock'),'w');fcntl.flock(lock,fcntl.LOCK_EX)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
    def end_headers(s):s.send_header('Cache-Control','no-store');super().end_headers()
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=G));threading.Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist'] if os.name=='nt' else ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])      # vraie carte graphique sous Windows
    g=b.new_page(viewport={'width':opts.pop('w',960),'height':opts.pop('h',540)});log=[]
    g.on('pageerror',lambda e:log.append(str(e)[:400]));g.on('response',lambda r:log.append(f'{r.status} {r.url}') if r.status>399 else None);g.on('console',lambda m:log.append('console: '+m.text[:300]) if m.type=='error' else None)
    g.add_init_script("localStorage.setItem('corniche-dakar:settings',JSON.stringify(%s))"%json.dumps(opts))
    g.goto(f'http://localhost:{srv.server_port}/{q0}')
    try:
        g.wait_for_function("window.__game",timeout=200000);g.evaluate("__game.freeze()");g.wait_for_function("document.body.classList.contains('ready')",timeout=200000);g.evaluate("__game.freeze()")
        for i,q in enumerate(shots):
            g.evaluate("""q=>{const G=__game;if(q.s!==undefined){G.goto(q.s,q.dir||1,q.state||'drive')}if(q.js)(0,eval)(q.js);G.step(q.steps||3);if(q.cam){const c=G.ctx,r=c.route,v={},w={};r.groundPos(q.cam[0],q.cam[1],0,v);r.groundPos(q.look[0],q.look[1],0,w);c.camera.position.set(v.x,v.y+q.cam[2],v.z);c.camera.lookAt(w.x,w.y+q.look[2],w.z);c.camera.updateMatrixWorld();c.post?.render?c.post.render():c.renderer.render(c.scene,c.camera)}}""",q)
            if not q.get('ui'):g.add_style_tag(content='.toasts{display:none!important}')
            g.wait_for_timeout(400);g.screenshot(path=f'{pre}{i}.jpg',type='jpeg',quality=85,timeout=60000)
        print(json.dumps(g.evaluate("({erreurs:__game.errors.map(e=>e.slice(0,500)),appels:__game.perf.calls,triangles:__game.perf.tris,morts:__game.modules().filter(m=>m.dead).map(m=>m.name)})"),ensure_ascii=False))
    except Exception as e:print('ERREUR',str(e)[:500])
    print('journal',log[:10]);b.close()
