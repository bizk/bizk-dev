import bpy
from mathutils import Vector
from pathlib import Path
ops=bpy.ops
ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine="CYCLES"
sc.cycles.samples=7
sc.view_settings.look="AgX - Medium High Contrast"
sc.cycles.max_bounces=3
sc.cycles.use_denoising=True
sc.render.resolution_x=1080
sc.render.resolution_y=900
sc.render.resolution_percentage=100
sc.world=bpy.data.worlds.new('White')
sc.world.color=(.08,.09,.12)
def mat(name,c):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*c,1)
    m.roughness=.64
    return m
clay=mat('Clay',(.17,.238,.326))
ops.mesh.primitive_plane_add(size=200,location=(0,0,-.007))
floor=bpy.context.object
floor.data.materials.append(mat('Studio',(.82,.86,.92)))
def aim(o,t):
    o.rotation_euler=(t-o.location).to_track_quat('-Z','Y').to_euler()
for pos,power,size in [((-4,-4,6),970,2.5),((3,2,4),730,2),((3,-5,2),70,3)]:
    ops.object.light_add(type='AREA', location=pos)
    l=bpy.context.object
    aim(l,Vector((0,0,1)))
    l.data.energy=power
    l.data.shape='DISK'
    l.data.size=size
ops.object.camera_add()
cam=sc.camera=bpy.context.object
cam.data.type='ORTHO'
for name,pos,scale in [('ruca',(-2.65,-8,1.5),4.22)]:
    ops.import_scene.gltf(filepath=str(Path.cwd()/(name+'.glb')))
    obj=next(o for o in bpy.context.selected_objects if o.type=='MESH')
    obj.data.materials.clear()
    obj.data.materials.append(clay)
    vs=[obj.matrix_world@v.co for v in obj.data.vertices]
    obj.location.z-=min(p.z for p in vs)
    t=sum((Vector(v) for v in obj.bound_box),Vector())/8
    t=obj.matrix_world@t
    cam.location=t+Vector(pos)
    aim(cam,t)
    cam.data.ortho_scale=scale
    sc.render.filepath=str(Path.cwd()/'renders'/(name+'.png'))
    ops.render.render(write_still=True)
    bpy.data.objects.remove(obj,do_unlink=True)
