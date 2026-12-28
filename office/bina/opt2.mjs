import {createRequire} from 'module';const R=createRequire('/home/claude/src/gt/');
const {NodeIO}=await import(R.resolve('@gltf-transform/core'));const F=await import(R.resolve('@gltf-transform/functions'));const X=await import(R.resolve('@gltf-transform/extensions'));const {MeshoptEncoder}=await import(R.resolve('meshoptimizer'));const sharp=R('sharp');await MeshoptEncoder.ready;
const io=new NodeIO().registerExtensions(X.ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder});const d=await io.read('office_raw.glb');
await d.transform(F.dedup(),F.weld());
let v=0,t=0;for(const m of d.getRoot().listMeshes())for(const p of m.listPrimitives()){v+=p.getAttribute('POSITION').getCount();t+=p.getIndices().getCount()/3}
console.log('verts',v,'tris',t,'meshes',d.getRoot().listMeshes().length);console.log(d.getRoot().listMaterials().map(m=>m.getName()+(m.getBaseColorTexture()?'*':'')+':'+m.getBaseColorFactor().slice(0,3).map(x=>x.toFixed(2))).join(' '));
await d.transform(F.textureCompress({encoder:sharp,targetFormat:'webp',quality:80}),F.prune({keepAttributes:true}),F.reorder({encoder:MeshoptEncoder}),F.quantize({quantizeTexcoord:14,quantizePosition:16,quantizeNormal:10}));
d.createExtension(X.EXTMeshoptCompression).setRequired(true).setEncoderOptions({method:X.EXTMeshoptCompression.EncoderMethod.FILTER});await io.write('office.glb',d);
