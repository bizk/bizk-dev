"""Generate Ruca with blender -b -t 4 -P dogs.py."""
import sys
import bpy
from math import sin,cos,pi,exp
from pathlib import Path
from mathutils import Vector, Euler
sys.path.insert(0, str(Path(__file__).parent))
from mesh_tools import clear, oval, muscle, sculpt


def head(origin, rotation):
    # Local muzzle points along -Y. Rotate every facial feature with the skull.
    frame = Euler(rotation).to_matrix()
    def face(p, radii, axis=(0, 0, 1)):
        ob = oval(Vector(origin) + frame @ Vector(p), radii, axis)
        ob.rotation_euler = (frame @ ob.rotation_euler.to_matrix()).to_euler()
    width = .33
    jaw = .17
    face((0, 0, .025), (width,.37,.372))
    face((0,-.12,-.09), (width*.93,.32,.293))
    face((0,-.36,-.099), (jaw,.175,.339), (0,-1,-.17))
    face((0,-.421,-.309), (jaw*.89,.258,.093))
    face((0,-.68,-.118), (jaw*.64,.086,.085))
    for s in [-1,1]:
        face((s*jaw*.47,-.554,-.207), (jaw*.628,.166,.11))
        face((s*.068,-.751,-.129), (.047,.03,.038))
        face((width*s*.538,-.322,.06), (.067,.048,.04))
        face((width*s*.545,-.273,.135), (.066,.073,.121), (s, .37, -.24))
        face((s*.19,-.241,-.017),(.122,.108,.121))
        face((width*s*.815,-.067,-.064), (.113,.203,.205))
        face((s*.116,-.23,.175),(.069,.089,.121),(s*.38,.54,1))
        face((s*.137,-.398,-.169),(.058,.151,.113))
        # Horizontal cross-sections narrow from the folded ear root to the tip.
        ear = [(.262,-.045,.362,.048,.067),(.337,-.064,.326,.122,.137),
               (.438,-.083,.231,.174,.144),(.441,-.097,.158,.146,.096),
               (.412,-.134,.038,.112,.075),(.397,-.17,-.086,.079,.058),
               (.385,-.191,-.174,.033,.034)]
        vertices, faces = [], []
        for j,(x,y,z,a,b) in enumerate(ear):
            for k in range(20):
                t=2*pi*k/20
                px=x+a*cos(t)-.026
                py=y+b*sin(t)-.039+.04*cos(t)+.022*cos(3*t)*sin(j*.51)
                vertices.append(Vector(origin)+frame@Vector((s*px,py,z)))
                if j:
                    m=j*20+k
                    n=j*20+(k+1)%20
                    faces.append((m,n,n-20,m-20))
        faces.extend([tuple(range(20)),tuple(reversed(range(120,140)))])
        mesh=bpy.data.meshes.new('Ear')
        mesh.from_pydata(vertices,[],faces if s>0 else [f[::-1] for f in faces])
        bpy.context.collection.objects.link(bpy.data.objects.new('Ear',mesh))


def chain(nodes):
    curve=bpy.data.curves.new('Tapered limb','CURVE')
    curve.dimensions='3D'
    curve.bevel_depth=1
    curve.bevel_resolution=4
    curve.use_fill_caps=True
    line=curve.splines.new('BEZIER')
    line.bezier_points.add(len(nodes)-1)
    for ctrl,(p,r) in zip(line.bezier_points,nodes):
        ctrl.co=p
        ctrl.handle_left_type=ctrl.handle_right_type='AUTO'
        ctrl.radius=r
    obj=bpy.data.objects.new('Limb',curve)
    bpy.context.collection.objects.link(obj)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active=obj
    bpy.ops.object.convert(target='MESH')
    for a,r in [nodes[0],nodes[-1]]:
        oval(a,(r,r,r))


def paw(p, direction=(0,-1,0)):
    d=Vector(direction).normalized()
    side=Vector((1,0,0)) if abs(d.x)<.7 else Vector((0,1,0))
    p=Vector(p)
    muscle(p,p+d*.132,.089,1.2,1)
    for i in [-1.5,-.5,.5,1.5]:
        start=p+d*.119+side*i*.063+Vector((0,0,-.023))
        muscle(start,start+d*(.158-.027*abs(i)),.039,1.22,1)


# Ruca: seated with the hindquarters resting to one side.
clear()
oval((-.104,.41,.483),(.5,.573,.462))
muscle((-.09,.38,.641),(0,-.056,1.578),.427,1.09,1)
oval((0,-.053,1.448),(.418,.48,.634))
muscle((0,-.044,1.73),(0,-.269,2.534),.278,1.09,1)
muscle((0,-.113,1.608),(0,-.127,2.183),.321,1.084,1)
for side in [-1,1]:
    muscle((side*.214,-.25,2.31),(side*.313,-.133,1.606),.083,1.13,1)
    muscle((side*.083,-.42,1.592),(side*.28,-.259,1.833),.102)
    muscle((side*.066,-.398,1.234),(side*.239,-.316,1.636),.113,1,1)
origin=(0,-.371,2.665)
rotation=(.03,.015,-.052)
head(origin,rotation)
for s in [-1,1]:
    muscle((s*.314,-.074,1.718),(s*.324,-.19,1.018),.161,1.28,1)
    chain([((s*.329,-.19,1.075),.115),((s*.326,-.323,.746),.089),
           ((s*.345,-.455,.216),.071),((s*.353,-.51,.099),.078)])
    paw((s*.353,-.52,.098))
    knee=(.49*s-.13,-.111,.405)
    muscle((s*.267-.086,.445,.515),knee,.224,1.11,1)
    x=-.921 if s<0 else .193
    chain([(knee,.144),((x,.016,.152),.086),((x,-.335,.092),.068)])
    paw((x,-.335,.092),(-.26,-1,0))
chain([((-.31,.673,.483),.085),((-.731,.765,.232),.072),
       ((-1.051,.589,.113),.06),((-1.182,.272,.098),.047),((-1.101,.018,.095),.023)])

def features(mesh):
    frame=Euler(rotation).to_matrix()
    inverse=frame.transposed()
    for v in mesh.vertices:
        if v.co.z < 2.16:
            continue
        q=inverse@(v.co-Vector(origin))
        if q.y>-.25:
            continue
        x,y,z=abs(q.x),q.y,q.z
        # Incise the eyelids, nose and lower lip along the local muzzle axis.
        eye=((x-.181)/.064)**2+((z-.059-.11*(x-.18))/.033)**2
        inset=.018*exp(-((eye-1)/.72)**2)
        inset+=.019*exp(-((x-.17)/.12)**2-((z-.075)/.09)**2)
        if y<-.689:
            inset+=.049*exp(-((x-.061)/.023)**2-((z+.128)/.016)**2)
            inset+=.012*exp(-(x/.01)**2-((z+.174)/.062)**2)
        lip=exp(-((z+.301-.076*x)/.014)**2)
        v.co+=frame@Vector((-.016*lip*(1 if q.x>0 else -1),inset+.038*lip,0))
    mesh.update()

sculpt('ruca',.009,features)
