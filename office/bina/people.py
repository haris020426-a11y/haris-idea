# Builds the office staff from the CC0 human data: shape, fit clothes and hair, rig, write one GLB.
import json,gzip,struct,io,numpy as np
from PIL import Image
A='/home/claude/src/hfg/assets/human/'
M=json.load(open(A+'manifest.json'));N=M['vertexCount'];sh=M['shapes'];B=np.frombuffer(gzip.open(A+sh['file']).read(),np.uint8)
def up16(at,n,s):
    d=B[at:at+n].astype(np.uint32)|(B[at+n:at+2*n].astype(np.uint32)<<8);v=(np.cumsum(d,dtype=np.uint32)&0xffff).astype(np.uint16);return v.astype(np.int16) if s else v
def up8(at,n): return (np.cumsum(B[at:at+n],dtype=np.uint32)&0xff).astype(np.uint8).astype(np.int8).astype(np.int16)
base=np.stack([sh['baseMin'][k]+up16(sh['baseOffset']+k*N*2,N,0)*sh['baseScale'][k] for k in range(3)],1)
morph={}
for m in sh['morphs']:
    idx=up16(m['offset'],m['count'],0).astype(int);at=m['offset']+m['count']*2;d=[]
    for k in range(3):
        d.append(up8(at,m['count']) if m['bits']==8 else up16(at,m['count'],1));at+=m['count']*(1 if m['bits']==8 else 2)
    morph[m['name']]=(idx,np.stack(d,1)*m['scale'])
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32};NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def glb(f):
    b=gzip.open(A+f).read();n=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+n]);bn=b[28+n:]
    def acc(i):
        a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];t=np.dtype(CT[a['componentType']]);c=NC[a['type']];st=v.get('byteStride') or t.itemsize*c;o=v.get('byteOffset',0)+a.get('byteOffset',0)
        r=np.lib.stride_tricks.as_strided(np.frombuffer(bn,t,offset=o,count=(st*(a['count']-1))//t.itemsize+c),(a['count'],c),(st,t.itemsize)).copy()
        if a.get('normalized'): r=r.astype(np.float32)/{np.uint8:255,np.uint16:65535,np.int16:32767,np.int8:127}[CT[a['componentType']]]
        return r
    p=j['meshes'][0]['primitives'][0];o={k:acc(v) for k,v in p['attributes'].items()};o['idx']=acc(p['indices']).reshape(-1,3).astype(int);return o
body=glb(M['body']['file']);mh=body['_MH'][:,0].astype(int);PX={p['kind']+'-'+p['id']:p for p in M['proxies']}
def shape(c):
    P=base.copy();w={};g=c['g'];S='M' if g>.5 else 'F';w['macro/sex'+S]=1
    def sp(v,u,d): 
        k=u if v>=.5 else d;w[f'macro/{k}{S}']=abs(2*v-1)
    sp(c.get('muscle',.5),'muscleUp','muscleDown');sp(c.get('weight',.5),'weightUp','weightDown');sp(.5+(c.get('height',.5)-.5)*.36,'heightUp','heightDown');sp(c.get('prop',.75),'proportionsUp','proportionsDown');sp(.45,'cupUp','cupDown')
    y=c.get('age',27);w[('macro/ageYoung' if y<25 else 'macro/ageOld')+S]=(25-y)/7 if y<25 else (y-25)/65
    a=c.get('asian',.7);w['macro/asian'+S]=a;w['macro/caucasian'+S]=.9-a;w['macro/african'+S]=.1
    for k,v in {**w,**c.get('detail',{})}.items():
        if k in morph: i,d=morph[k];np.add.at(P,i,d*v)
    P[:,1]-=P[M['groundVerts'],1].mean();return P
def normals(p,f,key):
    n=np.zeros((key.max()+1,3));fn=np.cross(p[f[:,1]]-p[f[:,0]],p[f[:,2]]-p[f[:,0]])
    for k in range(3): np.add.at(n,key[f[:,k]],fn)
    n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-12;return n[key]
# --- writer
J=dict(asset=dict(version='2.0'),scene=0,scenes=[dict(nodes=[])],nodes=[],meshes=[],skins=[],materials=[],textures=[],images=[],samplers=[dict(wrapS=10497,wrapT=10497)],accessors=[],bufferViews=[]);BIN=bytearray();IM={}
def view(b,t=None):
    while len(BIN)%4: BIN.append(0)
    v=dict(buffer=0,byteOffset=len(BIN),byteLength=len(b));t and v.update(target=t);BIN.extend(b);J['bufferViews'].append(v);return len(J['bufferViews'])-1
def acc(a,ct,ty,t=None,mm=0,nrm=0):
    a=np.ascontiguousarray(a,CT[ct]);d=dict(bufferView=view(a.tobytes(),t),componentType=ct,count=len(a),type=ty)
    if mm: d.update(min=a.min(0).tolist(),max=a.max(0).tolist())
    J['accessors'].append(d);return len(J['accessors'])-1
def tex(f,sz,fx=None):
    k=(f,fx)
    if k not in IM:
        im=Image.open(A+f);im=im.convert('RGBA' if im.mode in('RGBA','LA','P') else 'RGB')
        if im.size[0]>sz: im=im.resize((sz,sz),Image.LANCZOS)
        if fx=='grey':
            l=np.asarray(im.convert('RGB')).astype(float).mean(2);l=np.clip(l/np.percentile(l,90)*215,0,255);im=Image.fromarray(np.repeat(l[...,None],3,2).astype(np.uint8))
        if fx=='clean':
            import cv2
            a=np.asarray(im.convert('RGB')).astype(np.uint8);sat=a.max(2).astype(int)-a.min(2);w=((a.mean(2)>120)&(sat<34)).astype(np.uint8);c=cv2.morphologyEx(w,cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(91,91)));blue=cv2.dilate(cv2.morphologyEx(((a[...,2].astype(int)-a[...,0])>14).astype(np.uint8),cv2.MORPH_OPEN,np.ones((9,9))),np.ones((15,15)));h=((c==1)&(w==0)&(blue==0)).astype(np.uint8);h=cv2.dilate(h,np.ones((15,15)))&(blue==0);a=cv2.inpaint(a,h.astype(np.uint8),9,cv2.INPAINT_TELEA);im=Image.fromarray(a);im.save('clean.png')
        o=io.BytesIO();im.save(o,'PNG');J['images'].append(dict(bufferView=view(o.getvalue()),mimeType='image/png'));J['textures'].append(dict(source=len(J['images'])-1,sampler=0));IM[k]=len(J['textures'])-1
    return dict(index=IM[k])
lin=lambda h:[(int(h[i:i+2],16)/255)**2.2 for i in(1,3,5)]+[1]
def mat(name,t=None,n=None,col='#ffffff',r=.8,alpha=None,ds=False):
    m=dict(name=name,pbrMetallicRoughness=dict(baseColorFactor=lin(col),metallicFactor=0,roughnessFactor=r),doubleSided=ds)
    if t: m['pbrMetallicRoughness']['baseColorTexture']=t
    if n: m['normalTexture']=n
    if alpha=='MASK': m.update(alphaMode='MASK',alphaCutoff=.4)
    elif alpha: m['alphaMode']='BLEND'
    J['materials'].append(m);return len(J['materials'])-1
def quat(d):
    d=d/np.linalg.norm(d);q=np.array([d[2],0,-d[0],1+d[1]]);return np.array([0,0,1,0.]) if 1+d[1]<1e-6 else q/np.linalg.norm(q)
def qm(q):
    x,y,z,w=q;return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
def mq(m):
    w=np.sqrt(max(0,1+m[0,0]+m[1,1]+m[2,2]))/2
    if w>1e-3: q=np.array([(m[2,1]-m[1,2])/(4*w),(m[0,2]-m[2,0])/(4*w),(m[1,0]-m[0,1])/(4*w),w])
    else:
        i=int(np.argmax(np.diag(m)));j,k=(i+1)%3,(i+2)%3;s=np.sqrt(1+m[i,i]-m[j,j]-m[k,k])*2;q=np.zeros(4);q[i]=s/4;q[j]=(m[j,i]+m[i,j])/s;q[k]=(m[k,i]+m[i,k])/s;q[3]=(m[k,j]-m[j,k])/s
    return q/np.linalg.norm(q)
def person(c):
    P=shape(c);W=[]
    for b in M['bones']:
        h=P[b['head']].mean(0);t=P[b['tail']].mean(0);m=np.eye(4);m[:3,:3]=qm(quat(t-h));m[:3,3]=h;W.append(m)
    b0=len(J['nodes']);kids={i:[] for i in range(len(W))};root=None
    for i,b in enumerate(M['bones']):
        l=W[i] if b['parent']<0 else np.linalg.inv(W[b['parent']])@W[i]
        J['nodes'].append(dict(name=b['name'][10:],translation=l[:3,3].tolist(),rotation=mq(l[:3,:3]).tolist()))
        if b['parent']<0: root=b0+i
        else: kids[b['parent']].append(b0+i)
    for i,k in kids.items():
        if k: J['nodes'][b0+i]['children']=k
    ibm=np.stack([np.linalg.inv(m).T.reshape(16) for m in W]);J['skins'].append(dict(inverseBindMatrices=acc(ibm,5126,'MAT4'),joints=[b0+i for i in range(len(W))],skeleton=root));sk=len(J['skins'])-1
    ch=[root];hidden=np.zeros(N,bool);parts=[]
    hides=any(PX['clothes-'+x[0]].get('hidesHair') for x in c['wear'])
    lst=[('eyes-high-poly','eyes',None),('eyebrows-'+c.get('brow','eyebrow00'+str(1+hash(c['id'])%1)),'brow',None),('eyelashes-eyelashes01','lash',None)]
    if c.get('hair') and not hides: lst.append(('hair-'+c['hair'],'hair',None))
    lst+=[('clothes-'+x[0],x[1],x[2] if len(x)>2 else None) for x in c['wear']]
    for pid,name,fx in lst:
        m=PX[pid];g=glb(m['file'])
        for a,b in m.get('deleteVerts') or []: hidden[a:b+1]=1
        r=g['_REFS'].astype(int);w=g['_REFW'];o=g['_OFFS'];s=np.array([abs(P[a,k]-P[b,k])/d for k,(a,b,d) in enumerate(m['scale'])])
        p=(P[r]*w[...,None]).sum(1)+o*s;_,key=np.unique(np.round(p,5),axis=0,return_inverse=True)
        if 'hijab' in pid: p=p+normals(p,g['idx'],key.reshape(-1))*.006
        sz=512;t=tex('eyes/%s.webp'%c.get('eyes','brown'),256) if name=='eyes' else tex(m['texture'],sz,fx) if m.get('texture') else None
        nt=tex(m['normalTexture'],512) if m.get('normalTexture') else None
        col=c.get('haircol','#4a3a34') if name in('hair','brow') else '#ffffff'
        al={'eyes':'BLEND','brow':'BLEND','lash':'BLEND','hair':'MASK'}.get(name)
        parts.append((name,p,normals(p,g['idx'],key.reshape(-1)),g['TEXCOORD_0'],g['_JOINTS'],g['_WEIGHTS'],g['idx'],mat(name,t,nt,col,m.get('roughness') or {'eyes':.12,'hair':.5,'shoes':.45}.get(name,.8),al,name=='hair' or m['doubleSided'])))
    f=body['idx'];keep=~hidden[mh[f]].any(1);p=P[mh]
    parts.append(('skin',p,normals(p,f,mh),body['TEXCOORD_0'],body['JOINTS_0'],body['WEIGHTS_0'],f[keep],mat('skin',tex('skins/%s_1k.webp'%c['skin'],1024),None,c.get('tint','#ffffff'),.52)))
    for name,p,n,uv,j,w,f,mt in parts:
        w=w/w.sum(1,keepdims=True)
        J['meshes'].append(dict(name=c['id']+'_'+name,primitives=[dict(attributes=dict(POSITION=acc(p,5126,'VEC3',34962,1),NORMAL=acc(n,5126,'VEC3',34962),TEXCOORD_0=acc(uv,5126,'VEC2',34962),JOINTS_0=acc(j,5123,'VEC4',34962),WEIGHTS_0=acc(w,5126,'VEC4',34962)),indices=acc(f.reshape(-1),5125,'SCALAR',34963),material=mt)]))
        J['nodes'].append(dict(name=c['id']+'_'+name,mesh=len(J['meshes'])-1,skin=sk));ch.append(len(J['nodes'])-1)
    J['nodes'].append(dict(name=c['id'],children=ch,extras=dict(eye=P[13380:13381].mean(0).tolist())));J['scenes'][0]['nodes'].append(len(J['nodes'])-1)
    print(c['id'],'%.2fm'%P[mh,1].max(),sum(len(x[6]) for x in parts))
ym,yf='young_asian_male','young_asian_female'
D=lambda **k:{a.replace('_','/',1).replace('_','-'):v for a,v in k.items()}
for c in [
 dict(id='biasa1',g=1,skin=ym,hair='short02',wear=[('male_casualsuit06','top','clean'),('shoes05','shoes')],height=.55,muscle=.6,tint='#f3dccb'),
 dict(id='biasa2',g=1,skin='middleage_asian_male',age=31,asian=.5,hair='culturalibre_hair_02',wear=[('male_casualsuit03','plain'),('shoes01','shoes')],height=.5,tint='#e2c3ad'),
 dict(id='biasa3',g=1,skin=ym,hair='short01',asian=.6,wear=[('male_casualsuit05','plain'),('shoes04','shoes')],height=.62,weight=.6,tint='#d3ae94'),
 dict(id='panjang1',g=0,skin=yf,hair='long01',wear=[('toigo_female_double-breasted_suit','tint','grey'),('shoes04','shoes')],height=.5,weight=.4),
 dict(id='panjang2',g=0,skin='middleage_asian_female',asian=.5,hair='ponytail01',wear=[('toigo_female_suit_2','tint','grey'),('shoes04','shoes')],height=.55,weight=.45,tint='#f0d8c8'),
 dict(id='tudung1',g=0,skin=yf,wear=[('toigo_female_suit_2','dark','grey'),('hijab01','tint'),('shoes04','shoes')],height=.5,weight=.5),
 dict(id='tudung2',g=0,skin='middleage_asian_female',asian=.55,age=30,wear=[('jalabiya01','tint'),('hijab01','light'),('shoes04','shoes')],height=.45,weight=.55,tint='#ecd2c0'),
 dict(id='topi1',g=1,skin='middleage_asian_male',age=35,hair='short04',wear=[('male_worksuit01','plain'),('shoes01','shoes')],height=.5,muscle=.7,weight=.6,tint='#cfa88c'),
 dict(id='topi2',g=1,skin=ym,asian=.6,hair='short04',wear=[('male_casualsuit06','top','clean'),('shoes06','shoes')],height=.58,muscle=.65,tint='#dcb79e'),
 dict(id='cermin1',g=1,skin=ym,hair='short02',wear=[('male_casualsuit01','plain'),('shoes03','shoes')],height=.48,muscle=.4,tint='#eed3c0'),
 dict(id='cermin2',g=0,skin=yf,hair='toigo_blunt_bob',wear=[('toigo_female_suit_2','tint','grey'),('shoes04','shoes')],height=.5,weight=.45),
 dict(id='kemas1',g=1,skin='middleage_asian_male',age=32,asian=.5,hair='culturalibre_hair_02',wear=[('toigo_male_suit_3','plain'),('shoes03','shoes')],height=.6,muscle=.6,tint='#e6c9b4'),
 dict(id='kemas2',g=1,skin=ym,hair='short04',wear=[('male_elegantsuit01','plain'),('shoes03','shoes')],height=.55,tint='#f0d6c4'),
 dict(id='bos',g=1,skin='middleage_asian_male',age=33,asian=.45,hair='short01',wear=[('toigo_suit_with_dinner_jacket','plain'),('shoes03','shoes')],height=.66,muscle=.7,tint='#dfbea6'),
]: person(c)
J['buffers']=[dict(byteLength=len(BIN))]
while len(BIN)%4: BIN.append(0)
j=json.dumps(J).encode();j+=b' '*(-len(j)%4)
open('people_raw.glb','wb').write(struct.pack('<III',0x46546C67,2,28+len(j)+len(BIN))+struct.pack('<II',len(j),0x4E4F534A)+j+struct.pack('<II',len(BIN),0x004E4942)+bytes(BIN))
