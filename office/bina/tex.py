# Tileable material textures made from filtered noise. All are original.
import numpy as np,cv2,os
os.makedirs('tex',exist_ok=True);R=np.random.default_rng(7)
def noise(n,fx,fy,s=1.0,seed=None):
    r=R if seed is None else np.random.default_rng(seed);F=np.fft.fft2(r.standard_normal((n,n)));u=np.fft.fftfreq(n)*n;X,Y=np.meshgrid(u,u)
    k=np.sqrt((X/fx)**2+(Y/fy)**2)+1e-6;v=np.fft.ifft2(F*np.exp(-k**1.0*s)).real;v-=v.mean();return v/v.std()
def fbm(n,f,o=5,ax=1):
    return sum(noise(n,f*2**i*ax,f*2**i)/1.8**i for i in range(o))/1.9
def col(t,stops):
    t=np.clip(t,0,1);xs=[s[0] for s in stops];return np.stack([np.interp(t,xs,[s[1][k] for s in stops]) for k in range(3)],-1)
def normal(h,st):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*st;dy=(np.roll(h,-1,0)-np.roll(h,1,0))*st;n=np.stack([-dx,dy,np.ones_like(h)],-1);n/=np.linalg.norm(n,axis=-1,keepdims=True);return (n*.5+.5)*255
def save(name,rgb,h=None,st=2,size=None):
    a=np.clip(rgb,0,255).astype(np.uint8)
    if size:a=cv2.resize(a,(size,size),interpolation=cv2.INTER_AREA)
    cv2.imwrite(f'tex/{name}.png',a[...,::-1])
    if h is not None:
        n=normal(h,st).astype(np.uint8);cv2.imwrite(f'tex/{name}_n.png',cv2.resize(n,(512,512),interpolation=cv2.INTER_AREA)[...,::-1])
N=1024;Y,X=np.mgrid[0:N,0:N]
def planks(name,rows,cols,c0,c1,c2,gap=3,var=.35):
    g=noise(N,3,90,1.2);g2=noise(N,8,300,1);ring=np.sin((noise(N,2,14,1.1)*3.2+Y/N*rows*2*np.pi*1.0))
    rh=N//rows;r=Y//rh;out=np.zeros((N,N));tone=np.zeros((N,N));edge=np.zeros((N,N))
    for i in range(rows):
        cw=N//cols;off=int(R.integers(0,cw));m=r==i;c=((X+off)//cw)%cols
        for j in range(cols):
            q=m&(c==j);dx,dy=R.integers(0,N,2);sh=np.roll(np.roll(.5*g+.28*g2+.25*ring,dx,1),dy,0);out[q]=sh[q];tone[q]=R.normal()*var
        e=np.minimum((X+off)%cw,cw-1-(X+off)%cw);edge[m]=np.maximum(edge,(e<gap*.6))[m]
    ey=np.minimum(Y%rh,rh-1-Y%rh);edge=np.maximum(edge,ey<gap*.6)
    t=.5+.16*out+.22*tone;c=col(t,[(0,c0),(.5,c1),(1,c2)])*(1-.62*cv2.GaussianBlur(edge.astype(float),(0,0),1.1))[...,None]
    save(name,c,out*.12-edge*1.5,1.2)
planks('oak',8,2,(116,78,48),(176,128,84),(214,170,122));planks('walnut',8,2,(44,25,16),(88,52,33),(128,82,54));planks('deck',8,1,(98,58,34),(150,96,60),(186,130,88),gap=9)
v=np.abs(fbm(N,3,6));w=np.abs(noise(N,4,4,.9)+.35*fbm(N,9,4));vein=np.exp(-w*16)*.8+np.exp(-v*22)*.35;b=fbm(N,2.5,5)
m=col(.6+.13*b,[(0,(204,196,186)),(.6,(232,227,219)),(1,(247,244,239))])-vein[...,None]*np.array([70,76,82])*.75
e=((X%512<2)|(Y%512<2));m[e]*=.72;save('marble',m)
f=fbm(N,60,3);save('fabric',np.repeat((214+9*np.sin(X/N*2*np.pi*170)*np.sin(Y/N*2*np.pi*170)*1.6+f*7)[...,None],3,2),np.sin(X/N*2*np.pi*170)+np.sin(Y/N*2*np.pi*170)+f*.4,.9,512)
c=noise(N,260,260,.6);save('carpet',np.repeat((208+15*c+6*fbm(N,5,3))[...,None],3,2),c,1.1,512)
s=fbm(N,14,6);save('stucco',np.repeat((226+6*s)[...,None],3,2),s,.8,512)
s=fbm(N,5,7);save('concrete',np.repeat((176+13*s)[...,None],3,2),s,.8,512)
t=np.zeros((N,N,3));q=64
for i in range(16):
    for j in range(16): t[i*q:(i+1)*q,j*q:(j+1)*q]=np.array([92,190,200])*(1+R.normal()*.09)+R.normal()*5
t[(X%q<4)|(Y%q<4)]=(222,238,236);save('pooltile',t,None,1,512)
n=fbm(N,40,4);g=noise(N,300,300,.5);save('grass',col(.5+.17*n+.12*g,[(0,(26,52,20)),(.5,(62,104,42)),(1,(120,158,72))]),g+n,1.6,512)
l=fbm(N,70,3);save('leather',np.repeat((215+7*l)[...,None],3,2),-np.abs(l),1.4,512)
# geometric prayer carpet, one mat per tile
a=np.zeros((N,N,3))+np.array([22,84,70]);cv2.rectangle(a,(70,40),(N-70,N-40),(192,150,84),10);cv2.rectangle(a,(100,70),(N-100,N-70),(30,108,90),-1);cv2.rectangle(a,(125,95),(N-125,N-95),(192,150,84),4)
p=[(240,900),(240,430)]+[(int(512-272*np.cos(z)),int(430-250*np.sin(z)**1.0)) for z in np.linspace(0,np.pi,40)]+[(784,900)]
cv2.fillPoly(a,[np.array(p,np.int32)],(20,72,62));cv2.polylines(a,[np.array(p,np.int32)],True,(210,170,100),7)
for k in range(8):
    z=k*np.pi/4;cv2.line(a,(512,560),(int(512+110*np.cos(z)),int(560+110*np.sin(z))),(210,170,100),6)
a+=(c*5)[...,None];save('sejadah',a,c,.8,512)
print(os.listdir('tex'))
