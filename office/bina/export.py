import bpy
D='/home/claude/build/';bpy.ops.wm.open_mainfile(filepath=D+'lit.blend')
O=bpy.data.objects['lit']
for o in bpy.data.objects:
    if o.type=='MESH' and o.name!='lit':
        for u in list(o.data.uv_layers)[1:]: o.data.uv_layers.remove(u)
bpy.ops.export_scene.gltf(filepath=D+'office_raw.glb',export_format='GLB',export_yup=True,export_image_format='AUTO',export_animations=False,export_apply=True,export_attributes=False,export_tangents=False)
