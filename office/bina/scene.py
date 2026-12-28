# Models the office in Blender. Map: x right, y toward the viewer (stored as -y), z up, metres.
import bpy,bmesh,math,random,sys,numpy as np
from mathutils import Matrix,Vector,Euler
random.seed(4);bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene;pi=math.pi
MATS={}
def mat(n,col=(1,1,1),r=.6,m=0,tex=None,nrm=None,scale=1,em=None,es=1,alpha=1):
    k=bpy.data.materials.new(n);k.use_nodes=True;t=k.node_tree;b=t.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*[c**2.2 for c in col],1);b.inputs['Roughness'].default_value=r;b.inputs['Metallic'].default_value=m
    if tex:
        i=t.nodes.new('ShaderNodeTexImage');i.image=bpy.data.images.load(f'/home/claude/build/tex/{tex}.png',check_existing=True)
        x=t.nodes.new('ShaderNodeMix');x.data_type='RGBA';x.blend_type='MULTIPLY';x.inputs[0].default_value=1;x.inputs[7].default_value=(*[c**2.2 for c in col],1);t.links.new(i.outputs[0],x.inputs[6]);t.links.new(x.outputs[2],b.inputs['Base Color'])
    if nrm:
        i=t.nodes.new('ShaderNodeTexImage');i.image=bpy.data.images.load(f'/home/claude/build/tex/{nrm}_n.png',check_existing=True);i.image.colorspace_settings.name='Non-Color';q=t.nodes.new('ShaderNodeNormalMap');t.links.new(i.outputs[0],q.inputs[1]);t.links.new(q.outputs[0],b.inputs['Normal'])
    if em: b.inputs['Emission Color'].default_value=(*[c**2.2 for c in em],1);b.inputs['Emission Strength'].default_value=es
    if alpha<1: b.inputs['Alpha'].default_value=alpha
    k['uv']=scale;MATS[n]=k
mat('marble',(1,.97,.93),.13,tex='marble',scale=3);mat('oak',(.93,.95,.93),.36,tex='oak',nrm='oak',scale=2);mat('walnut',(.95,.98,1),.33,tex='walnut',nrm='walnut',scale=2);mat('deck',(1,.95,.9),.55,tex='deck',nrm='deck',scale=1.6)
mat('carpet',(.16,.36,.42),.95,tex='carpet',nrm='carpet',scale=1);mat('rugred',(.62,.2,.17),.95,tex='carpet',nrm='carpet',scale=1);mat('rugnavy',(.14,.16,.32),.95,tex='carpet',nrm='carpet',scale=1);mat('sejadah',(1,1,1),.95,tex='sejadah',nrm='sejadah',scale=1)
mat('stucco',(1,.93,.84),.85,tex='stucco',nrm='stucco',scale=2);mat('coral',(.97,.55,.42),.85,tex='stucco',nrm='stucco',scale=2);mat('plum',(.36,.2,.42),.85,tex='stucco',nrm='stucco',scale=2);mat('concrete',(.95,.92,.9),.8,tex='concrete',nrm='concrete',scale=3)
mat('sofa',(.93,.85,.74),.9,tex='fabric',nrm='fabric',scale=.5);mat('teal',(.12,.5,.5),.9,tex='fabric',nrm='fabric',scale=.5);mat('orange',(.93,.42,.22),.9,tex='fabric',nrm='fabric',scale=.5);mat('mustard',(.88,.63,.2),.9,tex='fabric',nrm='fabric',scale=.5)
mat('leather',(.4,.22,.13),.42,tex='leather',nrm='leather',scale=.4);mat('blackleather',(.12,.12,.13),.42,tex='leather',nrm='leather',scale=.4)
mat('black',(.07,.07,.08),.38);mat('white',(.93,.93,.92),.4);mat('chrome',(.8,.8,.82),.18,1);mat('brass',(.86,.64,.34),.25,1);mat('steel',(.35,.36,.39),.35,.9)
mat('paper',(.95,.94,.9),.8);mat('red',(.7,.12,.1),.35);mat('green',(.1,.42,.3),.95,tex='carpet',nrm='carpet',scale=1);mat('books1',(.6,.2,.16),.7);mat('books2',(.16,.35,.4),.7);mat('books3',(.86,.74,.52),.7);mat('books4',(.25,.28,.2),.7)
mat('pot',(.2,.2,.21),.5,tex='concrete',scale=1);mat('terra',(.66,.33,.2),.8,tex='concrete',scale=1);mat('soil',(.12,.08,.06),1);mat('leaf',(.17,.38,.15),.5);mat('leaf2',(.32,.5,.2),.5);mat('trunk',(.45,.34,.24),.95,tex='concrete',scale=.5)
mat('pooltile',(1,1,1),.25,tex='pooltile',scale=1.2);mat('grass',(1,1,1),.95,tex='grass',nrm='grass',scale=2);mat('solar',(.05,.1,.28),.12,.3);mat('skin1',(1,1,1),.5)
mat('glass',(.75,.92,.95),.04,0,alpha=.16);mat('screenoff',(.03,.03,.04),.15)
mat('lampglow',(1,.8,.5),.5,em=(1,.72,.4),es=16);mat('neonpink',(1,.2,.6),.5,em=(1,.12,.5),es=20);mat('neoncyan',(.2,.9,1),.5,em=(.08,.8,1),es=16);mat('poollight',(.7,1,1),.5,em=(.35,.95,1),es=22);mat('tvglow',(.3,.6,.9),.4,em=(.25,.5,.85),es=3.5);mat('fridgeglow',(.9,.95,1),.5,em=(.85,.95,1),es=6)
B={}
def add(m,bm,M=None):
    if M is not None: bm.transform(M)
    b=B.setdefault(m,bmesh.new());me=bpy.data.meshes.new('t');bm.to_mesh(me);bm.free();b.from_mesh(me);bpy.data.meshes.remove(me)
def T(x,y,z,rz=0,rx=0,ry=0): return Matrix.Translation((x,-y,z))@Euler((rx,ry,-rz)).to_matrix().to_4x4()
G=[Matrix()]   # local frame for furniture
def box(m,x,y,z,w,d,h,bev=.008,seg=1,rz=0,rx=0,ry=0):
    bm=bmesh.new();bmesh.ops.create_cube(bm,size=1,matrix=Matrix.Diagonal((w,d,h,1)));bev=min(bev,w*.49,d*.49,h*.49)
    if bev>0: bmesh.ops.bevel(bm,geom=bm.edges[:],offset=bev,segments=seg,affect='EDGES',profile=.5)
    add(m,bm,G[-1]@T(x+w/2,y+d/2,z+h/2,rz,rx,ry))
def cyl(m,x,y,z,r,h,r2=None,seg=20,rx=0,ry=0,cap=True):
    bm=bmesh.new();bmesh.ops.create_cone(bm,cap_ends=cap,segments=seg,radius1=r,radius2=r if r2 is None else r2,depth=h);add(m,bm,G[-1]@T(x,y,z+h/2,0,rx,ry))
def ball(m,x,y,z,r,sx=1,sy=1,sz=1,u=20,v=12):
    bm=bmesh.new();bmesh.ops.create_uvsphere(bm,u_segments=u,v_segments=v,radius=r);bm.transform(Matrix.Diagonal((sx,sy,sz,1)));add(m,bm,G[-1]@T(x,y,z))
def quad(m,pts):
    bm=bmesh.new();vs=[bm.verts.new((a,-b,c)) for a,b,c in pts];bm.faces.new(vs);add(m,bm,G[-1])
def tube(m,pts,r,seg=8):
    for a,b in zip(pts,pts[1:]):
        a=Vector((a[0],-a[1],a[2]));b=Vector((b[0],-b[1],b[2]));d=b-a;bm=bmesh.new();bmesh.ops.create_cone(bm,cap_ends=True,segments=seg,radius1=r,radius2=r,depth=d.length);add(m,bm,G[-1]@(Matrix.Translation((a+b)/2)@d.to_track_quat('Z','Y').to_matrix().to_4x4()))
class at:
    def __init__(s,x,y,rz=0,z=0): s.m=T(x,y,z,rz)
    def __enter__(s): G.append(G[-1]@s.m)
    def __exit__(s,*a): G.pop()
def pad(m,x,y,z,w,d,h,r=.06): box(m,x,y,z,w,d,h,r,4)
# ---------- furniture
def leafblade(m,o,az,el,L,W,droop,n=6,fold=.25):
    bm=bmesh.new();prev=None;p=Vector(o);p.y*=-1;d0=Vector((math.cos(az)*math.cos(el),math.sin(az)*math.cos(el),math.sin(el)));side=Vector((-math.sin(az),math.cos(az),0))
    for i in range(n+1):
        t=i/n;w=W*math.sin(pi*min(1,t*.93+.07))**.8;d=(d0+Vector((0,0,-droop*t))).normalized();up=side.cross(d)*-1
        v=[bm.verts.new(p+side*w+up*w*fold),bm.verts.new(p),bm.verts.new(p-side*w+up*w*fold)]
        if prev:
            for a in(0,1): bm.faces.new((prev[a],prev[a+1],v[a+1],v[a]))
        prev=v;p=p+d*L/n
    add(m,bm,G[-1])
def plant(x,y,s=1,pot='pot'):
    with at(x,y):
        cyl(pot,0,0,0,.15*s,.32*s,.2*s,24);cyl('soil',0,0,.3*s,.18*s,.015,None,20)
        for i in range(22):
            a=i*2.399;h=.35+random.random()*.55;leafblade(random.choice(['leaf','leaf','leaf2']),(0,0,.3*s),a,1.25-.75*random.random(),(.55+h*.6)*s,.055*s+.03*s*random.random(),1.2+random.random(),6)
def frond(o,az,el,L,m):
    p=Vector((o[0],-o[1],o[2]));n=11;bm=bmesh.new();side=Vector((-math.sin(az),math.cos(az),0));pts=[]
    for i in range(n+1):
        t=i/n;e=el-t*1.75;d=Vector((math.cos(az)*math.cos(e),math.sin(az)*math.cos(e),math.sin(e)));pts.append((p.copy(),d));p=p+d*L/n
    for i in range(1,n+1):
        for h in(0,.5):
            q,d=pts[i];q=q+d*h*L/n;t=(i+h)/(n+1);l=L*.34*math.sin(pi*(t*.86+.1))**.7
            for s in(1,-1):
                e=(side*s*.85+d*.55+Vector((0,0,-.38))).normalized()*l;w=d*.028*L/2
                bm.faces.new([bm.verts.new(v) for v in(q-w,q+w,q+e*.6+w*.7-Vector((0,0,.02)),q+e)])
    add(m,bm,G[-1]);tube('leaf2',[(a.x,-a.y,a.z) for a,_ in pts[::3]],.012*L/2,5)
def palm(x,y,h=2.3,pot=True,L=1.35):
    with at(x,y):
        z=.0
        if pot: cyl('terra',0,0,0,.24,.42,.32,28);cyl('soil',0,0,.4,.29,.015,None,20);z=.35
        b=random.random()*.25;pts=[(b*(t/8)**2*h*.5,0,z+t/8*(h-z)) for t in range(9)];r=.075 if pot else .16
        for i,(p,q) in enumerate(zip(pts,pts[1:])): tube('trunk',[p,q],r*(1.15-.05*i),10);
        o=pts[-1]
        for i in range(17): frond(o,i*2.399,1.15-.085*i,L*(.9+random.random()*.25),'leaf' if i%3 else 'leaf2')
def floorlamp(x,y,h=1.5):
    with at(x,y): cyl('black',0,0,0,.14,.02);cyl('black',0,0,0,.012,h);cyl('lampglow',0,0,h-.02,.13,.24,.1,24)
def chair(x,y,rz=0,m='black'):
    with at(x,y,rz):
        for i in range(5):
            a=i*2*pi/5;tube('chrome',[(0,0,.09),(math.cos(a)*.29,math.sin(a)*.29,.055)],.016,6);ball('black',math.cos(a)*.29,math.sin(a)*.29,.03,.03,u=8,v=6)
        cyl('chrome',0,0,.08,.024,.34,None,12);pad('blackleather',-.24,-.24,.4,.48,.47,.07,.03);pad(m,-.22,.2,.5,.44,.05,.5,.024);box('black',-.03,.24,.34,.06,.03,.3,.01)
        for s in(-.27,.24): box('black',s,-.12,.64,.03,.24,.025,.01,2);box('black',s,.02,.43,.03,.03,.22,.006)
SCREENS=[]
def screen(x,y,z,w,h,tag):  # faces +y; kept as its own object so the page can light it
    M=G[-1]@Matrix.Translation((x,-y,z));SCREENS.append((tag,[M@Vector(v) for v in((0,0,0),(w,0,0),(w,0,h),(0,0,h))]))
def monitor(x,y,z,w,h,tag):
    box('black',x,y,z,w,.025,h,.006,2);screen(x+.012,y+.027,z+.02,w-.024,h-.034,tag);box('steel',x+w/2-.02,y-.03,z-.14,.04,.03,.3,.004);box('steel',x+w/2-.12,y-.06,z-.155,.24,.17,.012,.004)
def desk(x,y,k):
    with at(x,y):
        box('oak',0,0,.72,1.7,.8,.035,.008,2);
        for s in(.06,1.6): box('black',s,.06,0,.04,.04,.72,.004);box('black',s,.7,0,.04,.04,.72,.004);box('black',s,.06,.02,.04,.68,.03,.004)
        box('black',.1,.06,.66,1.5,.03,.05,.004)
        monitor(.2,.2,.91,.62,.36,f'scr{k}');monitor(.86,.2,.91,.62,.36,f'scr{k}')
        box('white',.55,.5,.756,.44,.14,.012,.005,2);box('white',1.08,.53,.756,.06,.1,.022,.01,3);cyl(random.choice(['white','orange','teal']),1.42,.55,.755,.036,.09,.04,16)
        if k%3==0: plantlet(.1,.3,.755)
        if k%3==1: box('books1',.06,.3,.755,.17,.24,.03,.003);box('books2',.07,.31,.785,.16,.22,.025,.003)
        box('paper',1.2,.36,.756,.15,.21,.004,0)
def plantlet(x,y,z):
    with at(x,y,0,z):
        cyl('white',0,0,0,.04,.08,.05,16)
        for i in range(9): leafblade('leaf',(0,0,.07),i*2.4,1.1-.06*i,.16,.02,1.4,4)
def sofa(L,m='sofa'):   # back at y=0, faces +y
    box('black',.08,.1,.0,.05,.05,.1,.004);box('black',L-.13,.1,.0,.05,.05,.1,.004);box('black',.08,.8,.0,.05,.05,.1,.004);box('black',L-.13,.8,.0,.05,.05,.1,.004)
    pad(m,0,0,.1,L,.92,.17,.04);pad(m,0,0,.12,L,.24,.62,.09);n=round((L-.4)/.85);w=(L-.42)/n
    for s in(0,L-.2): pad(m,s,0,.12,.2,.92,.44,.07)
    for i in range(n): pad(m,.21+i*w,.24,.27,w-.012,.68,.17,.06);pad(m,.22+i*w,.17,.42,w-.03,.2,.38,.08)
def cushion(m,x,y,z,rz=0): box(m,x-.2,y-.06,z,.4,.13,.38,.062,4,rz=rz,rx=-.25)
def coffee(x,y,w=1.6,d=.9):
    with at(x,y):
        box('walnut',0,0,.34,w,d,.05,.02,3)
        for a in(.1,w-.15):
            for b in(.1,d-.15): box('brass',a,b,0,.035,.035,.34,.004)
        box('books3',.25,.25,.39,.3,.22,.03,.003);box('books2',.27,.26,.42,.26,.2,.025,.003);cyl('white',w-.4,d/2,.39,.09,.06,.13,24);cyl('orange',w-.75,d-.25,.39,.035,.08,None,14)
def roundtable(x,y):
    with at(x,y): cyl('black',0,0,0,.24,.02,None,28);cyl('black',0,0,0,.03,.72,None,12);cyl('marble',0,0,.72,.42,.035,None,40);cyl('white',.12,.1,.755,.035,.08,.042,14);cyl('orange',-.14,-.08,.755,.035,.08,.042,14)
def stool(x,y,h=.68,m='mustard'):
    with at(x,y):
        cyl(m,0,0,h-.06,.18,.07,None,28);cyl('brass',0,0,.02,.02,h-.08,None,12);cyl('brass',0,0,0,.19,.02,None,28)
# ---------- shell
def floor(m,x0,y0,x1,y1,z=0): quad(m,[(x0,y0,z),(x0,y1,z),(x1,y1,z),(x1,y0,z)])
rects=[('carpet',0,0,7,6),('walnut',7,0,15,6),('game',0,17,7,28),('cafe',23,7,30,14)]
floor('marble',7,6,30,7);floor('marble',0,6,7,8);floor('marble',15,0,30,6);floor('marble',7,7,23,19.0);floor('marble',7,19,23,20);floor('marble',23,14,30,15);floor('marble',6,8,7,17);floor('marble',0,15,6,17);floor('marble',7,20,16,21);floor('marble',7,21,8,26);floor('marble',15,21,16,26);floor('walnut',8,21,15,26);floor('marble',23,19,30,20)
floor('carpet',0,0,7,6);floor('walnut',7,0,15,6);floor('walnut',0,17,7,28);floor('oak',23,7,30,14);floor('sejadah',0,8,6,15);floor('grass',23,15,30,19,.012)
floor('deck',16,20,30,20.7);floor('deck',16,20.7,17.7,28);floor('deck',28.3,20.7,30,28);floor('deck',17.7,26.3,28.3,28)
box('rugred',8.7,21.7,0,5.6,4.0,.014,.006);box('rugred',8.7,1,0,5.2,3.7,.014,.006);box('rugnavy',1.6,20.9,0,3.8,3.5,.014,.006);box('black',17.5,.35,0,2.1,1,.012,.004)
# pool
px0,py0,px1,py1=18,21,28,26
for m,a in(('stucco',None),):
    box('stucco',17.7,20.7,-.1,10.6,.3,.16,.02,3);box('stucco',17.7,26,-.1,10.6,.3,.16,.02,3);box('stucco',17.7,21,-.1,.3,5,.16,.02,3);box('stucco',28,21,-.1,.3,5,.16,.02,3)
D=-1.3;quad('pooltile',[(px0,py0,D),(px0,py1,D),(px1,py1,D),(px1,py0,D)]);quad('pooltile',[(px0,py0,0),(px0,py0,D),(px1,py0,D),(px1,py0,0)]);quad('pooltile',[(px0,py1,0),(px0,py1,D),(px0,py0,D),(px0,py0,0)]);quad('pooltile',[(px1,py0,0),(px1,py0,D),(px1,py1,D),(px1,py1,0)]);quad('pooltile',[(px1,py1,0),(px1,py1,D),(px0,py1,D),(px0,py1,0)])
for i in range(5): box('poollight',19+i*2,21.0,-.75,.35,.03,.2,.01);box('poollight',19+i*2,25.97,-.75,.35,.03,.2,.01)
# building edge
def edge(x0,y0,x1,y1): box('concrete',min(x0,x1)-(.12 if x0==x1 else 0),min(y0,y1)-(.12 if y0==y1 else 0),-.62,abs(x1-x0)+(.24 if x0==x1 else 0),abs(y1-y0)+(.24 if y0==y1 else 0),.62,.03,2)
edge(0,28.1,7,28.1);edge(7.1,26,7.1,28.2);edge(7,26.1,16,26.1);edge(15.9,26,15.9,28.2);edge(15.8,28.1,30.2,28.1);edge(30.1,20.2,30.1,28);edge(30.2,20.1,58.2,20.1);edge(58.1,0,58.1,20)
for a,b,c,d in((0,28.24,7.2,28.24),(7.2,26.24,15.8,26.24),(15.8,28.24,30.24,28.24),(30.24,20.24,58.24,20.24)): box('neonpink',a,b,-.34,c-a,.025,.03,0)
box('neonpink',30.24,20.24,-.34,.025,8,.03,0);box('neonpink',58.24,0,-.34,.025,20.24,.03,0)
# walls: y=0 (along x) and x=0 (along y)
H=3.3
def wallseg(ax,a,b,m,z0=0,z1=H,t=.22):
    if ax=='x': box(m,a,-t,z0,b-a,t,z1-z0,.004)
    else: box(m,-t,a,z0,t,b-a,z1-z0,.004)
def window(ax,a,b,m,z0=.35,z1=2.95):
    wallseg(ax,a,b,m,0,z0);wallseg(ax,a,b,m,z1,H);n=max(1,round((b-a)/1.35));w=(b-a)/n
    for i in range(n+1):
        c=a+i*w-(0 if i==0 else .05 if i==n else .025);
        if ax=='x': box('black',c,-.14,z0,.05,.08,z1-z0,.004)
        else: box('black',-.14,c,z0,.08,.05,z1-z0,.004)
    for z in(z0,z1-.05):
        if ax=='x': box('black',a,-.14,z,b-a,.08,.05,.004)
        else: box('black',-.14,a,z,.08,b-a,.05,.004)
    if ax=='x': quad('glass',[(a,-.1,z0),(b,-.1,z0),(b,-.1,z1),(a,-.1,z1)])
    else: quad('glass',[(-.1,b,z0),(-.1,a,z0),(-.1,a,z1),(-.1,b,z1)])
wallseg('x',-.22,.6,'stucco');window('x',.6,6.4,'stucco');wallseg('x',6.4,7,'stucco');wallseg('x',7,12.6,'walnut');window('x',12.6,14.6,'walnut');wallseg('x',14.6,15,'walnut');wallseg('x',15,17,'stucco')
wallseg('x',17,20,'stucco',2.7,H);
for c in(17,18.47,19.95): box('black',c,-.14,0,.06,.09,2.7,.004)
box('black',17,-.14,2.64,3,.09,.06,.004);quad('glass',[(17,-.1,0),(20,-.1,0),(20,-.1,2.7),(17,-.1,2.7)]);box('brass',18.36,-.03,.9,.03,.04,.7,.012,3);box('brass',18.62,-.03,.9,.03,.04,.7,.012,3)
wallseg('x',20,23.4,'stucco');wallseg('x',23.4,30.2,'coral');wallseg('x',30.2,36.3,'plum');window('x',36.3,42.2,'plum');wallseg('x',42.2,43,'coral');window('x',43,57.6,'coral');wallseg('x',57.6,58.2,'coral')
wallseg('y',0,.6,'stucco');window('y',.6,5.5,'stucco');wallseg('y',5.5,8,'stucco');wallseg('y',8,15,'stucco');wallseg('y',15,17.6,'stucco');window('y',17.6,27.4,'plum');wallseg('y',27.4,28.2,'plum')
box('concrete',-.3,-.3,H,58.6,.36,.1,.02,2);box('concrete',-.3,-.3,H,.36,28.6,.1,.02,2)
box('brass',0,.0,0,58,.02,.09,.003);box('brass',0,0,0,.02,28,.09,.003)
box('neoncyan',.02,17,3.12,.02,11,.03,0);box('neonpink',7.1,.02,3.14,7.8,.02,.03,0);box('lampglow',23.6,.02,3.14,6.3,.02,.025,0)
# glass partitions
def glassx(y,a,b,h=2.5):
    quad('glass',[(a,y,.05),(b,y,.05),(b,y,h),(a,y,h)]);box('black',a,y-.025,h,b-a,.05,.045,.004);box('black',a,y-.025,0,b-a,.05,.05,.004)
    n=max(1,round((b-a)/1.2))
    for i in range(n+1): box('black',a+(b-a)*i/n-.018,y-.02,0,.036,.04,h,.004)
def glassy(x,a,b,h=2.5):
    quad('glass',[(x,b,.05),(x,a,.05),(x,a,h),(x,b,h)]);box('black',x-.025,a,h,.05,b-a,.045,.004);box('black',x-.025,a,0,.05,b-a,.05,.004)
    n=max(1,round((b-a)/1.2))
    for i in range(n+1): box('black',x-.02,a+(b-a)*i/n-.018,0,.04,.036,h,.004)
glassy(7,0,6);glassx(6,0,4);glassx(6,5,7);glassx(6,7,11);glassx(6,12,15);glassy(15,0,6)
def rail(ax,k,a,b):
    if ax=='x': quad('glass',[(a,k,.05),(b,k,.05),(b,k,.98),(a,k,.98)]);box('brass',a,k-.025,.98,b-a,.05,.03,.01,2)
    else: quad('glass',[(k,b,.05),(k,a,.05),(k,a,.98),(k,b,.98)]);box('brass',k-.025,a,.98,.05,b-a,.03,.01,2)
rail('x',27.95,0,7);rail('y',7,17,20);rail('y',7,23,28);rail('x',25.95,7,16);rail('x',27.95,16,30);rail('y',29.95,20,28);rail('x',19.95,30,58);rail('y',57.95,0,20);rail('y',16,26,28)
# surau: timber lattice and arches on the wall
def lattice(ax,k,a,b,h=1.5):
    n=round((b-a)/.12)
    f=(lambda m,p,z,w,hh:box(m,p,k-.03,z,w,.06,hh,.004)) if ax=='x' else (lambda m,p,z,w,hh:box(m,k-.03,p,z,.06,w,hh,.004))
    f('walnut',a,h,b-a,.07);f('walnut',a,0,b-a,.08);f('walnut',a,.78,b-a,.04)
    for i in range(n+1): f('oak',a+(b-a)*i/n-.018,.05,.036,h-.05)
lattice('x',8,0,6);lattice('y',6,8,11);lattice('y',6,12,15);lattice('x',15,0,6)
for c in(9.2,11.5,13.8):
    pts=[(.03,c-.72,.1)]+[(.03,c-.72*math.cos(t),1.45+1.0*math.sin(t)**1.15) for t in np.linspace(0,pi,22)]+[(.03,c+.72,.1)]
    tube('brass',pts,.028,8);bm=bmesh.new();vs=[bm.verts.new((.012,-p[1],p[2])) for p in pts];f=bm.faces.new(vs);bm.normal_update();
    if f.normal.x<0: f.normal_flip()
    add('teal',bm);
    for k in range(5): pass
    with at(.06,c,0,1.75): ball('lampglow',.05,0,0,.07,u=14,v=10);cyl('brass',.05,0,.06,.012,.4,None,8)
# ---------- place everything (same plan the page uses for walking)
box('walnut',1.7,2.1,.7,3.2,1.5,.06,.05,4);box('black',2.3,2.55,0,.5,.6,.7,.01);box('black',3.8,2.55,0,.5,.6,.7,.01);
for x in(2.25,3.3,4.35):
    chair(x,1.5,pi);chair(x,4.15);box('black',x-.16,2.25,.76,.32,.22,.012,.004);box('paper',x-.1,3.2,.76,.21,.29,.004,0)
cyl('white',3.3,2.85,.76,.05,.2,.03,16)
plant(.45,.45,1.2);plant(6.5,.45,1.1);plant(.45,5.5,1.0)
with at(9.7,2):  # boss desk, he faces +y
    box('walnut',0,0,.72,2.6,1.05,.06,.02,3);box('walnut',.05,.08,0,.55,.85,.72,.01);box('walnut',2,.08,0,.55,.85,.72,.01);box('walnut',.6,.86,.12,1.4,.04,.6,.006);box('brass',0,1.03,.735,2.6,.028,.03,.004)
    box('black',.25,.35,.78,.42,.3,.015,.005);box('leather',.95,.35,.78,.7,.45,.006,.003);box('paper',1.05,.4,.787,.21,.3,.004,0);cyl('brass',2.25,.35,.78,.08,.02,None,24);cyl('brass',2.25,.35,.78,.012,.35,None,8);cyl('lampglow',2.25,.35,1.1,.13,.13,.08,24)
chair(11,1.55,pi,'blackleather')
def bookcase(x,y,w,h=2.3):
    with at(x,y):
        box('walnut',0,0,0,.04,.36,h,.004);box('walnut',w-.04,0,0,.04,.36,h,.004);box('walnut',0,0,0,w,.02,h,.002);n=5
        for i in range(n+1): box('walnut',0,0,.06+i*(h-.1)/n,w,.36,.03,.003)
        for i in range(n):
            p=.07;z=.09+i*(h-.1)/n
            while p<w-.12:
                t=.022+random.random()*.03;hh=.2+random.random()*.12
                if random.random()>.13: box('books%d'%random.randint(1,4),p,.1,z,t,.2,hh,.002)
                p+=t+.003
bookcase(10.1,.02,2.3);box('black',7.8,.0,1.35,1.9,.04,1.05,.01);screen(7.85,.045,1.4,1.8,.95,'board')
plant(7.5,.5,1.3);plant(14.4,.5,1.2);floorlamp(7.5,5.4);floorlamp(14.5,5.4)
with at(21.2,1.7):
    box('walnut',0,0,0,2.8,.75,1.02,.02,2);box('marble',-.06,-.05,1.02,2.92,.88,.05,.015,3);box('lampglow',.05,.77,.1,2.7,.012,.03,0);monitor(.5,.2,1.24,.5,.32,'scrR');cyl('white',2.35,.4,1.07,.07,.2,.1,20)
    for i in range(8): leafblade('leaf2',(2.35,.4,1.25),i*2.4,1.2-.07*i,.4,.03,1.5,5)
    for i in range(13): box('brass',.1+i*.215,.75,.16,.012,.012,.84,.002)
plant(15.7,.5,1.3);plant(20.6,.45,1.2);palm(29.1,.8,2.5);plant(15.6,5.4,1.1)
with at(25,.3): sofa(3)
cushion('teal',25.5,.72,.46,.3);cushion('orange',27.5,.72,.46,-.3);coffee(25.7,2.0)
with at(.25,11.2): box('walnut',0,0,0,.5,.4,.32,.01);box('paper',.03,.03,.33,.44,.34,.02,.004)
floorlamp(.4,8.5,1.4);floorlamp(.4,14.5,1.4)
with at(.15,21.2): box('walnut',0,0,0,.42,2.7,.45,.015,2)
with at(.12,21.3,-pi/2,.95): box('black',-2.5,0,0,2.5,.05,1.42,.01);screen(-2.47,.055,.03,2.44,1.36,'tv')
for i in range(3):
    with at(.4+i*1.1,17.3):
        c=['neonpink','neoncyan','neonpink'][i];box('black',0,0,0,.85,.75,.9,.01);box('black',0,0,.9,.85,.3,1.05,.01);box('black',0,0,1.72,.85,.5,.25,.02);box(c,.04,.5,1.76,.77,.012,.17,.003);box(c,-.004,.02,.1,.012,.012,1.8,0);box(c,.842,.02,.1,.012,.012,1.8,0);box('steel',.05,.35,.9,.75,.38,.05,.01);ball('red',.25,.55,1.05,.035,u=10,v=8);cyl('chrome',.25,.55,.95,.01,.1,None,6);screen(.09,.305,1.05,.67,.58,'arc')
        for q in(.45,.55,.65): cyl('orange',q,.55,.95,.022,.015,None,10)
with at(2.6,25):
    for a in(.15,2.45):
        for b in(.15,1.15): box('walnut',a,b,0,.18,.18,.6,.01)
    box('walnut',0,0,.58,2.8,1.5,.2,.03,3);box('green',.14,.14,.785,2.52,1.22,.01,0)
    for a in(.14,1.4,2.66):
        for b in(.14,1.36): cyl('black',a,b,.782,.06,.018,None,16)
    for i,(a,b) in enumerate([(.6,.75),(1.8,.7),(1.9,.76),(1.9,.63),(2.0,.7),(2.0,.82),(2.0,.57),(1.3,1.0)]): ball(['white','red','mustard','teal','orange','black','books2','books1'][i],a,b,.825,.029,u=12,v=8)
    tube('oak',[(.3,1.15,.83),(1.25,.85,.83)],.01,6)
for x,y,m in((4.2,21.9,'orange'),(4.5,23,'teal'),(3.9,24.0,'mustard')): ball(m,x,y,.2,.46,1,1,.62,28,16);ball(m,x+.24,y,.44,.28,.8,1,1,20,12)
plant(6.4,17.5,1.2);floorlamp(.4,27.5);plant(6.5,24.4,1)
# cafe
bookcase(23.6,7.1,1.6,2.1);bookcase(26.6,7.1,1.7,2.1)
with at(25.4,7.1):
    box('steel',0,0,0,.95,.65,2.05,.02,2);box('fridgeglow',.08,.1,.12,.79,.02,1.8,0);
    for z in range(5):
        box('chrome',.08,.12,.14+z*.36,.79,.5,.012,0)
        for i in range(7): cyl(['teal','orange','mustard','red','books2'][(i+z)%5],.14+i*.112,.5,.155+z*.36,.034,.22,None,12)
    quad('glass',[(.07,.655,.1),(.88,.655,.1),(.88,.655,1.95),(.07,.655,1.95)])
with at(24,9):
    box('walnut',0,.08,0,5,.62,1.0,.01);box('marble',-.05,-.02,1.0,5.1,.84,.05,.015,3);box('lampglow',.05,.715,.93,4.9,.012,.03,0)
    for i in range(42): box('oak',.04+i*.118,.7,.05,.06,.02,.86,.004)
    box('chrome',1.15,.12,1.05,.7,.45,.38,.03,3);box('black',1.25,.55,1.12,.5,.04,.14,.01);box('black',1.35,.57,1.27,.06,.1,.04,.01);box('black',1.6,.57,1.27,.06,.1,.04,.01);cyl('white',1.38,.6,1.12,.03,.06,.035,12)
    quad('glass',[(3,.66,1.05),(4.1,.66,1.05),(4.1,.55,1.4),(3,.55,1.4)]);box('brass',3,.1,1.4,1.1,.46,.02,.005);box('white',3.03,.12,1.05,1.04,.5,.03,.005)
    for i in range(6): cyl(['mustard','orange','leather'][i%3],3.15+i*.16,.38,1.08,.055,.05,.045,14)
for i in range(5): stool(24.5+i,10.45)
for i in range(4):
    with at(24.4+i*1.35,9.3,0,2.15): cyl('black',0,0,.2,.006,.9,None,6);ball('brass',0,0,.05,.17,1,1,.7,20,10);ball('lampglow',0,0,.0,.09,u=14,v=8)
tube('black',[(23.9,9.3,3.2),(29.0,9.3,3.2)],.025,8);
for x in(23.95,28.95): tube('black',[(x,9.05,0),(x,9.05,3.2),(x,9.3,3.2)],.025,8)
roundtable(24.7,12.5);roundtable(27.9,12.5)
for x in(23.8,25.7,26.9,28.9): stool(x,12.6,.5,'teal')
plant(29.3,7.6,1.3)
# solar roof
for a in(23.4,25.7):
    for b in(15.35,17.1):
        with at(a,b):
            t=math.atan2(.85,1.3);M=T(1,.68,.62,0,t);G.append(G[-1]@M);box('chrome',-1,-.75,-.02,2,1.5,.035,.004)
            for i in range(6):
                for j in range(4): box('solar',-.965+i*.323,-.72+j*.362,.012,.31,.35,.008,0)
            G.pop()
            for x in(.25,1.7): box('steel',x,.18,0,.05,.05,.9,.004);box('steel',x,1.15,0,.05,.05,.32,.004)
box('white',28.4,15.4,0,.75,.32,1.25,.05,4);box('neoncyan',28.6,15.725,.85,.35,.01,.025,0);palm(29.2,18.2,2.6)
# lounge
with at(9.6,21.6): sofa(3.2)
with at(8.62,25.6,pi/2+pi): sofa(2.6)
cushion('teal',10.2,22.02,.46,.3);cushion('mustard',12.3,22.02,.46,-.3);coffee(10.8,23.5,1.7,.95);floorlamp(13.3,21.6,1.7);plant(14.5,21.6,1.3);plant(8.2,21.5,1.2)
def planter(x,y,n):
    box('pot',x,y,0,n,.42,.42,.02,2);box('soil',x+.03,y+.03,.4,n-.06,.36,.03,0)
    for i in range(int(n*24)): leafblade(random.choice(['leaf','leaf','leaf2']),(x+.1+random.random()*(n-.2),y+.1+random.random()*.22,.42),random.random()*6.28,.5+random.random()*.9,.32+random.random()*.25,.035,1.3,4)
planter(8,19.45,3);planter(16,19.45,3)
def lounger(x,y):
    with at(x,y):
        for a in(.06,.58):
            for b in(.15,1.6): box('walnut',a,b,0,.05,.05,.28,.004)
        box('walnut',.02,.05,.26,.66,1.85,.04,.01,2);pad('white',.03,.55,.3,.64,1.32,.09,.04);box('white',.03,-.02,.42,.64,.66,.09,.04,4,rx=.75)
lounger(19,26.35);lounger(21,26.35)
cyl('steel',20.4,27.3,0,.025,2.5,None,10);cyl('steel',20.4,27.3,0,.25,.05,None,24)
bm=bmesh.new();n=8
for i in range(n):
    a,b=i*2*pi/n,(i+1)*2*pi/n;v=[bm.verts.new(p) for p in((0,0,.42),(1.35*math.cos(a),1.35*math.sin(a),0),(1.35*math.cos(b),1.35*math.sin(b),0))];bm.faces.new(v)
u=bm.copy();bmesh.ops.reverse_faces(u,faces=u.faces);
add('orange',bm,T(20.4,27.3,2.15));add('orange',u,T(20.4,27.3,2.145))
for x,y in((16.6,20.6),(29.3,20.6),(16.7,27.2)): palm(x,y,2.8)
floorlamp(29.4,27.4,1.2);floorlamp(16.4,24,1.2)
# neon sign frames over the four teams
box('black',20.42,.02,1.6,3.06,.03,1.24,.01)
# gold lines set into the marble
GM=[(7,6,30,7),(0,6,7,8),(15,0,30,6),(7,7,23,19),(7,19,23,20),(23,14,30,15),(6,8,7,17),(0,15,6,17),(23,19,30,20),(30,0,58,20)]
for x0,y0,x1,y1 in GM:
    for x in range(0,59,3):
        if x0<x<x1: box('brass',x-.012,y0,.0,.024,y1-y0,.004,0)
    for y in range(0,29,3):
        if y0<y<y1: box('brass',x0,y-.012,.0,x1-x0,.024,.004,0)
# timber wainscot with gold beading on the cream walls
def wains(ax,a,b,h=1.05):
    f=(lambda m,p,z,w,hh,d,o=0:box(m,p,o,z,w,d,hh,.004)) if ax=='x' else (lambda m,p,z,w,hh,d,o=0:box(m,o,p,z,d,w,hh,.004))
    f('walnut',a,.09,b-a,h-.09,.03);f('brass',a,h,b-a,.035,.05);n=max(1,round((b-a)/.75));w=(b-a)/n
    for i in range(n):
        p=a+i*w+.09;q=w-.18
        for z in(.22,h-.16): f('brass',p,z,q,.014,.012,.03)
        for r in(p,p+q-.014): f('brass',r,.22,.014,h-.37,.012,.03)
    m=max(1,round((b-a)/1.0))
    for i in range(1,m): f('brass',a+(b-a)*i/m-.006,h+.03,.012,2.05-(h-1.05),.008)
for a in(('x',.02,.58),('x',6.42,6.98),('x',15.02,16.95),('x',20.05,23.35),('y',.02,.58),('y',5.52,7.9),('y',15.05,17.5)): wains(*a)
# chandeliers
def chand(x,y,posts):
    z=2.2
    for r,h,n in((.42,0,10),(.24,.2,6)):
        cyl('brass',x,y,z+h,r,.03,None,36);cyl('brass',x,y,z+h+.03,r-.05,.012,None,36)
        for i in range(n):
            a=i*2*pi/n;u,v=x+math.cos(a)*r,y+math.sin(a)*r;cyl('white',u,v,z+h+.02,.012,.09,None,8);ball('lampglow',u,v,z+h+.135,.026,1,1,1.5,10,8);tube('chrome',[(u,v,z+h),(u,v,z+h-.12)],.007,5);ball('chrome',u,v,z+h-.13,.014,u=8,v=6)
        for i in range(4):
            a=i*pi/2;tube('brass',[(x+math.cos(a)*r,y+math.sin(a)*r,z+h+.02),(x,y,z+h+.34)],.008,6)
    ball('chrome',x,y,z-.12,.05,u=14,v=10);tube('brass',[(x,y,z-.1),(x,y,3.12)],.012,8)
    for a,b in posts: tube('black',[(a,b,0),(a,b,3.12)],.022,8)
    if len(posts)==2: tube('black',[(posts[0][0],posts[0][1],3.12),(posts[1][0],posts[1][1],3.12)],.022,8)
    else: tube('black',[(x,.0,3.12),(posts[0][0],posts[0][1],3.12)],.022,8)
chand(3.3,2.85,[(3.3,5.95)]);chand(11,2.55,[(11,5.95)]);chand(22.6,3.5,[(22.6,4.6)]);chand(26.3,12.5,[(23.3,12.5),(29.6,12.5)]);chand(11.6,23.7,[(8.3,23.7),(14.8,23.7)])
# buffet on the cafe counter
def tray(x,y,m1,m2):
    box('chrome',x,y,1.05,.42,.46,.06,.012,2);box(m1,x+.03,y+.03,1.1,.36,.4,.022,.006);tube('chrome',[(x,y+.02,1.36),(x+.42,y+.02,1.36)],.008,6)
    for i in range(16): ball(m2 if i%3 else 'green',x+.07+random.random()*.28,y+.07+random.random()*.32,1.13,.026+.014*random.random(),1,1,.7,8,6)
tray(24.08,9.1,'paper','orange');tray(24.56,9.1,'mustard','leather');tray(28.12,9.1,'mustard','red');tray(28.56,9.1,'leather','books3')
cyl('chrome',26.5,9.38,1.05,.05,.12,.03,16);cyl('white',26.5,9.38,1.16,.12,.05,.27,28)
for i in range(22):
    a=i*2.399;r=.055*math.sqrt(i%12);ball(['orange','red','mustard','plum','leaf2'][i%5],26.5+math.cos(a)*r,9.38+math.sin(a)*r,1.23+(.07 if i>11 else 0),.045,u=10,v=8)
for x,y in((24.55,12.35),(27.75,12.35)): cyl('white',x,y,.755,.13,.014,.14,28);cyl('mustard',x,y,.768,.075,.03,.05,16)
# ---------- east wing: research team, sample store, report counter
mat('carton',(.8,.6,.4),.85,tex='concrete',scale=1)
floor('marble',30,0,58,20)
box('rugnavy',30.7,1.2,0,4.6,4.2,.014,.006);box('rugred',34,16.7,0,5.8,2.3,.014,.006);box('rugnavy',47.6,15.1,0,5.3,4.1,.014,.006)
box('neoncyan',30.3,.02,3.14,5.9,.02,.03,0)
# big list of what sells, on the wall
box('black',30.9,0,1.05,4.6,.05,1.75,.01);screen(30.96,.055,1.1,4.48,1.64,'board2')
# report counter
with at(31.6,2.3):
    box('walnut',0,0,0,2.8,.75,1.02,.02,2);box('marble',-.06,-.05,1.02,2.92,.88,.05,.015,3);box('neonpink',.05,.77,.1,2.7,.012,.03,0);monitor(.3,.2,1.24,.5,.32,'scrR')
    for i in range(13): box('brass',.1+i*.215,.75,.16,.012,.012,.84,.002)
    box('paper',1.3,.3,1.07,.21,.3,.05,.002);box('paper',1.6,.32,1.07,.21,.3,.03,.002);box('red',2.1,.3,1.07,.32,.24,.06,.01)
# sample store: racks of boxes
def rack(x,y,rz=0,n=4):
    with at(x,y,rz):
        for a in(0,1.86):
            for b in(0,.52): box('steel',a,b,0,.05,.05,2.15,.004)
        for i in range(n):
            z=.12+i*.52;box('steel',0,0,z,1.91,.57,.035,.004);p=.08
            while p<1.55:
                w=.26+random.random()*.2;h=.18+random.random()*.2;d=.32+random.random()*.12
                if random.random()>.12:
                    box('carton' if random.random()>.2 else random.choice(['teal','orange','white']),p,.08,z+.037,w,d,h,.008);box('books3',p+w/2-.025,.078,z+.037,.05,d+.004,h+.002,0)
                p+=w+.05
rack(37.2,.15);rack(39.5,.15);rack(41.7,1.6,pi/2);rack(41.7,3.8,pi/2)
# packing table with a scale and parcels
with at(37.4,3.4):
    box('oak',0,0,.86,2.4,.95,.05,.01,2)
    for a in(.05,2.29):
        for b in(.05,.84): box('black',a,b,0,.06,.06,.86,.004)
    box('oak',.1,.08,.25,2.2,.8,.03,.006)
    box('steel',.2,.3,.91,.42,.36,.06,.01,2);box('neoncyan',.32,.665,.93,.18,.006,.025,0);box('carton',.27,.34,.97,.28,.26,.2,.01)
    box('carton',.95,.2,.91,.5,.4,.3,.01);box('books3',1.17,.198,.91,.05,.404,.302,0);box('carton',1.6,.25,.91,.34,.3,.24,.01);box('white',1.62,.62,.91,.3,.22,.02,.003);cyl('orange',2.15,.65,.91,.07,.05,None,20)
    box('carton',.2,.15,.29,.6,.5,.35,.01);box('carton',1,.15,.29,.5,.5,.42,.01)
for x,y,z,w in((36.6,5.6,0,.6),(37.25,5.7,0,.5),(36.7,5.7,.45,.42)): box('carton',x,y,z,w,.5,.45,.012);box('books3',x+w/2-.03,y-.002,z,.06,.504,.452,0)
# place to sit and talk about finds
with at(35.2,17.0): sofa(3.2,'teal')
cushion('mustard',35.8,17.42,.46,.3);cushion('orange',37.9,17.42,.46,-.3)
for x,m in((34.5,'orange'),(39.2,'mustard')): ball(m,x,18,.2,.46,1,1,.62,28,16);ball(m,x+(.24 if x>36 else -.24),18,.44,.28,.8,1,1,20,12)
roundtable(31.8,17.5)
for x in(30.9,32.7): stool(x,17.6,.5,'mustard')
plant(30.5,.5,1.2);plant(36.0,.5,1.2);palm(41.2,18.6,2.6);plant(30.6,19.3,1.2)
with at(48.6,15.3): sofa(3.2,'orange')
cushion('teal',49.2,15.72,.46,.3);cushion('mustard',51.3,15.72,.46,-.3);coffee(49.4,17.1,1.7,.95)
for x in(45.4,55.2):
    roundtable(x,16.8);stool(x-.9,16.9,.5,'teal');stool(x+.9,16.9,.5,'teal')
palm(43.4,18.7,2.7);palm(57.2,18.7,2.7);plant(42.6,.6,1.1);plant(57.6,14.6,1.2);floorlamp(47.4,18.9,1.6);floorlamp(53.2,18.9,1.6);planter(45,19.3,3);planter(52,19.3,3)
planter(33,19.3,3);planter(37,19.3,3)
chand(32.9,4.6,[(32.9,5.6)]);chand(50.2,17.4,[(47.2,17.4),(53.2,17.4)])
wains('x',30.25,36.25,.9)

# ---------- one room for each person, fitted out for the work they do. u to the right, v toward the door.
import json
mat('blue',(.13,.32,.72),.4);mat('pink',(.92,.35,.55),.5);mat('purple',(.45,.24,.68),.5);mat('lime',(.45,.78,.25),.5);mat('yellow',(.95,.78,.2),.45);mat('rubber',(.05,.05,.055),.85)
PLAN=json.load(open('/home/claude/build/rooms.json'));RW=3.5
def onwall(m,u,z,w,h,d=.02,v=.07): box(m,u,v,z,w,d,h,.002)
def poster(kind,u=2.25,z=.72,w=1.1,h=.68):
    onwall('black',u-.03,z-.03,w+.06,h+.06,.015);onwall('paper',u,z,w,h,.02)
    if kind=='bars':
        for i,q in enumerate((.3,.45,.38,.6,.75,.9)): onwall(['pink','orange','mustard','lime','teal','blue'][i],u+.08+i*.165,z+.07,.11,(h-.14)*q,.028)
    if kind=='line':
        a=(.2,.35,.28,.5,.45,.7,.88);P=[(u+.08+i*(w-.16)/6,.1,z+.07+(h-.16)*q) for i,q in enumerate(a)];tube('pink',P,.014,6)
        for q in P: ball('blue',*q,.025,u=8,v=6)
        onwall('black',u+.06,z+.05,w-.12,.012,.026)
    if kind=='swatch':
        c=['teal','orange','mustard','pink','blue','purple','lime','coral','plum','sofa','yellow','red']
        for i in range(12): onwall(c[i],u+.05+(i%4)*.257,z+.04+(i//4)*.205,.23,.18,.032)
    if kind=='plan':
        for a,b,c,d in((.1,.1,.9,.02),(.1,.56,.9,.02),(.1,.1,.02,.48),(.98,.1,.02,.48),(.5,.1,.02,.3),(.1,.38,.42,.02),(.7,.38,.3,.02)): onwall('blue',u+a,z+b,c,d,.026)
    if kind=='notes':
        for i in range(10): onwall(['yellow','pink','lime','mustard','orange'][i%5],u+.07+(i%5)*.2,z+.1+(i//5)*.28,.15,.16,.028)
    if kind=='map':
        for a,b,c,d in((.1,.3,.25,.25),(.2,.12,.12,.2),(.45,.34,.2,.22),(.5,.1,.14,.25),(.7,.3,.28,.26),(.85,.12,.14,.1)): onwall('lime',u+a,z+b,c,d,.026)
        for a,b in((.3,.42),(.8,.4),(.9,.3)): ball('red',u+a,.1,z+b,.02,u=8,v=6)
def shelf(u,v,w=1.0,h=1.3,n=3,d=.32,m='walnut'):
    box(m,u,v,0,.03,d,h,.003);box(m,u+w-.03,v,0,.03,d,h,.003);L=[]
    for i in range(n+1): z=.05+i*(h-.08)/n;box(m,u,v,z,w,d,.025,.003);L.append(z+.025)
    return L
def carton(u,v,z,w=.42,d=.34,h=.3): box('carton',u,v,z,w,d,h,.008);box('books3',u+w/2-.025,v-.002,z,.05,d+.004,h+.002,0)
def table(u,v,w,d,h=.72,m='oak'):
    box(m,u,v,h,w,d,.035,.006)
    for a in(.03,w-.07):
        for b in(.03,d-.07): box('black',u+a,v+b,0,.04,.04,h,.003)
def printer(u,v,z): box('white',u,v,z,.46,.36,.22,.02,2);box('black',u+.05,v+.33,z+.08,.36,.04,.05,.004);box('paper',u+.1,v+.3,z+.05,.26,.18,.008,0);box('neoncyan',u+.36,v+.361,z+.17,.05,.004,.02,0)
def calc(u,v,z): box('black',u,v,z,.13,.2,.02,.004);box('lime',u+.015,v+.015,z+.02,.1,.04,.003,0);[box('white',u+.018+i*.034,v+.075+j*.038,z+.02,.024,.026,.005,0) for i in range(3) for j in range(3)]
def books(u,v,z,n=5):
    for i in range(n): box('books%d'%(1+i%4),u+.01*(i%3),v,z+i*.035,.24,.18,.033,.003)
def ring(m,u,v,z,R,r=.02,rx=pi/2,n=24):
    P=[(u+R*math.cos(a),v+(R*math.sin(a) if rx==0 else 0),z+(R*math.sin(a) if rx else 0)) for a in np.linspace(0,2*pi,n+1)];tube(m,P,r,6)
def tripod(u,v,h=1.35):
    for a in(0,2.1,4.2): tube('black',[(u,v,h*.55),(u+.28*math.cos(a),v+.28*math.sin(a),0)],.012,6)
    cyl('black',u,v,h*.5,.014,h*.5,None,8)
def ringlight(u,v,h=1.35): tripod(u,v,h);ring('lampglow',u,v,h+.2,.19,.022);box('black',u-.045,v-.01,h+.1,.09,.015,.19,.006)
def tyre(u,v,z,R=.3,w=.2,stand=False):
    if stand: cyl('rubber',u,v,z+R-w/2,R,w,None,28,rx=pi/2);cyl('chrome',u,v,z+R-w/2-.005,R*.6,w+.01,None,16,rx=pi/2)
    else: cyl('rubber',u,v,z,R,w,None,28);cyl('chrome',u,v,z-.003,R*.58,w+.006,None,16)
def speaker(u,v,h=1.0):
    box('black',u,v,0,.3,.3,h,.015,2)
    for z,q in((h*.3,.11),(h*.72,.07)): cyl('steel',u+.15,v+.3,z-.01,q,.02,None,18,rx=pi/2);cyl('orange',u+.15,v+.31,z-.01,q*.45,.02,None,12,rx=pi/2)
def bag(m,u,v,z=0,w=.3,h=.36): box(m,u,v,z,w,.16,h,.006);tube(m,[(u+w*.3,v+.08,z+h),(u+w*.35,v+.08,z+h+.12),(u+w*.65,v+.08,z+h+.12),(u+w*.7,v+.08,z+h)],.009,6)
def phone(u,v,z,s=1): box('black',u,v,z,.36*s,.03*s,.72*s,.02*s,2);box('lime',u+.02*s,v+.028*s,z+.05*s,.32*s,.006,.62*s,0)
def trophy(u,v,z): cyl('black',u,v,z,.06,.05,None,16);cyl('brass',u,v,z+.05,.015,.08,None,10);cyl('brass',u,v,z+.12,.03,.12,.075,18)
def racket(u,v,z): ring('red',u,v,z+.5,.13,.01);tube('white',[(u,v,z+.37),(u,v,z)],.011,6);[tube('paper',[(u-.1+.05*i,v,z+.41),(u-.1+.05*i,v,z+.59)],.002,4) for i in range(5)]
def shuttle(u,v,z): ball('white',u,v,z+.02,.02,u=8,v=6);cyl('paper',u,v,z+.03,.018,.06,.04,12)
def brick(m,u,v,z,s=1.0,a=4,b=2):
    box(m,u,v,z,.08*a*s,.08*b*s,.1*s,.004)
    for i in range(a):
        for j in range(b): cyl(m,u+(.04+.08*i)*s,v+(.04+.08*j)*s,z+.1*s,.025*s,.02*s,None,10)
def pad2(m,u,v,z):
    box(m,u,v,z,.18,.1,.035,.015,2);[cyl(m,u+q,v+.1,z,.035,.035,None,12) for q in(.03,.15)];[cyl('white',u+q,v+.05,z+.035,.013,.012,None,8) for q in(.055,.125)]
class P: pass
def phytopro():
    poster('bars');ringlight(3.05,1.75);L=shelf(2.3,.12,.95,.62,1)
    for i in range(6): cyl(['lime','white','orange'][i%3],2.4+i*.15,.27,L[1],.05,.15,None,14);cyl('white',2.4+i*.15,.27,L[1]+.15,.035,.03,None,12)
    table(2.6,2.4,.75,.6,.5);[ball(['orange','pink','yellow'][i],2.8+i*.16,2.7,.56,.045,u=10,v=8) for i in range(3)];box('pink',.3,2.8,0,.5,.4,.45,.05,3)
def ebook():
    bookcase(2.25,.1,1.1,1.5);table(2.7,1.7,.65,.6,.45,'walnut');books(2.8,1.85,.49,7);box('black',3.05,1.9,.49,.02,.2,.28,.004);bag('teal',.35,2.8);books(.75,2.85,0,9);books(.5,3.1,0,5)
def ebay():
    poster('notes',2.25,.95,1.1,.48);table(2.3,.15,1.05,.55,.6);printer(2.35,.2,.64);box('steel',2.9,.25,.64,.36,.3,.05,.01);carton(2.94,.27,.69,.26,.22,.18)
    for u,v,z,w in((2.7,1.5,0,.6),(2.75,1.52,.3,.46),(2.8,1.55,.6,.34),(2.65,2.2,0,.5),(2.72,2.75,0,.55),(.2,2.75,0,.55),(.25,2.78,.3,.4)): carton(u,v,z,w)
def price():
    poster('line');table(2.4,.15,.9,.45,.55);cyl('brass',2.85,.36,.59,.08,.02,None,16);cyl('brass',2.85,.36,.59,.012,.4,None,8);tube('brass',[(2.55,.36,.95),(3.15,.36,.95)],.01,6)
    for u in(2.55,3.15): cyl('brass',u,.36,.72,.1,.015,.11,18);tube('brass',[(u,.36,.95),(u,.36,.74)],.004,4)
    ball('orange',2.55,.36,.77,.045,u=10,v=8);box('blue',3.1,.31,.735,.1,.1,.08,.01)
    L=shelf(2.65,1.6,.7,.95,2)
    for z in L[:2]: [(box(['teal','red','mustard'][i],2.72+i*.2,1.68,z,.14,.16,.18,.006),box('yellow',2.73+i*.2,1.905,z-.02,.12,.006,.05,0)) for i in range(3)]
    calc(2.9,1.75,L[2]);bag('orange',.3,2.85);bag('blue',.7,2.95,0,.26,.3)
def buku():
    poster('bars');box('steel',2.45,.18,0,.8,.55,.85,.02,2);box('black',2.5,.72,.06,.7,.02,.73,.006);cyl('chrome',2.85,.75,.38,.09,.03,None,18,rx=pi/2);tube('chrome',[(2.77,.78,.4),(2.93,.78,.4)],.01,6);trophy(2.6,.4,.85)
    table(2.65,1.7,.7,.95,.55);books(2.72,1.8,.59,6);calc(3.1,1.85,.59)
    for i in range(4): cyl('brass',2.8+i*.12,2.35,.59,.045,.05+.04*i,None,14)
    box('red',.25,2.8,0,.5,.35,.42,.01);box('teal',.27,2.82,.42,.46,.3,.09,.006)
def saurus():
    box('black',2.4,.12,0,.6,.6,1.45,.01)
    for i in range(8): box('steel',2.44,.7,.1+i*.165,.52,.03,.13,.004);[box(['neoncyan','lime','neonpink'][(i+j)%3],2.5+j*.07,.732,.15+i*.165,.035,.004,.02,0) for j in range(4)]
    with at(2.95,2.3):  # a friendly dinosaur of our own
        ball('lime',0,0,.42,.26,1.25,.8,1,18,12);ball('lime',-.3,0,.78,.16,1.2,.85,.9,16,10);tube('lime',[(-.15,0,.5),(-.28,0,.72)],.1,10)
        for i in range(5): cyl('orange',-.05+i*.11,0,.62-.035*i,.04,.1,0,8)
        for a,b in((-.12,-.12),(-.12,.12),(.14,-.12),(.14,.12)): cyl('lime',a,b,0,.07,.25,None,10)
        P=[(.25,0,.4),(.42,0,.28),(.56,0,.2)];tube('lime',P[:2],.1,10);tube('lime',P[1:],.06,8);[ball('black',-.42,q,.84,.022,u=8,v=6) for q in(-.09,.09)]
    carton(.25,2.8,0,.6,.4,.4)
def ads():
    poster('line');ringlight(3.0,.6,.9);table(2.65,1.6,.7,1.0,.6);cyl('white',2.9,1.9,.75,.05,.3,.16,20,ry=pi/2);cyl('red',2.74,1.9,.82,.045,.12,None,14,ry=pi/2);box('black',2.85,2.2,.64,.24,.12,.16,.02,2);cyl('black',2.97,2.36,.66,.055,.1,None,16,rx=pi/2)
    box('blue',.3,2.75,0,.45,.45,.4,.05,3);box('paper',.4,2.85,.4,.21,.3,.02,.002)
def affiliate():
    ringlight(2.6,.55,1.0);tube('chrome',[(2.75,1.6,0),(2.75,1.6,1.3),(2.75,2.8,1.3),(2.75,2.8,0)],.016,8)
    for i in range(9): box(['pink','teal','mustard','white','purple'][i%5],2.55,1.72+i*.115,.62,.4,.03,.6,.01)
    [bag(m,u,v,0,w) for m,u,v,w in(('pink',.25,2.7,.34),('mustard',.65,2.85,.28),('orange',.3,3.05,.26),('purple',3.05,.3,.28))]
def solar():
    poster('plan',2.25,.95,1.1,.45);box('white',2.35,.12,.2,.4,.16,.6,.03,3);box('neoncyan',2.45,.285,.6,.2,.004,.03,0);box('steel',2.85,.12,0,.45,.3,.75,.02,2);[box('lime',2.9+i*.08,.421,.6,.05,.004,.03,0) for i in range(4)]
    G.append(G[-1]@T(2.95,2.2,.55,0,.75));box('chrome',-.42,-.65,-.02,.84,1.3,.03,.004);[box('solar',-.4+i*.27,-.63+j*.255,.01,.255,.24,.008,0) for i in range(3) for j in range(5)];G.pop()
    for u in(2.65,3.2): box('steel',u,1.75,0,.04,.04,.9,.003);box('steel',u,2.65,0,.04,.04,.25,.003)
    table(.2,2.75,.75,.5,.45);ball('yellow',.42,3,.5,.13,1,1.15,.8,18,12);cyl('yellow',.42,3,.49,.17,.015,None,20);tube('red',[(.65,2.9,.5),(.85,3.1,.5)],.02,6)
def jarvis():
    cyl('black',2.85,.75,0,.4,.12,None,32);cyl('neoncyan',2.85,.75,.12,.3,.015,None,32)
    for R,z in((.3,.55),(.22,.75),(.32,.95),(.16,1.12)): ring('neoncyan',2.85,.75,z,R,.009,0)
    ball('neoncyan',2.85,.75,.82,.08,u=16,v=10);speaker(3.05,1.6,.8);speaker(3.05,2.7,.8);poster('notes',.3,1.33,.9,.18) if 0 else None;box('steel',.25,2.8,0,.6,.4,.5,.02,2);box('neoncyan',.3,3.202,.4,.5,.004,.03,0)
def mini():
    cyl('white',2.85,.6,0,.28,.5,.24,28)
    with at(2.85,.6,0,.5): box('white',-.13,-.1,.1,.26,.2,.24,.05,3);ball('white',0,0,.46,.13,1.15,1,.9,20,12);box('black',-.1,.09,.41,.2,.05,.1,.02,2);[ball('neoncyan',q,.145,.46,.018,u=8,v=6) for q in(-.045,.045)];[tube('steel',[(q*.13,0,.3),(q*.24,.05,.18)],.02,6) for q in(-1,1)];[cyl('black',q,0,0,.04,.1,None,12) for q in(-.07,.07)]
    table(2.65,1.6,.7,1.2,.7);tube('orange',[(2.9,1.8,.74),(2.9,1.8,1.05),(3.05,2.1,1.2),(3.0,2.35,.95)],.03,8);[ball('steel',*q,.05,u=10,v=8) for q in((2.9,1.8,1.05),(3.05,2.1,1.2))];box('teal',2.75,2.5,.735,.3,.2,.02,.003);box('red',.25,2.8,0,.55,.35,.3,.02,2);tube('black',[(.35,2.97,.3),(.35,2.97,.38),(.7,2.97,.38),(.7,2.97,.3)],.014,6)
def senja():
    speaker(2.3,.15,1.1);speaker(3.05,.15,1.1);cyl('black',2.83,.32,.3,.02,.3,None,8)
    table(2.75,1.5,.45,1.35,.68,'black');box('white',2.8,1.53,.72,.34,1.29,.06,.008);[box('black',2.8,1.6+i*.085,.78,.2,.045,.015,0) for i in range(14) if i%7 not in(2,6)]
    with at(.6,3.0,.5): ball('orange',0,0,.32,.24,1,.35,1,20,12);ball('orange',0,0,.6,.18,1,.35,1,18,10);cyl('black',0,.085,.36,.07,.01,None,18,rx=pi/2);box('walnut',-.03,-.02,.7,.06,.04,.6,.006);box('black',-.045,-.025,1.28,.09,.04,.14,.008)
    poster('swatch',2.68,.8,.34,.5) if 0 else None
def smesy():
    box('green',2.25,1.3,0,1.15,1.95,.016,.004)
    for v in(1.35,3.2): cyl('white',2.8,v,0,.018,1.0,None,10)
    for i in range(6): tube('paper',[(2.8,1.35,.5+i*.09),(2.8,3.2,.5+i*.09)],.004 if i<5 else .012,4)
    for i in range(12): tube('paper',[(2.8,1.35+i*.168,.5),(2.8,1.35+i*.168,.95)],.003,4)
    L=shelf(2.3,.12,1.05,.75,1);[trophy(2.48+i*.33,.28,L[1]) for i in range(3)];racket(2.55,.2,L[0]+.02);racket(3.0,.2,L[0]+.02);[shuttle(2.6+i*.2,2.3+.15*i,.02) for i in range(3)];racket(.35,3.0,.02);racket(.7,3.05,.02)
def terjual():
    poster('notes');table(2.35,.15,.95,.45,.55);ring('brass',2.65,.4,.85,.1,.014);tube('walnut',[(2.65,.4,.75),(2.65,.4,.6)],.016,6);box('red',2.95,.28,.59,.12,.12,.05,.01);cyl('walnut',3.01,.34,.64,.025,.09,None,10)
    L=shelf(2.65,1.5,.7,1.1,2)
    for z in L[:2]: carton(2.7,1.53,z,.3,.26,.24);carton(3.03,1.53,z,.26,.26,.2)
    box('red',2.7,1.55,L[2],.5,.2,.14,.006);box('steel',.25,2.75,0,.5,.45,.7,.01);[box('black',.42,3.2,.12+i*.22,.16,.012,.025,.002) for i in range(3)]
def trend():
    poster('map');cyl('walnut',2.85,.55,0,.18,.03,None,20);cyl('brass',2.85,.55,.03,.02,.35,None,8);ball('blue',2.85,.55,.6,.2,u=24,v=16);[ball('lime',2.85+a,.55+b,.6+c,.09,1,1,.8,10,8) for a,b,c in((.1,.09,.06),(-.1,.1,-.03),(.02,.12,-.1))]
    table(2.65,1.6,.7,.9,.45);[box('paper',2.7+.02*i,1.7+.03*(i%2),.485+i*.02,.4,.55,.018,.002) for i in range(5)];cyl('white',3.2,2.3,.49,.035,.08,None,12)
    with at(.6,3.0): cyl('steel',0,0,0,.03,.6,None,8);cyl('white',0,0,.62,.06,.14,.28,24,rx=-.6);tube('red',[(0,0,.7),(0,.16,.9)],.01,6)
def luqman():
    for i in range(3): tyre(2.75,.6,i*.2,.32,.19)
    for i in range(2):  # a pair of headlights on the wall
        ball('chrome',2.55+i*.55,.14,1.15,.17,1.25,.4,.8,18,12);ball('lampglow',2.55+i*.55,.19,1.15,.09,1.2,.4,.8,14,8)
    box('red',2.6,1.7,0,.7,.5,.75,.015,2);[box('steel',2.594,1.76,.12+i*.15,.01,.38,.02,.002) for i in range(4)];box('red',2.65,1.75,.75,.55,.3,.18,.01);tyre(2.95,2.85,0,.31,.2,True)
    tube('chrome',[(.3,2.8,.02),(.75,3.1,.02)],.022,6);box('steel',.25,2.9,0,.35,.3,.24,.02);cyl('orange',.8,2.95,0,.11,.3,None,16)
def sofea():
    L=shelf(2.3,.12,1.05,.55,1);box('black',2.35,.22,L[1],.95,.05,.58,.01);box('tvglow',2.38,.272,L[1]+.03,.89,.004,.52,0);box('white',2.45,.2,L[0],.3,.24,.09,.01);pad2('white',2.95,.22,L[0]);pad2('blue',2.95,.34,L[0])
    table(2.65,1.55,.7,1.3,.6)
    for i,m in enumerate(('red','blue','purple')): pad2(m,2.75,1.68+i*.2,.635)
    [box('black',3.08+i*.08,1.7,.635,.05,.24,.02,.006) for i in range(3)];box('steel',2.75,2.4,.635,.42,.3,.02,.004);box('tvglow',2.76,2.38,.655,.4,.015,.26,0)
    ball('purple',.55,2.95,.18,.34,1,1,.6,22,12)
def johan():
    c=['red','blue','yellow','lime','orange']
    for i in range(5): brick(c[i],2.4+(i%2)*.09,.25,i*.15,1.45,4,3)
    brick('pink',2.95,.35,0,1.5,3,3);brick('blue',.25,2.8,0,1.6,4,3);brick('yellow',.32,2.85,.16,1.6,3,2)
    table(2.6,1.5,.75,1.45,.55);box('sofa',2.75,1.65,.585,.42,.4,.3,.004);G.append(G[-1]@T(2.96,1.85,.885));cyl('red',0,0,0,.36,.24,0,4);G.pop();box('walnut',2.92,2.045,.585,.09,.01,.17,0)
    cyl('teal',2.85,2.5,.585,.12,.14,.15,20);box('teal',3.08,2.4,.585,.1,.18,.3,.03,2);box('teal',2.8,2.42,.85,.36,.14,.1,.04,2);cyl('chrome',2.87,2.49,.75,.02,.1,None,8)
def firdaus():
    phone(2.35,.2,.02,1.7);[bag(m,u,v,0,w,h) for m,u,v,w,h in(('orange',2.75,1.45,.42,.5),('blue',2.7,1.9,.42,.5),('black',2.78,2.35,.38,.46))];carton(2.65,2.75,0,.6,.4,.36);phone(3.0,.35,0,.95)
    carton(.25,2.75,0,.6,.42,.36);carton(.32,2.78,.36,.42,.34,.26);bag('orange',.3,3.1,0,.24,.26)
def quotation():
    for i in range(2):
        box('steel',2.35+i*.5,.12,0,.46,.55,1.05,.01);[(box('black',2.5+i*.5,.672,.18+j*.33,.16,.012,.025,.002),box('white',2.38+i*.5,.671,.06+j*.33,.4,.006,.28,.002)) for j in range(3)]
    printer(2.6,.18,1.05);table(2.65,1.7,.7,1.1,.6);calc(2.75,1.8,.635);[box('paper',2.72+.03*i,2.15,.635+i*.012,.21,.3,.01,0) for i in range(6)];box('walnut',3.02,2.15,.635,.24,.33,.012,.002);box('paper',3.035,2.18,.647,.21,.28,.004,0);[cyl('paper',.4+i*.1,2.95,0,.035,.75,None,10) for i in range(4)];cyl('teal',.55,2.95,0,.22,.35,None,22,cap=False)
def layout():
    G.append(G[-1]@T(2.85,.7,.85,0,.5));box('oak',-.55,-.38,0,1.1,.76,.03,.004);box('paper',-.48,-.32,.031,.96,.62,.004,0);[box('blue',a,b,.036,c,d,.003,0) for a,b,c,d in((-.4,-.25,.8,.015),(-.4,.22,.8,.015),(-.4,-.25,.015,.48),(.39,-.25,.015,.48),(0,-.25,.015,.3),(-.4,.05,.4,.015))];G.pop()
    for u in(2.45,3.2): box('walnut',u,.55,0,.05,.05,.8,.004)
    box('white',2.95,1.45,0,.05,1.6,1.25,.004)
    for i in range(3):
        for j in range(2): y=1.52+i*.52;z=.1+j*.6;[box('brass',2.935,*q,.004) for q in((y,z,.016,.44,.016),(y,z+.5,.016,.44,.016),(y,z,.016,.016,.5),(y+.43,z,.016,.016,.5))]
    [cyl(['paper','books3','paper'][i],.35+i*.16,2.95,0,.06,.8,None,12) for i in range(3)]
def texture():
    poster('swatch');[ (cyl('steel',2.4+i*.3,.4,0,.12,.24,None,20),cyl(['teal','orange','pink','mustard'][i],2.4+i*.3,.4,.235,.105,.012,None,20)) for i in range(4)]
    [(cyl('steel',2.85+(i%2)*.3,1.7+(i//2)*.32,0,.12,.24,None,20),cyl(['purple','lime','blue','coral','yellow','red'][i],2.85+(i%2)*.3,1.7+(i//2)*.32,.235,.105,.012,None,20)) for i in range(6)]
    box('black',2.75,2.75,0,.42,.32,.05,.01);cyl('orange',2.95,2.85,.06,.045,.3,None,14,ry=pi/2);tube('chrome',[(2.95,2.9,.1),(2.95,3.15,.35)],.01,6)
    with at(.55,3.0): tube('walnut',[(-.25,0,0),(0,0,1.3)],.02,6);tube('walnut',[(.25,0,0),(0,0,1.3)],.02,6);box('paper',-.27,.03,.45,.54,.02,.62,.004);box('orange',-.23,.052,.5,.24,.008,.5,0);box('teal',.0,.052,.5,.23,.008,.28,0);box('mustard',.0,.052,.8,.23,.008,.2,0)
def whatsapp():
    phone(2.5,.2,0,1.85);box('white',2.62,.26,.75,.3,.012,.11,.03,2);box('white',2.72,.26,.55,.32,.012,.11,.03,2);box('white',2.62,.26,.35,.26,.012,.11,.03,2)
    table(2.65,1.6,.7,1.1,.65);ring('black',2.9,1.9,.82,.09,.014);[cyl('black',q,1.88,.7,.045,.05,None,14,ry=pi/2) for q in(2.81,2.99)];box('black',2.75,2.3,.685,.36,.22,.05,.01);[cyl('black',2.8+i*.13,2.32,.73,.008,.22,None,6) for i in range(3)];[box('lime',2.79+i*.07,2.522,.7,.03,.004,.015,0) for i in range(4)]
    ball('lime',.55,2.95,.18,.34,1,1,.6,22,12)
def spare():
    shelf(2.3,.12,1.05,1.2,3);plant(2.95,2.6,1.1);carton(.25,2.8,0,.5,.4,.32)
WALL={0:'coral',1:'mustard',2:'teal',3:'purple',4:'plum'};RUG={0:'rugred',1:'rugnavy',2:'carpet',3:'rugnavy',4:'carpet'}
done=set()
for k,q in enumerate(PLAN):
    with at(q['x'],q['y']):
        box('oak',.05,.05,0,3.4,3.4,.01,.003);cyl(RUG[q['d']],1.7,2.1,.01,.8,.012,None,36)
        box(WALL[q['d']],0,-.05,0,RW,.1,1.5,.004);box('brass',0,-.06,1.5,RW,.12,.025,.003);desk(.3,.3,k);chair(1.15,1.6,0,['orange','mustard','teal','black','teal'][q['d']])
        globals()[q['id'] if q['id'] in globals() else 'spare']()
        h=1.42
        for a,b in((0,1.2),(2.3,3.5)): quad('glass',[(a,RW,.05),(b,RW,.05),(b,RW,h),(a,RW,h)]);box('black',a,RW-.02,h,b-a,.04,.03,.003);box('black',a,RW-.02,0,b-a,.04,.04,.003);[box('black',c-.015,RW-.02,0,.03,.04,h,.003) for c in(a,b)]
        for u in(0,RW):
            key=(round(q['x']+u,2),q['y'])
            if key in done: continue
            done.add(key);quad('glass',[(u,RW,.05),(u,0,.05),(u,0,h),(u,RW,h)]);box('black',u-.02,0,h,.04,RW,.03,.003);box('black',u-.02,0,0,.04,RW,.04,.003);box('black',u-.02,RW/2-.015,0,.04,.03,h,.003)
for cx,cy in((14.75,8.25),(50.25,5.25),(45,10.25),(36.5,7.25)):
    for x in(cx-1.85,cx+1.85): box('black',x-.025,cy-.02,1.5,.05,.05,1.35,.004)
    box('black',cx-1.85,cy-.02,2.82,3.7,.05,.05,.004)
# ---------- meshes with world-scale texture coordinates
def finish(name,bm):
    me=bpy.data.meshes.new(name);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5) if name not in('leaf','leaf2') else None
    bm.normal_update();uv=bm.loops.layers.uv.new('UVMap');s=MATS[name]['uv']
    for f in bm.faces:
        n=f.normal;a=max(range(3),key=lambda i:abs(n[i]));f.smooth=True
        for l in f.loops:
            c=l.vert.co;l[uv].uv=((c.x/s,c.y/s) if a==2 else (c.y/s,c.z/s) if a==0 else (c.x/s,c.z/s))
    bm.to_mesh(me);bm.free();me.set_sharp_from_angle(angle=math.radians(38));o=bpy.data.objects.new(name,me);me.materials.append(MATS[name]);S.collection.objects.link(o);return o
# wood grain should run along walls and desks: swap for upright walnut panels
OBS=[finish(n,b) for n,b in B.items()]
for i,(tag,v) in enumerate(SCREENS):
    me=bpy.data.meshes.new('s');me.from_pydata(v,[],[(0,1,2,3)]);u=me.uv_layers.new(name='UVMap')
    for l,c in zip(u.data,((0,0),(1,0),(1,1),(0,1))): l.uv=c
    o=bpy.data.objects.new(f'{tag}__{i}',me);me.materials.append(MATS['screenoff']);S.collection.objects.link(o)
B.clear();palm(0,0,9,False,3.4);XP=[finish(n+'_x' if 0 else n,b) for n,b in B.items()]
for o in XP: o.name='xpalm_'+o.name
print('tris',sum(len(p.vertices)-2 for o in OBS for p in o.data.polygons),{o.name:len(o.data.polygons) for o in OBS if len(o.data.polygons)>4000})
bpy.ops.wm.save_as_mainfile(filepath='/home/claude/build/office.blend')
