// The 3D world: sky, sea, city, office, staff bodies, camera picture. The rules of the office live in app.js.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const SUN = V(-.85, .36, -.2).normalize(), GROUND = -30, LM_RANGE = 6;
const time = { value: 0 };
const touch = matchMedia('(pointer:coarse)').matches;

export async function createStage(canvas, onProgress) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, .15, 3200);

  // ---------- sky, drawn once into a cube and reused as background, reflections and soft light
  const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { sun: { value: SUN } },
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform vec3 sun;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<7;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
void main(){vec3 v=normalize(d);float sd=clamp(dot(v,sun),0.,1.),y=clamp(v.y,0.,1.);
 float az=clamp(dot(normalize(vec2(v.x,v.z)+1e-5),normalize(sun.xz)),-1.,1.)*.5+.5;
 vec3 hz=mix(vec3(.62,.3,.42),vec3(1.25,.5,.26),pow(az,2.2)),mid=mix(vec3(.36,.24,.46),vec3(.95,.42,.42),pow(az,2.)),zen=vec3(.11,.17,.42);
 vec3 c=mix(hz,mid,smoothstep(0.,.2,y));c=mix(c,zen,smoothstep(.1,.72,y));
 vec2 q=v.xz/(max(v.y,.012)+.12);float w=fbm(q*vec2(.55,.9)+fbm(q*1.3)*.7),cl=smoothstep(.47,.78,w)*smoothstep(.015,.12,v.y),wi=smoothstep(.5,.9,fbm(q*vec2(.35,2.6)+9.))*.55*smoothstep(.05,.2,v.y);
 float edge=smoothstep(.47,.6,w)-smoothstep(.6,.86,w);vec3 lit=mix(vec3(1.,.42,.5),vec3(1.9,.86,.42),pow(az,1.5)),dark=mix(vec3(.3,.2,.38),vec3(.62,.3,.36),az);
 c=mix(c,mix(dark,lit,edge*.85+.15),cl*.88);c=mix(c,lit*.85,wi*(1.-cl));
 c+=vec3(1.5,.62,.22)*pow(sd,26.)*.8+vec3(1.4,.75,.35)*pow(sd,260.)+vec3(60.,34.,16.)*smoothstep(.99955,.9997,sd);
 if(v.y<0.)c=mix(hz*.8,vec3(.13,.1,.16),smoothstep(0.,-.18,v.y));
 gl_FragColor=vec4(c,1.);}` });
  const skyScene = new THREE.Scene(); skyScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), skyMat));
  const cube = new THREE.WebGLCubeRenderTarget(touch ? 768 : 1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  new THREE.CubeCamera(.1, 50, cube).update(renderer, skyScene); scene.background = cube.texture;
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromCubemap(cube.texture).texture; pm.dispose();
  scene.fog = new THREE.FogExp2(0xc07a78, .00125);

  const sun = new THREE.DirectionalLight(new THREE.Color(1, .58, .32), 5.2); sun.position.copy(SUN).multiplyScalar(70).add(V(29, 0, 13)); sun.target.position.set(29, 0, 13);
  sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 22, bottom: -20, near: 15, far: 130 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .025; sun.shadow.radius = 3;
  scene.add(sun, sun.target);

  // ---------- water
  const rip = noiseNormals(256);
  const waterMat = (color, opacity, scale, strength, foam) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: foam ? .24 : .06, metalness: 0, transparent: opacity < 1, opacity, normalMap: rip, normalScale: new THREE.Vector2(strength, strength), envMapIntensity: 1.1 });
    m.onBeforeCompile = s => { s.uniforms.uT = time;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;uniform float uT;').replace('#include <normal_fragment_maps>', `
 vec2 wp=vW.xz*${scale.toFixed(4)};vec3 na=texture2D(normalMap,wp+uT*vec2(.021,.013)).xyz*2.-1.,nb=texture2D(normalMap,wp*vec2(-1.7,1.9)+uT*vec2(-.017,.024)).xyz*2.-1.;
 float fd=length(vViewPosition);vec3 nw=normalize(vec3((na.xy+nb.xy)*normalScale.x/(1.+fd*${foam ? '.004' : '.0'}),1.));normal=normalize((viewMatrix*vec4(nw.x,nw.z,nw.y,0.)).xyz);`)
        .replace('#include <color_fragment>', foam ? `#include <color_fragment>
 float sh=vW.z-(vW.x*.45-34.)-6.*sin(vW.x*.02);float wv=sin(sh*.42-uT*.7+sin(vW.x*.06)*2.);diffuseColor.rgb=mix(vec3(.05,.3,.33),diffuseColor.rgb,smoothstep(0.,60.,sh));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95,.8,.76),smoothstep(.93,1.,wv)*smoothstep(26.,2.,sh)*.75);` : '#include <color_fragment>').replace('#include <opaque_fragment>', 'outgoingLight=min(outgoingLight,vec3(2.4,1.7,1.25));\n#include <opaque_fragment>'); };
    m.customProgramCacheKey = () => 'water' + scale + foam; return m; };
  const flat = (w, d, mat, x, y, z) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); o.rotation.x = -Math.PI / 2; o.position.set(x, y, z); scene.add(o); return o; };
  flat(6000, 6000, waterMat(0x0b3b50, 1, .018, .55, 1), 0, GROUND - .6, 0);
  const pool = flat(10, 5, waterMat(0x04252e, .5, .11, .22, 0), 23, -.13, 23.5); pool.renderOrder = 1;

  // ---------- coast, road, city
  buildCoast();
  function buildCoast() {
    const K = .45, line = x => x * K - 34 + 6 * Math.sin(x * .02), strip = (a, b, y0, y1, color, rough) => {
      const p = [], ix = []; let n = 0; for (let x = -1500; x <= 900; x += 20) { p.push(x, y0, line(x) + a, x, y1, line(x) + b); if (n) { const i = n * 2; ix.push(i - 2, i, i - 1, i, i + 1, i - 1); } n++; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: rough, side: THREE.DoubleSide })); scene.add(m); };
    strip(6, -26, GROUND - 1.4, GROUND + .8, 0xd9a87c, .95); strip(-26, -31, GROUND + .8, GROUND + .9, 0x9b8d86, .8); strip(-31, -47, GROUND + .85, GROUND + .85, 0x2b2830, .55); strip(-47, -900, GROUND + .9, GROUND + .9, 0x39402f, .95);
    for (const o of [-38.8, -39.4]) strip(o, o - .25, GROUND + .9, GROUND + .9, 0xe0a63a, .6);
    const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, .5, 0);
    const N = touch ? 210 : 300, im = new THREE.InstancedMesh(box, cityMat(), N + 8), M = new THREE.Matrix4(), q = new THREE.Quaternion(), r = mulberry(11), up = V(0, 1, 0); let c = 0;
    for (let i = 0; i < N; i++) {
      const x = -1050 + r() * 1500, back = 95 + r() * r() * 520, z = line(x) - back, core = Math.exp(-(((x + 330) / 230) ** 2)) + .55 * Math.exp(-(((x + 20) / 130) ** 2)), h = 10 + r() * 22 + core * r() * 165 * Math.min(1, Math.max(.12, (back - 110) / 130)), w = 14 + r() * 20, d = 14 + r() * 20;
      q.setFromAxisAngle(up, .42 + (r() < .2 ? .5 : 0)); M.compose(V(x, GROUND, z), q, V(w, h, d)); im.setMatrixAt(c, M); im.setColorAt(c++, new THREE.Color().setHSL(.02 + r() * .09, .12 + r() * .25, .42 + r() * .3));
      if (h > 95 && c < N + 8 && r() < .6) { M.compose(V(x, GROUND + h, z), q, V(w * .5, h * .22, d * .5)); im.setMatrixAt(c, M); im.setColorAt(c++, new THREE.Color(.55, .5, .5)); }
      if (c >= N + 7) break;
    }
    im.count = c; im.frustumCulled = false; scene.add(im);
    // our own tower under the office
    const tower = new THREE.InstancedMesh(box, cityMat(), 9); [[15, 13, 29.6, 25.6, -GROUND - 1.45], [44, 10, 27.8, 19.8, -GROUND - .62], [43.9, .35, 28.2, .3, .9, 1], [3.5, 27, 6.8, 1.8, -GROUND - .62], [23, 27, 13.8, 1.8, -GROUND - .62], [15, .35, 29.6, .3, .9, 1], [.35, 13, .3, 25.6, .9, 1], [29.65, 23, .3, 5.6, .9, 1], [9, 25.65, 17, .3, .9, 1]].forEach(([x, z, w, d, h, rim], i) => { M.compose(V(x, rim ? -1.5 : GROUND, z), new THREE.Quaternion(), V(w, h, d)); tower.setMatrixAt(i, M); tower.setColorAt(i, new THREE.Color(.82, .72, .66)); }); tower.frustumCulled = false; scene.add(tower);
    // cars: pairs of lights running along the road
    const n = 46, geo = new THREE.BoxGeometry(4.2, 1.2, 1.9), cars = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: .25, metalness: .4 }), n), glow = new THREE.InstancedMesh(new THREE.BoxGeometry(.3, .35, 1.7), new THREE.MeshBasicMaterial({ fog: false }), n * 2), cs = [];
    for (let i = 0; i < n; i++) { const dir = i % 2 ? 1 : -1; cs.push({ x: -700 + r() * 1100, v: dir * (9 + r() * 7), o: dir > 0 ? -43 : -35 }); cars.setColorAt(i, new THREE.Color().setHSL(r(), .5 * r(), .25 + r() * .4)); glow.setColorAt(i * 2, new THREE.Color(14, 11, 7)); glow.setColorAt(i * 2 + 1, new THREE.Color(9, .5, .4)); }
    cars.frustumCulled = glow.frustumCulled = false; scene.add(cars, glow);
    world.traffic = dt => { cs.forEach((k, i) => { k.x += k.v * dt; if (k.x > 420) k.x = -720; if (k.x < -720) k.x = 420; const s = Math.sign(k.v), a = Math.atan2(-(K + .12 * Math.cos(k.x * .02)), 1), z = line(k.x) + k.o; q.setFromAxisAngle(up, a); const f = V(Math.cos(a), 0, -Math.sin(a)); M.compose(V(k.x, GROUND + 1.7, z), q, V(1, 1, 1)); cars.setMatrixAt(i, M);
      M.compose(V(k.x + f.x * 2.1 * s, GROUND + 1.7, z + f.z * 2.1 * s), q, V(1, 1, 1)); glow.setMatrixAt(i * 2, M); M.compose(V(k.x - f.x * 2.1 * s, GROUND + 1.8, z - f.z * 2.1 * s), q, V(1, 1, 1)); glow.setMatrixAt(i * 2 + 1, M); }); cars.instanceMatrix.needsUpdate = glow.instanceMatrix.needsUpdate = true; };
    world.palmSpots = []; for (let x = -620; x < 330; x += 17) for (const o of [-28.5, -49.5]) world.palmSpots.push([x + r() * 5, line(x) + o, .8 + r() * .5, r() * 6]); for (let i = 0; i < 26; i++) { const x = -300 + r() * 520; world.palmSpots.push([x, line(x) - 14 - r() * 10, .7 + r() * .5, r() * 6]); }
  }
  function cityMat() {
    const m = new THREE.MeshStandardMaterial({ roughness: .5, metalness: .1, envMapIntensity: .8 });
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vNo;varying float vI;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 sc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vO=position*sc;vNo=normal;vI=fract(instanceMatrix[3].x*.137+instanceMatrix[3].z*.071);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vNo;varying float vI;float hh(vec3 p){return fract(sin(dot(p,vec3(12.98,78.23,37.72)))*43758.54);}float win,on;')
        .replace('#include <color_fragment>', `#include <color_fragment>
 float u=abs(vNo.x)>.5?vO.z:vO.x;vec2 cs=vec2(vI>.55?1.6:2.4,3.3),c=vec2(u,vO.y)/cs,f=fract(c),aa=fwidth(c);win=0.;on=0.;
 if(abs(vNo.y)<.5){float gx=vI>.55?.06:.16,gy=vI>.55?.2:.26;vec2 a=smoothstep(vec2(gx,gy),vec2(gx,gy)+aa,f)*(1.-smoothstep(1.-vec2(gx,.12)-aa,1.-vec2(gx,.12),f));float far=smoothstep(.25,.9,max(aa.x,aa.y));win=mix(a.x*a.y,.6,far);
 float k=hh(vec3(floor(c),vI*91.)),fl=hh(vec3(floor(c.y),7.,vI*31.));on=mix(step(.68,k*.75+fl*.25),.3,far)*win;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.06,.07,.1),win);}`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(.75,.09,win);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=on*mix(vec3(1.5,.8,.36),vec3(1.2,.4,.75),step(.93,vI))*(.35+.65*hh(vec3(floor(c),3.)));'); };
    return m;
  }

  // ---------- office model
  try { window.createImageBitmap = undefined; } catch (e) { } // makes the loader use plain <img>, which the page's security rules allow
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), tl = new THREE.TextureLoader(), got = {};
  // Models travel as base64 in JSON: the artifact host refuses .glb files (error 415).
  const model = async name => {
    const r = await fetch(name); if (!r.ok) throw new Error(name + ': ' + r.status); const parts = [], rd = r.body.getReader();
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got[name] = (got[name] || 0) + value.length; onProgress(Object.values(got).reduce((a, b) => a + b, 0)); }
    const bin = atob(JSON.parse(await new Blob(parts).text()).glb), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return loader.parseAsync(u.buffer, ''); };
  const [office, people, lm] = await Promise.all([model('office.json'), model('people.json'), tl.loadAsync('light.webp')]);
  lm.flipY = false; lm.channel = 1; lm.colorSpace = THREE.NoColorSpace; lm.generateMipmaps = true; lm.anisotropy = 4;
  const screens = {}, aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const litPatch = caustic => s => { s.uniforms.uT = time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;uniform float uT;
float ca(vec2 p){float c=0.;vec2 q=p;for(int i=0;i<3;i++){float t=uT*(.55-.12*float(i));q=p+vec2(cos(t-q.x)+sin(t+q.y),sin(t-q.y)+cos(t+q.x));c+=pow(1.-abs(sin(q.x*1.3+t)*cos(q.y*1.2-t)),9.);}return c/3.;}`)
      .replace('#include <lights_fragment_maps>', `
 vec3 lmT=texture2D(lightMap,vLightMapUv).rgb;vec3 lmI=lmT*lmT*${LM_RANGE.toFixed(1)}*PI*lightMapIntensity;irradiance+=lmI;
 float occ=clamp(dot(lmI,vec3(.35))*1.15,.12,1.);radiance+=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness)*occ;`);
    if (caustic) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif(vW.y<-.1)totalEmissiveRadiance+=vec3(.3,.75,.75)*ca(vW.xz*3.+vW.y*2.)*.55;'); };
  const done = new Map(), glassMat = new THREE.MeshStandardMaterial({ color: 0xcfe8ea, roughness: .03, metalness: 0, transparent: true, opacity: .13, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false });
  office.scene.updateMatrixWorld(true); const palmParts = [];
  office.scene.traverse(o => { if (!o.isMesh) return;
    const n = o.material.name, root = o.name;
    if (/^xpalm/.test(root) || /^xpalm/.test(o.parent.name)) { palmParts.push(o); return; }
    const sc = /^(scr|board|tv|arc)/.exec(root); if (sc) { const id = root.split('__')[0]; (screens[id] ||= []).push(o); return; }
    if (n === 'glass') { o.material = glassMat; o.renderOrder = 2; return; }
    if (!done.has(n)) { const m = o.material; done.set(n, m); for (const t of [m.map, m.normalMap]) if (t) t.anisotropy = aniso;
      if (/^leaf/.test(n)) { m.side = THREE.DoubleSide; m.envMapIntensity = .75; m.emissive = new THREE.Color(.02, .035, .012); }
      else { m.lightMap = lm; m.lightMapIntensity = 1; m.onBeforeCompile = litPatch(n === 'pooltile'); m.customProgramCacheKey = () => 'lit' + (n === 'pooltile'); if (n === 'orange') m.side = THREE.DoubleSide; }
      if (m.emissiveIntensity > 1 || /glow|neon|poollight/.test(n)) m.emissiveIntensity *= { neonpink: .42, neoncyan: .4, lampglow: .3, poollight: .16, tvglow: .5, fridgeglow: .3 }[n] || 1; }
    o.material = done.get(n); o.castShadow = !/neon|glow|light/.test(n); o.receiveShadow = true; });
  { const t = done.get('pooltile').map.clone(); t.repeat.set(8.4, 4.2); t.needsUpdate = true; const m = new THREE.MeshStandardMaterial({ map: t, color: 0x9fe6ea, roughness: .4, envMapIntensity: .8 }); // floor of the pool
    m.onBeforeCompile = s => { litPatch(true)(s); s.fragmentShader = s.fragmentShader.replace(/vec3 lmT[\s\S]*?\*occ;/, 'iblIrradiance+=getIBLIrradiance(geometryNormal);'); }; m.customProgramCacheKey = () => 'poolfloor'; flat(10, 5, m, 23, -1.28, 23.5); }
  palmParts.forEach(o => o.removeFromParent()); scene.add(office.scene); if (touch) world.palmSpots = world.palmSpots.filter((_, i) => i % 5 < 2);
  for (const o of palmParts) { const im = new THREE.InstancedMesh(o.geometry, new THREE.MeshStandardMaterial({ map: o.material.map, color: o.material.color, roughness: .8, side: THREE.DoubleSide, envMapIntensity: .7 }), world.palmSpots.length), M = new THREE.Matrix4(); world.palmSpots.forEach(([x, z, s, a], i) => { M.compose(V(x, GROUND + .7, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), a), V(s, s, s)); im.setMatrixAt(i, M.multiply(o.matrix)); }); im.frustumCulled = false; scene.add(im); }

  // ---------- screens and signs drawn with 2D canvases
  const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.userData = { c }; return t; }, wallTex = (...a) => { const t = canvasTex(...a); t.flipY = false; return t; };
  const glowMat = (t, k) => new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(k, k, k) });
  const offMat = new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: .12, envMapIntensity: .8 });
  const deskTex = [0, 1, 2].map(v => wallTex(512, 300, (g, w, h) => { const r = mulberry(v + 3); g.fillStyle = ['#0e1524', '#f4f1ec', '#15101f'][v]; g.fillRect(0, 0, w, h); const c = ['#ff5a92', '#38c6c6', '#ffb35c', '#7f8cff'];
    if (v === 0) for (let i = 0; i < 17; i++) { let x = 24 + (i * 7 % 4) * 18; for (let j = 0; j < 4; j++) { const b = 20 + r() * 80; g.fillStyle = c[Math.floor(r() * 4)]; g.fillRect(x, 16 + i * 16, b, 7); x += b + 10; } }
    else { g.fillStyle = v === 1 ? '#2a1d3d' : '#231a33'; g.fillRect(0, 0, 90, h); for (let i = 0; i < 6; i++) { g.fillStyle = '#ffffff55'; g.fillRect(16, 24 + i * 30, 56, 8); } for (let i = 0; i < 9; i++) { g.fillStyle = c[i % 4]; const b = 30 + r() * 110; g.fillRect(120 + i * 41, 170 - b, 26, b); } for (let i = 0; i < 5; i++) { g.fillStyle = v === 1 ? '#d8d0dc' : '#3b2e52'; g.fillRect(120, 196 + i * 19, 200 + r() * 160, 9); } } }));
  const onMats = deskTex.map(t => glowMat(t, 1.15));
  const tv = glowMat(wallTex(768, 432, (g, w, h) => { const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#2b1a5e'); s.addColorStop(.55, '#ff5d8a'); s.addColorStop(.7, '#ffc06a'); g.fillStyle = s; g.fillRect(0, 0, w, h); g.fillStyle = '#ffe6a8'; g.beginPath(); g.arc(w / 2, h * .6, 70, 0, 7); g.fill(); g.fillStyle = '#1a1030'; g.fillRect(0, h * .72, w, h); g.strokeStyle = '#3ce0e6'; g.lineWidth = 3; for (let i = -9; i < 10; i++) { g.beginPath(); g.moveTo(w / 2 + i * 26, h * .72); g.lineTo(w / 2 + i * 150, h); g.stroke(); } for (let i = 0; i < 6; i++) { const y = h * .72 + i * i * 5; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } }), 1.3);
  const arc = glowMat(wallTex(256, 224, (g, w, h) => { g.fillStyle = '#0a0820'; g.fillRect(0, 0, w, h); const r = mulberry(2); for (let i = 0; i < 40; i++) { g.fillStyle = ['#ff5a92', '#3ce0e6', '#ffd45c'][i % 3]; g.fillRect(r() * w, r() * h * .75, 12, 8); } g.fillStyle = '#fff'; g.fillRect(w / 2 - 14, h - 26, 28, 8); }), 1.7);
  let board = wallTex(768, 400, () => { }), boardMat = glowMat(board, .95), board2 = wallTex(1024, 376, () => { }), board2Mat = glowMat(board2, .95), shown2 = '';
  for (const id in screens) for (const o of screens[id]) o.material = id === 'tv' ? tv : id === 'arc' ? arc : id === 'board' ? boardMat : id === 'board2' ? board2Mat : id === 'scrR' ? onMats[1] : offMat;
  const setDesk = (k, on) => { for (const o of screens['scr' + k] || []) o.material = on ? onMats[k % 3] : offMat; };
  function setBoard(rows, title) { const g = board.userData.c.getContext('2d'), w = 768, h = 400; g.fillStyle = '#170d22'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = 'italic 800 54px "Barlow Condensed",sans-serif'; g.fillText(title, 36, 74, 690); rows.forEach(([n, l, c], i) => { const x = 36 + i * 178; g.fillStyle = c; g.fillRect(x, 120, 158, 8); g.fillStyle = '#fff'; g.font = '700 130px "Barlow Condensed",sans-serif'; g.fillText(n, x, 262); g.font = '600 32px "Barlow Condensed",sans-serif'; g.fillStyle = '#d9cbe0'; g.fillText(l, x, 316); }); board.needsUpdate = true; }
  function setResearch(head, rows) { const k = JSON.stringify([head, rows]); if (k === shown2) return; shown2 = k; const g = board2.userData.c.getContext('2d'); g.textAlign = 'left'; g.fillStyle = '#0d1a1c'; g.fillRect(0, 0, 1024, 376); g.fillStyle = '#8dff5a'; g.font = 'italic 800 50px "Barlow Condensed",sans-serif'; g.fillText(head, 34, 62, 950);
    rows.forEach(([a, b], i) => { const y = 118 + i * 54; g.fillStyle = '#ffffff22'; g.fillRect(34, y - 38, 956, 2); g.fillStyle = '#fff'; g.font = '600 34px "Barlow Condensed",sans-serif'; g.textAlign = 'left'; g.fillText(a, 34, y, 560); g.fillStyle = '#ffb35c'; g.textAlign = 'right'; g.fillText(b, 990, y, 380); }); board2.needsUpdate = true; }
  setResearch('RESEARCH', []);
  const signs = new THREE.Group(); scene.add(signs);
  function neon(text, w, h, color, x, y, z, k = 3.2) {
    const t = canvasTex(1024, Math.round(1024 * h / w), (g, W, H) => { let f = H * .74; const parts = text.split(' '), two = text.length > 14 && parts.length > 1 && h / w > .33, half = Math.ceil(parts.length / 2), lines = two ? [parts.slice(0, half).join(' '), parts.slice(half).join(' ')] : [text]; if (two) f = H * .46; const wide = () => Math.max(...lines.map(l => g.measureText(l).width)), stroke = () => lines.forEach((l, i) => g.strokeText(l, W / 2, H * (two ? .27 + i * .46 : .5))); const font = () => g.font = `italic 700 ${f}px "Barlow Condensed","Arial Narrow",sans-serif`; font(); while (wide() > W * .9) { f *= .94; font(); } g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.shadowColor = color; g.strokeStyle = color; g.shadowBlur = 46; g.lineWidth = 9; stroke(); g.shadowBlur = 18; stroke(); g.shadowBlur = 0; g.strokeStyle = '#fff6fb'; g.lineWidth = 3.4; stroke(); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(k, k, k), side: THREE.DoubleSide, fog: false })); m.position.set(x, y, z); m.renderOrder = 4; signs.add(m); }
  function setSigns(title, depts, zones, colors) { for (const o of [...signs.children]) { o.material.map.dispose(); o.material.dispose(); o.geometry.dispose(); o.removeFromParent(); } depts.forEach((d, i) => neon(d, 3.5, .8, colors[i], zones[i][0] + 3, 2.36, zones[i][1] - .02)); neon(title, 2.95, 1.16, '#ff4d95', 21.95, 2.22, .07); neon('Stor sampel', 2.6, .75, '#19d3c5', 39.4, 2.75, .1, 2.6); neon('Pantri', 2.2, .75, '#ffb35c', 27.5, 2.45, .06, 2.6); }

  // name plates standing on the back wall of each room
  const plates = new THREE.Group(); scene.add(plates); let plated = '';
  function setRooms(list) { const k = JSON.stringify(list); if (k === plated) return; plated = k; for (const o of [...plates.children]) { o.material.map.dispose(); o.material.dispose(); o.removeFromParent(); }
    for (const r of list) { const t = canvasTex(512, 104, (g, w, h) => { g.fillStyle = '#1b0f26'; g.fillRect(0, 0, w, h); g.fillStyle = r.color; g.fillRect(0, 0, 12, h); g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.font = '700 62px "Barlow Condensed",sans-serif'; g.fillText(r.name, 30, h / 2 + 3, 210); const n = Math.min(210, g.measureText(r.name).width); g.fillStyle = '#ffc9a8'; g.font = '600 40px "Barlow Condensed",sans-serif'; g.fillText(r.app, 48 + n, h / 2 + 5, w - 62 - n); });
      const m = new THREE.Mesh(plateGeo, new THREE.MeshBasicMaterial({ map: t })); m.position.set(r.x, 1.7, r.z + .02); plates.add(m); } }
  const plateGeo = new THREE.PlaneGeometry(1.7, .345);

  // ---------- staff bodies
  const models = {}; for (const m of people.scene.children) models[m.name] = m;
  const strip = n => n.replace(/_\d+$/, '');
  const extras = { cap: capGeo(), specs: specsGeo() };
  function makePerson(model, look) {
    const o = clone(models[model]), P = { o, bones: {}, rest: {}, cur: {}, t: Math.random() * 20, phase: Math.random() * 6, yaw: 0, hipY: 0, model };
    o.traverse(m => { if (m.isBone) P.bones[strip(m.name)] = m; });
    o.position.set(0, 0, 0); o.updateMatrixWorld(true);
    for (const k in P.bones) { const b = P.bones[k]; P.rest[k] = b.quaternion.clone(); P.cur[k] = b.quaternion.clone(); }
    P.hip0 = P.bones.Hips.position.clone();
    o.traverse(m => { if (!m.isSkinnedMesh) return; m.frustumCulled = false; m.castShadow = !/lash|brow|eyes/.test(m.name); m.receiveShadow = true; const n = m.material.name, k = m.material = m.material.clone(); k.envMapIntensity = .85; if (k.map) k.map.anisotropy = 4;
      if (n === 'hair') { k.side = THREE.DoubleSide; k.alphaToCoverage = true; k.transparent = false; } if (n === 'skin') { k.roughness = .5; k.envMapIntensity = .75; }
      m.userData.kind = n; if (/brow|lash|eyes/.test(n)) { k.transparent = true; k.depthWrite = n === 'eyes'; m.renderOrder = 3; } });
    if (/^topi/.test(model)) P.bones.Head.add(P.cap = new THREE.Mesh(extras.cap, new THREE.MeshStandardMaterial({ roughness: .8, side: THREE.DoubleSide })));
    if (/^cermin/.test(model)) P.bones.Head.add(new THREE.Mesh(extras.specs, new THREE.MeshStandardMaterial({ color: 0x121014, roughness: .25 })));
    // props sit on the head bone: undo the bone's own tilt so they stay level at rest
    for (const c of P.bones.Head.children) if (c.isMesh) { P.bones.Head.getWorldQuaternion(c.quaternion).invert(); const e = eyeOf(o), hp = P.bones.Head.getWorldPosition(V(0, 0, 0)); c.position.copy(e.sub(hp)).applyQuaternion(c.quaternion); }
    P.small = []; o.traverse(m => { if (m.isSkinnedMesh && /brow|lash|eyes/.test(m.userData.kind)) P.small.push(m); }); paint(P, look); scene.add(o); return P;
  }
  function eyeOf(o) { let e = null; o.traverse(m => { if (m.isSkinnedMesh && m.userData.kind === 'eyes') { m.geometry.computeBoundingBox(); e = m.geometry.boundingBox.getCenter(V(0, 0, 0)).applyMatrix4(m.matrixWorld); if (m.geometry.boundingBox.max.y < 1.2) { const v = V(0, 0, 0); m.computeBoundingBox(); e = m.boundingBox.getCenter(v).applyMatrix4(m.matrixWorld); } } }); return e || V(0, 1.6, .1); }
  function paint(P, hexc) { const c = new THREE.Color(hexc), hsl = c.getHSL({}); P.o.traverse(m => { const n = m.userData.kind; if (n === 'tint') m.material.color.copy(c); else if (n === 'light') m.material.color.setHSL(hsl.h, hsl.s * .5, Math.min(.86, hsl.l + .3)); else if (n === 'dark') m.material.color.setHSL(hsl.h, hsl.s * .35, .16);
    else if (n === 'top') { const u = { value: c.clone() }; m.material.onBeforeCompile = s => { s.uniforms.uC = u; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vY;').replace('#include <skinning_vertex>', 'vec4 rp=bindMatrix*vec4(transformed,1.);vY=rp.y;\n#include <skinning_vertex>'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vY;uniform vec3 uC;').replace('#include <map_fragment>', '#include <map_fragment>\nfloat br=dot(diffuseColor.rgb,vec3(.33)),sat=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))-min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b));diffuseColor.rgb=mix(diffuseColor.rgb,uC*min(br*1.5,1.),smoothstep(.16,.3,br)*smoothstep(.16,.08,sat));'); }; m.material.customProgramCacheKey = () => 'top'; m.material.needsUpdate = true; } }); if (P.cap) P.cap.material.color.copy(c).multiplyScalar(.8); }
  const removePerson = P => { P.o.removeFromParent(); P.o.traverse(m => m.isSkinnedMesh && m.material.dispose()); };

  // Poses are directions each limb points in, in the body's own space (z is forward). aim() turns a bone to match.
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion(), va = V(0, 0, 0), vb = V(0, 0, 0), Y = V(0, 1, 0);
  const order = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'];
  const parent = { Spine: 'Hips', Spine1: 'Spine', Spine2: 'Spine1', Neck: 'Spine2', Head: 'Neck', LeftShoulder: 'Spine2', RightShoulder: 'Spine2', LeftArm: 'LeftShoulder', RightArm: 'RightShoulder', LeftForeArm: 'LeftArm', RightForeArm: 'RightArm', LeftHand: 'LeftForeArm', RightHand: 'RightForeArm', LeftUpLeg: 'Hips', RightUpLeg: 'Hips', LeftLeg: 'LeftUpLeg', RightLeg: 'RightUpLeg', LeftFoot: 'LeftLeg', RightFoot: 'RightLeg' };
  function animate(P, pose, dt, speed, seat) {
    if (P.seen && !P.free) { if (!visible(P)) { P.t += dt; P.skip = 1; return; } if (P.d > 30 && !P.skip) { P.skip = 1; P.owe = (P.owe || 0) + dt; return; } dt += P.owe || 0; P.owe = 0; P.skip = 0; } P.seen = 1;
    P.t += dt; const t = P.t, d = {}, turn = {}; let hip = 0, sway = 0, lean = 0, pitch = 0; const br = Math.sin(t * 1.5) * .012, S = (n, x, y, z) => { d['Left' + n] = [x, y, z]; d['Right' + n] = [-x, y, z]; };
    if (pose === 'walk') {
      P.phase += dt * speed / 1.45 * 6.283; const run = Math.min(1, Math.max(0, (speed - 2) / 2)), A = .42 + run * .3; hip = -.03 - .02 * Math.cos(P.phase * 2) - run * .03; sway = Math.sin(P.phase) * .02; pitch = .04 + run * .16;
      for (const [n, s, o] of [['Left', 1, 0], ['Right', -1, Math.PI]]) { const f = P.phase + o, th = A * Math.cos(f) + .06, k = .1 + (.95 + run * .6) * Math.pow(Math.max(0, -Math.sin(f + .25)), 1.5), sh = th - k, heel = .55 * Math.pow(Math.max(0, -Math.cos(f)), 2) - .3 * Math.pow(Math.max(0, Math.cos(f)), 4), ar = -(.34 + run * .4) * Math.cos(f), el = .28 + run * 1.1 + .15 * Math.max(0, -Math.cos(f));
        d[n + 'UpLeg'] = [s * .035, -Math.cos(th), Math.sin(th)]; d[n + 'Leg'] = [s * -.01, -Math.cos(sh), Math.sin(sh)]; const fa = -.42 - heel + Math.min(0, sh) * .35; d[n + 'Foot'] = [s * .08, Math.sin(fa), Math.cos(fa)]; d[n + 'Arm'] = [s * .17, -Math.cos(ar), Math.sin(ar)]; d[n + 'ForeArm'] = [s * .04, -Math.cos(ar + el), Math.sin(ar + el)]; }
      turn.Spine1 = -.07 * Math.cos(P.phase); turn.Hips = .06 * Math.cos(P.phase);
    } else if (pose === 'sit' || pose === 'type') {
      hip = seat + .1 - P.hip0.y; S('UpLeg', .13, -.12, 1); S('Leg', .03, -1, pose === 'type' ? -.1 : .12); S('Foot', .1, -.42, .95); lean = pose === 'type' ? .05 : -.1;
      if (pose === 'type') { S('Arm', .2, -.86, .48); S('ForeArm', -.16, .06 + Math.sin(t * 11) * .012, 1); d.RightForeArm = [.12, .06 + Math.sin(t * 13 + 1) * .014, 1]; S('Hand', -.05, -.12 + Math.sin(t * 17) * .06, 1); } else { S('Arm', .22, -.95, .16); S('ForeArm', -.24, -.42, .9); S('Hand', -.2, -.3, .9); }
      if (seat > .6) { S('UpLeg', .14, -.42, .95); S('Leg', .03, -1, -.12); }
      turn.Head = Math.sin(t * .37 + P.phase) * (pose === 'type' ? .16 : .5);
    } else if (pose === 'floor') { hip = .13 - P.hip0.y; S('UpLeg', .72, .02, .7); S('Leg', -.86, -.1, .06); S('Foot', -.7, -.3, .5); S('Arm', .24, -.92, .3); S('ForeArm', -.1, -.35, .92); S('Hand', -.1, -.3, .9);
    } else if (pose === 'swim') { hip = -.38 - P.hip0.y + Math.sin(t * 1.6) * .04; const w = Math.sin(t * 1.9) * .4; S('Arm', .85, -.12, .3 + w * .5); S('ForeArm', .5, .02, .75 + w); const k = Math.sin(t * 3) * .4; d.LeftUpLeg = [.08, -1, k]; d.RightUpLeg = [-.08, -1, -k]; d.LeftLeg = [.05, -1, k - .4]; d.RightLeg = [-.05, -1, -k - .4]; S('Foot', 0, -.9, .3); turn.Head = Math.sin(t * .5) * .5;
    } else { const w = Math.sin(t * .45 + P.phase); sway = w * .022; hip = -.012 + br * .3; d.LeftUpLeg = [.06 + w * .02, -1, .015]; d.RightUpLeg = [-.06 + w * .02, -1, .03]; S('Leg', .015, -1, -.05); S('Foot', .16, -.42, .9);
      if (pose === 'play') { S('Arm', .2, -.85, .45); S('ForeArm', -.05 + Math.sin(t * 6) * .04, .02, 1); lean = .08; } else if (pose === 'fold') { S('Arm', .26, -.9, .3); d.LeftForeArm = [-.86, .16, .5]; d.RightForeArm = [.86, .1, .55]; } else { S('Arm', .15, -1, .02); S('ForeArm', .06, -.97, .2); }
      turn.Head = Math.sin(t * .4 + P.phase) * .35; }
    const cz = Math.sin(pitch + lean + br); d.Spine = [0, 1, cz * .5 - .02]; d.Spine1 = [0, 1, cz * .8 + .02]; d.Spine2 = [0, 1, cz + .02]; d.Neck = [0, 1, .28 + cz * .4]; d.Head = [0, 1, .06 + (pose === 'type' ? .1 : 0)];
    const k = 1 - Math.exp(-dt * (pose === 'walk' ? 18 : 7)), W = P.w ||= {};
    for (const n of order) { const b = P.bones[n]; if (!b) continue; const pq = parent[n] ? W[parent[n]] : null; W[n] ||= new THREE.Quaternion();
      qa.copy(P.rest[n]); if (pq) qa.premultiply(pq); if (d[n]) { va.set(0, 1, 0).applyQuaternion(qa); qb.setFromUnitVectors(va, vb.set(d[n][0], d[n][1], d[n][2]).normalize()); qa.premultiply(qb); }
      if (turn[n]) qa.premultiply(qb.setFromAxisAngle(Y, turn[n])); qc.copy(qa); if (pq) qc.premultiply(qb.copy(pq).invert()); P.cur[n].slerp(qc, k); b.quaternion.copy(P.cur[n]); W[n].copy(P.cur[n]); if (pq) W[n].premultiply(pq); }
    P.hipY += (hip - P.hipY) * k; P.bones.Hips.position.set(P.hip0.x + sway, P.hip0.y + P.hipY, P.hip0.z);
  }
  const fr = new THREE.Frustum(), fm = new THREE.Matrix4(), ball = new THREE.Sphere(V(0, 0, 0), 2.2); let fAt = -1;
  function visible(P) {
    if (fAt !== frame) { fAt = frame; camera.updateMatrixWorld(); fr.setFromProjectionMatrix(fm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); }
    ball.center.set(P.o.position.x, 1, P.o.position.z); const on = fr.intersectsSphere(ball), d = camera.position.distanceTo(ball.center); if (P.o.visible !== on) P.o.visible = on;
    const near = d < 16; if (P.near !== near) { P.near = near; P.small.forEach(m => m.visible = near); } P.d = d; return on; }
  function place(P, x, z, yaw, dt) { P.o.position.set(x, 0, z); let a = yaw - P.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); P.yaw += a * (1 - Math.exp(-dt * 9)); P.o.rotation.y = P.yaw; }

  // ---------- picture: bloom, film tone, grade
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: touch ? 2 : 4 }), composer = new EffectComposer(renderer, rt); composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .34, .75, 1.15); composer.addPass(bloom);
  const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uE: { value: 1.02 }, uA: { value: 1 } }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 vUv;uniform sampler2D tDiffuse;uniform float uE,uA;
vec3 aces(vec3 v){v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081);return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.);}
void main(){vec3 c=texture2D(tDiffuse,vUv).rgb*uE;vec2 q=(vUv-.5)*vec2(min(uA,1.25),1.);c*=1.-dot(q,q)*.55;c=aces(c*1.25);float l=dot(c,vec3(.25,.6,.15));c=mix(vec3(l),c,1.14);c=mix(c,c*c*(3.-2.*c),.22);c+=vec3(.012,.002,.018)*(1.-l)*(1.-l);
c=mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c));c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.23)))*43758.5)-.5)/255.;gl_FragColor=vec4(c,1.);}` });
  composer.addPass(grade);
  // Quality steps. The page starts gently, climbs while the computer keeps up and steps down as soon as it does not.
  const TIERS = [{ dpr: .8, shadow: 1024, every: 6 }, { dpr: 1, shadow: 1024, every: 4 }, { dpr: 1.25, shadow: 2048, every: 3, bloom: 1 }, { dpr: 1.6, shadow: 4096, every: 2, bloom: 1 }];
  let tier = 1, W0 = 1, H0 = 1, cap = TIERS.length - 1; try { tier = Math.min(cap, Math.max(0, +(localStorage.getItem('office-mutu') ?? (touch ? 1 : 2)))); } catch (e) { tier = touch ? 1 : 2; } if (touch) cap = 2; tier = Math.min(tier, cap);
  const dprs = () => Math.min(devicePixelRatio || 1, TIERS[tier].dpr);
  function size(w, h) { W0 = w; H0 = h; camera.aspect = w / h; camera.fov = w < h ? 52 : 38; camera.updateProjectionMatrix(); renderer.setPixelRatio(dprs()); renderer.setSize(w, h, false); composer.setPixelRatio(dprs()); composer.setSize(w, h); bloom.setSize(w * dprs() / 2, h * dprs() / 2); grade.uniforms.uA.value = w / h; }
  function setTier(t) { tier = t; const q = TIERS[t]; bloom.enabled = !!q.bloom; if (sun.shadow.mapSize.x !== q.shadow) { sun.shadow.mapSize.set(q.shadow, q.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; } renderer.shadowMap.needsUpdate = true; size(W0, H0); }
  setTier(tier); let frame = 0, sum = 0, seen = 0, good = 0, warm = 0;
  const keep = () => { try { localStorage.setItem('office-mutu', tier); } catch (e) { } };
  function pace(dt) { // dt is the real time since the last picture
    if (document.hidden || dt > .4) { sum = seen = 0; return; } if (warm < 40) { warm++; return; } sum += dt; if (++seen < 40) return; const ms = sum / seen * 1000; sum = seen = 0;
    if (ms > 24 && tier > 0) { cap = Math.max(0, tier - 1); setTier(tier - 1); good = 0; warm = 20; keep(); } else if (ms < 17.6 && tier < cap && ++good > 5) { good = 0; setTier(tier + 1); warm = 20; keep(); } }
  office.scene.traverse(o => { o.matrixAutoUpdate = false; });
  function render(dt) { time.value += dt; world.traffic(dt); renderer.info.reset(); if (frame++ % TIERS[tier].every === 0) renderer.shadowMap.needsUpdate = true; composer.render(dt); pace(dt); }
  const ready = () => renderer.compileAsync ? Promise.race([renderer.compileAsync(scene, camera), new Promise(ok => setTimeout(ok, 6000))]).catch(() => { }) : null; // build the shaders behind the splash, not during the first turn
  renderer.info.autoReset = false; const pv = V(0, 0, 0); const project = (x, y, z) => { pv.set(x, y, z); const near = pv.distanceTo(camera.position); pv.project(camera); return [(pv.x + 1) / 2 * W0, (1 - pv.y) / 2 * H0, near, pv.z < 1]; };
  return { THREE, renderer, scene, camera, size, render, project, setSigns, setBoard, setResearch, setRooms, setDesk, ready, tiers: TIERS.length, makePerson, removePerson, paint, animate, place, models: Object.keys(models), info: () => ({ tier, ...renderer.info.render }), setTier };
}
const world = {};
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function noiseNormals(n) {
  const h = new Float32Array(n * n), r = mulberry(5), waves = Array.from({ length: 46 }, () => { const a = r() * 6.283, f = 1 + Math.floor(r() ** 1.6 * 15); return [Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f), r() * 6.283, 1 / (1.5 + f)]; });
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0; for (const [u, v, p, a] of waves) s += a * Math.sin((u * x + v * y) / n * 6.283 + p); h[y * n + x] = s; }
  const d = new Uint8Array(n * n * 4), at = (x, y) => h[((y + n) % n) * n + (x + n) % n]; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = V(-(at(x + 1, y) - at(x - 1, y)) * 3, -(at(x, y + 1) - at(x, y - 1)) * 3, 1).normalize(), i = (y * n + x) * 4; d[i] = a.x * 127 + 128; d[i + 1] = a.y * 127 + 128; d[i + 2] = a.z * 127 + 128; d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
function join(list) { const p = [], n = [], ix = []; for (const g of list) { const o = p.length / 3, a = g.attributes.position.array, b = g.attributes.normal.array; for (const v of a) p.push(v); for (const v of b) n.push(v); if (g.index) for (const i of g.index.array) ix.push(i + o); else for (let i = 0; i < a.length / 3; i++) ix.push(i + o); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix); return g; }
// Both props are measured from the point between the eyes.
function capGeo() { const d = new THREE.SphereGeometry(1, 28, 12, 0, 6.2832, 0, 1.6); d.scale(.094, .104, .112); d.translate(0, .052, -.077); const b = new THREE.CylinderGeometry(.088, .092, .007, 24, 1, false, -1.35, 2.7); b.scale(1, 1, 1.25); b.rotateX(.16); b.translate(0, .05, .012); return join([d, b]); }
function specsGeo() { const l = [-1, 1].map(s => { const g = new THREE.TorusGeometry(.0245, .0022, 6, 24); g.scale(1.08, .86, 1); g.translate(s * .0325, -.002, .03); return g; }), b = new THREE.CylinderGeometry(.0018, .0018, .018, 6); b.rotateZ(Math.PI / 2); b.translate(0, .002, .031); const arms = [-1, 1].map(s => { const g = new THREE.BoxGeometry(.0025, .004, .1); g.translate(s * .07, .002, -.02); return g; }), j = [-1, 1].map(s => { const g = new THREE.BoxGeometry(.014, .004, .003); g.translate(s * .064, .002, .03); return g; }); return join([...l, b, ...arms, ...j]); }
