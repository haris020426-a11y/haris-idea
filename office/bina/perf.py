import t3,sys,time,functools
if sys.argv[1]=='old': t3.H.keywords['directory']='/tmp/old'
def g(p):
    p.evaluate('__step(30,40)');m=p.evaluate('''()=>{const o=__office,c=document.createElement('canvas').getContext('2d');const f=n=>{const t=performance.now();for(let i=0;i<n;i++){__step(1,40);if(o.stage.flat){const v=document.querySelector("canvas:not(#view):not(#tags)")||document.getElementById("view");c.drawImage(v,0,0,1,1);c.getImageData(0,0,1,1)}if(!o.stage.flat){const G=o.stage.renderer.getContext(),b=new Uint8Array(4);G.readPixels(0,0,1,1,G.RGBA,G.UNSIGNED_BYTE,b)}}return((performance.now()-t)/n).toFixed(1)};const N=o.stage.flat?120:12;const a=f(N);document.getElementById('zin').click();return [a,f(o.stage.flat?25:8),JSON.stringify(o.stage.info())]}''');print(sys.argv[1:],'ms still/moving',m)
if sys.argv[2]=='flat': t3.ARGS=['--disable-gpu','--disable-3d-apis']
t3.run(g,1280,720)
