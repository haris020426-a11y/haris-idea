# Pre-renders the office picture, its depth and every staff pose, for computers without WebGL.
import base64,json
from t3 import run
W,H=3840,2160
def save(u,p): open(p,'wb').write(base64.b64decode(u.split(',')[1]))
def f(g):
    g.set_default_timeout(280000)
    r=g.evaluate('''async()=>{const o=__office,st=o.stage,T=st.THREE,R=st.renderer,S=st.scene,C=st.camera,cv=R.domElement;
    window.devicePixelRatio=1;Object.defineProperty(window,'devicePixelRatio',{value:1,configurable:true});
    for(const m of o.men.values())m.P.o.visible=false;o.boss.P.o.visible=false;for(let k=0;k<26;k++)st.setDesk(k,true);st.setBoard([],'THREESIXTYS HQ');st.setRooms([]);st.setResearch('RESEARCH',[['Barang terjual','eBay'],['Penjual','Malaysia'],['Petunjuk web','TikTok Shop']]);st.setTier(3);
    const yaw=.66,p=.54,D=66,t=[31,0,12.5],up=.012;const cam=()=>{C.clearViewOffset();C.fov=46;C.aspect=%d/%d;C.position.set(t[0]+Math.sin(yaw)*Math.cos(p)*D,Math.sin(p)*D,t[2]+Math.cos(yaw)*Math.cos(p)*D);C.lookAt(t[0],D*up,t[2]);C.updateProjectionMatrix();C.updateMatrixWorld(true);C.matrixWorldInverse.copy(C.matrixWorld).invert()};
    st.size(%d,%d);cam();st.render(.016);st.render(.016);const bg=cv.toDataURL('image/png');
    const vp=new T.Matrix4().multiplyMatrices(C.projectionMatrix,C.matrixWorldInverse).toArray(),pos=C.position.toArray();
    const hid=[];S.traverse(m=>{if((m.isInstancedMesh||m.isMesh&&m.material.transparent||m.isSkinnedMesh)&&m.visible){hid.push(m);m.visible=false}});const b=S.background;S.background=new T.Color(1,1,1);
    S.overrideMaterial=new T.ShaderMaterial({side:2,vertexShader:'varying vec3 v;void main(){vec4 w=modelMatrix*vec4(position,1.);v=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',fragmentShader:'varying vec3 v;void main(){float d=clamp((distance(v,cameraPosition)-28.)/84.,0.,1.);gl_FragColor=vec4(vec3(d),1.);}'});
    R.setPixelRatio(1);R.setSize(%d,%d,false);R.setRenderTarget(null);R.render(S,C);const depth=cv.toDataURL('image/png');S.overrideMaterial=null;hid.forEach(m=>m.visible=true);
    // people
    const all=[];S.traverse(m=>{if((m.isMesh)&&m.visible)all.push(m)});all.forEach(m=>m.visible=false);S.background=null;S.fog=null;
    const cw=72,ch=104,Q=2,list=[];const add=(k,pose,y,seat,tm)=>list.push([k,pose,y,seat,tm]);
    for(let y=0;y<8;y++)for(let f=0;f<4;f++)add('w'+y+f,'walk',y,0,f);for(const y of[0,2,4,6])for(const q of['stand','fold'])add(q+y,q,y,0,0);for(const y of[0,2,4,6])add('sit'+y,'sit',y,.49,0);
    add('type4_0','type',4,.49,0);add('type4_1','type',4,.49,1);add('play4','play',4,0,0);add('floor6','floor',6,0,0);add('swim0','swim',0,0,0);add('swim6','swim',6,0,0);
    const names=st.models,cols=list.length,A=document.createElement('canvas');A.width=cw*30;const per=Math.ceil(cols/30);A.height=ch*per*names.length;const g=A.getContext('2d');
    const colr={};for(const m of o.men.values())colr[m.model]=m.color;
    st.size(cw*Q,ch*Q);R.setPixelRatio(1);R.setSize(cw*Q,ch*Q,false);R.setClearColor(0,0);
    const tone=c=>{};const grade=(im)=>{const d=im.data;for(let i=0;i<d.length;i+=4){const a=d[i+3]/255;if(!a)continue;let c=[d[i],d[i+1],d[i+2]].map(v=>{v/=255;return v<.04045?v/12.92:Math.pow((v+.055)/1.055,2.4)});const m=[[.59719,.35458,.04823],[.076,.90834,.01566],[.0284,.13383,.83777]],n=[[1.60475,-.53108,-.07367],[-.10208,1.10813,-.00605],[-.00327,-.07276,1.07602]];c=c.map(v=>v*3*1.75);let e=m.map(r=>r[0]*c[0]+r[1]*c[1]+r[2]*c[2]).map(v=>(v*(v+.0245786)-.000090537)/(v*(.983729*v+.432951)+.238081));e=n.map(r=>Math.min(1,Math.max(0,r[0]*e[0]+r[1]*e[1]+r[2]*e[2])));const l=e[0]*.25+e[1]*.6+e[2]*.15;e=e.map(v=>l+(v-l)*1.14).map(v=>v+(v*v*(3-2*v)-v)*.22).map((v,j)=>Math.max(0,v)+[.012,.002,.018][j]*(1-l)*(1-l)).map(v=>v<.0031308?v*12.92:1.055*Math.pow(v,1/2.4)-.055);for(let j=0;j<3;j++)d[i+j]=Math.min(255,e[j]*255)}return im};
    const dir=S.children.filter(l=>l.isDirectionalLight)[0],L0=dir.intensity;dir.intensity=L0/3;S.environmentIntensity=.62;R.outputColorSpace=T.SRGBColorSpace;dir.castShadow=false;
    for(let n=0;n<names.length;n++){const P=st.makePerson(names[n],colr[names[n]]||'#3a6fc4');P.free=true;
      for(let j=0;j<cols;j++){const [k,pose,y,seat,tm]=list[j];P.t=2;P.phase=pose==='walk'?tm*Math.PI/2:0;P.yaw=y*Math.PI/4;P.o.position.set(t[0],0,t[2]);P.o.rotation.y=P.yaw;if(pose==='type')P.t=tm?.25:.1;
        for(let r=0;r<3;r++){const ph=P.phase;st.animate(P,pose,pose==='walk'?1.5:4,pose==='walk'?1e-6:0,seat);P.phase=ph}
        cam();const v=new T.Vector3(t[0],0,t[2]).project(C),px=(v.x+1)/2*%d,py=(1-v.y)/2*%d;C.setViewOffset(%d,%d,px-cw/2,py-ch+30,cw,ch);C.updateProjectionMatrix();R.setRenderTarget(null);R.clear();R.render(S,C);
        const tc=document.createElement('canvas');tc.width=cw*Q;tc.height=ch*Q;const h=tc.getContext('2d');h.drawImage(cv,0,0);const im=h.getImageData(0,0,cw*Q,ch*Q);for(let i=0;i<im.data.length;i+=4){}
        // getImageData is already un-premultiplied: undo the division inside grade
        const d=im.data;h.putImageData(grade(im),0,0);
        g.imageSmoothingQuality='high';g.drawImage(tc,(j%%30)*cw,(n*per+Math.floor(j/30))*ch,cw,ch)}
      st.removePerson(P)}
    return{bg,depth,sheet:A.toDataURL('image/png'),meta:{W:%d,H:%d,vp,pos,center:[t[0],D*up,t[2]],dist:D,fov:46,d0:28,dr:84,cw,ch,foot:30,per,names,keys:list.map(l=>l[0])}}}'''%(W,H,W,H,W//2,H//2,W,H,W,H,W,H))
    for k in('bg','depth','sheet'): save(r[k],f'f_{k}.png')
    json.dump(r['meta'],open('f_meta.json','w'))
run(f,800,500)
