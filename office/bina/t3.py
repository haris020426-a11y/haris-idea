import json,http.server,threading,functools,sys,os,time
from playwright.sync_api import sync_playwright
H=functools.partial(http.server.SimpleHTTPRequestHandler,directory='/home/claude/office3d');H.func.log_message=lambda *a:None
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=s.serve_forever,daemon=True).start();U='http://127.0.0.1:%d/index.html#ujian'%s.server_port
ops=json.load(open('/home/claude/t/ops.json'));seed={o['path']:dict(o['data']) for o in ops}
for k,t in(('quotation','Siapkan quotation rumah Klang'),('price','Semak harga eBay'),('layout','Layout bilik tidur'),('jarvis','Kemas kini lirik')): seed['staff/'+k].update(status='kerja',task=t)
seed['staff/senja'].update(status='mesyuarat',task='Rancang versi iOS');seed['staff/texture'].update(status='mesyuarat',task='');seed['staff/whatsapp'].update(status='tunggu',task='Perlu nombor API')
mock='''{const D=%s,L=[];const fire=()=>L.forEach(f=>f());
const col=(c)=>({orderBy(){return this},limit(){return this},onSnapshot(cb){const f=()=>cb({docs:Object.keys(D).filter(k=>k.startsWith(c+'/')).map(k=>({id:k.split('/')[1],data:()=>D[k]})).reverse()});L.push(f);f()}});
const doc=p=>({onSnapshot(cb){const f=()=>cb({exists:!!D[p],data:()=>D[p]});L.push(f);f()},async set(d){D[p]=d;fire()},async update(d){D[p]={...D[p],...d};fire()},async delete(){delete D[p];fire()}});
window.claude={use:async()=>({doc,collection:col})};
// draw only when the test asks
let q=[];window.requestAnimationFrame=f=>{q.push(f);return q.length};let T=1000;window.__step=(n,ms)=>{for(let i=0;i<n;i++){T+=ms;const p=q;q=[];p.forEach(f=>f(T))}};window.__q=()=>q.length}'''%json.dumps(seed)
TJ='/home/claude/src/tj/package/'
def route(r):
    p=r.request.url.split('three@0.180.0/')[1];r.fulfill(path=TJ+p,content_type='text/javascript')
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']
def run(shots,w=1280,h=760,dpr=1,mobile=False):
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
        c=b.new_context(viewport={'width':w,'height':h},device_scale_factor=dpr,has_touch=mobile,is_mobile=mobile);g=c.new_page()
        g.on('pageerror',lambda e:print('ERR',str(e.stack)[:500]));g.on('console',lambda m:m.type in('error','warning') and 'ERR_' not in m.text and 'GPU stall' not in m.text and print('C',m.text[:900]))
        g.route('**/cdn.jsdelivr.net/**',route);g.route('**/fonts.g*/**',lambda r:r.abort());g.add_init_script(mock);t=time.time();g.goto(U,wait_until='commit')
        g.wait_for_function('window.__q&&window.__q()>0',polling=300,timeout=150000);print('loaded',round(time.time()-t,1));pass
        g.evaluate('__step(1,16)');g.add_style_tag(content='#load{display:none}');shots(g);b.close()
