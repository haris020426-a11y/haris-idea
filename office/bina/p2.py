import t3,sys,subprocess,time
exec(open('s12.py').read().split("def f(t,st)")[0]) if 0 else None
which,gpu=sys.argv[1],sys.argv[2];t3.H.keywords['directory']='/home/claude/'+which
src=open('s12.py').read().split("import sys\ndef f")[0];exec(src)
a=t3.mock.index('let q=[]');t3.mock=t3.mock[:a]+'}'   # real frames
from playwright.sync_api import sync_playwright
ARGS=['--disable-gpu','--disable-3d-apis'] if gpu=='off' else t3.ARGS
def rss():
    out=subprocess.run(['ps','-eo','rss,args'],capture_output=True,text=True).stdout;return round(sum(int(l.split()[0]) for l in out.splitlines() if 'chrome' in l and ('--type=renderer' in l or '--type=gpu' in l))/1024)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS);g=b.new_context(viewport={'width':1366,'height':768}).new_page();g.on('pageerror',lambda e:print('ERR',e));g.route('**/fonts.g*/**',lambda r:r.abort());g.add_init_script(t3.mock);base=rss();t=time.time();g.goto(t3.U);g.wait_for_function("window.__office&&!document.getElementById('load')",timeout=120000);print(which,gpu,'open',round(time.time()-t,1),'s');g.wait_for_timeout(4000)
    F='''ms=>new Promise(ok=>{let n=0,w=0,l=performance.now(),s=l;const f=t=>{const d=performance.now()-l;l+=d;n++;w=Math.max(w,d);l-s<ms?requestAnimationFrame(f):ok([Math.round(n*1000/(l-s)),Math.round(w)])};requestAnimationFrame(f)})'''
    print(' idle fps/worst ms',g.evaluate(F,3000));g.mouse.move(700,400);g.mouse.down()
    g.evaluate("()=>{window.__r=null}");
    h=g.evaluate_handle("()=>{const o={};let n=0,w=0,l=performance.now();o.s=l;const f=()=>{const t=performance.now();w=Math.max(w,t-l);l=t;n++;if(!o.stop)requestAnimationFrame(f)};requestAnimationFrame(f);o.end=()=>{o.stop=1;return[Math.round(n*1000/(l-o.s)),Math.round(w)]};return o}")
    for i in range(60): g.mouse.move(700-i*6,400+(i%20)*3)
    g.mouse.up();g.click('#zin');g.click('#zin');g.wait_for_timeout(700);print(' drag+zoom fps/worst ms',h.evaluate('o=>o.end()'));print(' extra RAM MB',rss()-base);g.screenshot(path='r.png');b.close()
