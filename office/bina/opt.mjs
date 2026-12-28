import {createRequire} from 'module';const R=createRequire('/home/claude/src/gt/');
const {NodeIO}=await import(R.resolve('@gltf-transform/core'));const F=await import(R.resolve('@gltf-transform/functions'));const X=await import(R.resolve('@gltf-transform/extensions'));const {MeshoptSimplifier,MeshoptEncoder}=await import(R.resolve('meshoptimizer'));const sharp=R('sharp');
const io=new NodeIO().registerExtensions(X.ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder});await MeshoptEncoder.ready;await MeshoptSimplifier.ready;
const d=await io.read('people_raw.glb');await d.transform(F.weld(),F.dedup());
const T={skin:5200,eyes:500,brow:200,lash:368,hair:3200,shoes:900,top:4200,plain:4200,tint:6500,dark:4200,light:6500};let sum=0;
for(const m of d.getRoot().listMeshes()){const k=m.getName().split('_')[1],p=m.listPrimitives()[0],n=p.getIndices().getCount()/3;if(n>T[k])F.simplifyPrimitive(p,{simplifier:MeshoptSimplifier,ratio:T[k]/n,error:.006,lockBorder:false});sum+=p.getIndices().getCount()/3}
console.log('tris',sum);
await d.transform(F.textureCompress({encoder:sharp,targetFormat:'webp',quality:82}),F.prune(),F.meshopt({encoder:MeshoptEncoder,level:'medium'}));
await io.write('people.glb',d);
