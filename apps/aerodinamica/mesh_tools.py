import bpy
from mathutils import Vector
from pathlib import Path
from math import sin, cos, sqrt
from mathutils.bvhtree import BVHTree
ops=bpy.ops
def clear():
    ops.object.select_all(action='SELECT')
    ops.object.delete()
def oval(center,radius,axis=None):
    ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=16,location=center)
    obj=bpy.context.object
    obj.scale=radius
    if axis:
        obj.rotation_euler=Vector(axis).to_track_quat('Z','Y').to_euler()
    return obj
def muscle(a,b,r,width=1,extension=0.65):
    d=Vector(b)-Vector(a)
    return oval(Vector(a)+d/2,(r,r*width,d.length/2+r*extension),d)
def shade_cavities(obj):
    # Bake short-range geometric occlusion into one vertex attribute.
    mesh = obj.data
    tree = BVHTree.FromPolygons([v.co for v in mesh.vertices], [p.vertices[:] for p in mesh.polygons])
    colors = mesh.color_attributes.new(name="Occlusion", type="FLOAT_COLOR", domain="POINT")
    samples = []
    for i in range(24):
        r = sqrt((i+.5)/24)
        samples.append(Vector((r*cos(2.4*i),r*sin(2.4*i),sqrt(1-r*r))))
    for v in mesh.vertices:
        rot = v.normal.to_track_quat('Z','Y')
        origin = v.co + .002*v.normal
        occluded = 0
        for d in samples:
            hit = tree.ray_cast(origin,rot@d,.38)[3]
            if hit is not None:
                occluded += 1-hit/.38
        shade = max(.18,1-1.36*occluded/len(samples))
        colors.data[v.index].color=(shade,shade,shade,1)

def sculpt(name,step,detail=None):
    ops.object.select_all(action='SELECT')
    ops.object.join()
    ops.object.transform_apply(location=True,rotation=True,scale=True)
    obj=bpy.context.object
    obj.data.remesh_voxel_size=step
    ops.object.voxel_remesh()
    smooth=obj.modifiers.new('Blend','SMOOTH')
    smooth.iterations=18 if name=="carpincho" else 6
    smooth.factor=.85
    ops.object.modifier_apply(modifier=smooth.name)
    if detail:
        detail(obj.data)
    dec=obj.modifiers.new('Topology','DECIMATE')
    target=22000 if name=="carpincho" else 30000
    dec.ratio=min(1,target/len(obj.data.polygons))
    ops.object.modifier_apply(modifier=dec.name)
    obj.data.validate()
    obj.data.update()
    ops.object.shade_smooth()
    shade_cavities(obj)
    ops.export_scene.gltf(filepath=str(Path(__file__).with_name(name+'.glb')),export_apply=True,export_vertex_color='ACTIVE',export_materials='NONE')
