import bpy,math,numpy as np,cv2,time
from mathutils import Vector
D='/home/claude/build/';bpy.ops.wm.open_mainfile(filepath=D+'office.blend');S=bpy.context.scene
skip=('leaf','leaf2','glass','xpalm','scr','board','tv','arc')
L=[o for o in S.objects if o.type=='MESH' and not o.name.startswith(skip)]
bpy.ops.object.select_all(action='DESELECT')
for o in L: o.select_set(True)
bpy.context.view_layer.objects.active=L[0];bpy.ops.object.join();O=bpy.context.object;O.name='lit'
O.data.uv_layers.new(name='LM');O.data.uv_layers.active=O.data.uv_layers['LM'];t=time.time()
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=1.15,island_margin=.0009,area_weight=0,margin_method='ADD');print('sp',time.time()-t,flush=True);bpy.ops.uv.select_all(action='SELECT');bpy.ops.uv.pack_islands(rotate=False,margin_method='ADD',margin=.0008,shape_method='CONCAVE');bpy.ops.object.mode_set(mode='OBJECT');print('uv',time.time()-t,flush=True)
O.data.uv_layers['UVMap'].active_render=True
bpy.ops.wm.save_as_mainfile(filepath=D+'lit.blend')
def uv0():
    u=np.zeros(len(O.data.loops)*2,np.float32);O.data.uv_layers['LM'].data.foreach_get('uv',u);return u.reshape(-1,2)
u=uv0();a=0
u3=u;print('uv range',u.min(0),u.max(0),flush=True)
# sky picture for lighting
W,H=512,256;uu=(np.arange(W)+.5)/W;vv=(np.arange(H)+.5)/H;ph=(uu-.5)*2*np.pi;th=(vv-.5)*np.pi;P,T=np.meshgrid(ph,th);x=-np.cos(T)*np.cos(P);y=np.cos(T)*np.sin(P);z=np.sin(T)
s=np.array([-.85,.2,.36]);s/=np.linalg.norm(s);sd=np.clip(x*s[0]+y*s[1]+z*s[2],0,1);h=np.clip(z,0,1)[...,None]
hz=np.array([.95,.42,.36])*(1-.4*(1-sd)[...,None])+np.array([1.4,.6,.22])*(sd**4)[...,None];zen=np.array([.2,.24,.5]);c=hz*(1-h**.45)+zen*h**.45;c=np.where(z[...,None]<0,np.array([.2,.13,.16]),c)
im=bpy.data.images.new('sky',W,H,float_buffer=True);im.colorspace_settings.name='Non-Color';im.pixels.foreach_set(np.concatenate([c,np.ones((H,W,1))],-1).astype(np.float32).ravel());im.update();im.filepath_raw=D+'sky.exr';im.file_format='OPEN_EXR';im.save();im=bpy.data.images.load(D+'sky.exr');im.colorspace_settings.name='Non-Color'
w=bpy.data.worlds.new('w');S.world=w;w.use_nodes=True;n=w.node_tree;e=n.nodes.new('ShaderNodeTexEnvironment');e.image=im;n.links.new(e.outputs[0],n.nodes['Background'].inputs[0]);BG=n.nodes['Background'];BG.inputs[1].default_value=1.0
l=bpy.data.lights.new('sun','SUN');l.energy=5.2;l.color=(1,.58,.32);l.angle=.02;so=bpy.data.objects.new('sun',l);so.rotation_euler=Vector((-.85,.2,.36)).to_track_quat('Z','Y').to_euler();S.collection.objects.link(so)
S.render.engine='CYCLES';C=S.cycles;C.device='CPU';C.use_denoising=False;C.max_bounces=4;C.diffuse_bounces=4;C.sample_clamp_indirect=4;S.render.threads_mode='AUTO'
for o in S.objects:
    if o.name.startswith(('glass','xpalm')): o.hide_render=True
R=2048;img=bpy.data.images.new('LMimg',R,R,float_buffer=True);em={}
for m in O.data.materials:
    t=m.node_tree;b=t.nodes['Principled BSDF'];b.inputs['Metallic'].default_value=0
    for k in list(b.inputs['Normal'].links): t.links.remove(k)
    q=t.nodes.new('ShaderNodeTexImage');q.image=img;v=t.nodes.new('ShaderNodeUVMap');v.uv_map='LM';t.links.new(v.outputs[0],q.inputs[0]);t.nodes.active=q;em[m]=b.inputs['Emission Strength'].default_value
bpy.ops.object.select_all(action='DESELECT');O.select_set(True);bpy.context.view_layer.objects.active=O
def bake(sp,ind):
    C.samples=sp;t=time.time();pf={'DIRECT','INDIRECT'} if ind else {'DIRECT'};bpy.ops.object.bake(type='DIFFUSE',pass_filter=pf,margin=6,use_clear=True);a=np.zeros(R*R*4,np.float32);img.pixels.foreach_get(a);print('bake',sp,time.time()-t,flush=True);return a.reshape(R,R,4)[::-1,:,:3].copy()
import sys
if len(sys.argv)>1:
    A=bake(2,True);np.save(D+'T.npy',A);raise SystemExit
A=bake(56,True);np.save(D+'A.npy',A.astype(np.float16))
BG.inputs[1].default_value=0
for m in em: m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=0
Bk=bake(12,False);np.save(D+'B.npy',Bk.astype(np.float16));print('DONE',flush=True)
