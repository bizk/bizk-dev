"""Regenerate the two organic meshes with blender -b -t 4 -P sculpt.py."""
import sys
from pathlib import Path
from math import sin, cos, exp
sys.path.insert(0, str(Path(__file__).parent))
from mesh_tools import clear, oval, muscle, sculpt

clear()
# Coordinates in Blender are X lateral, Y depth, Z height.
oval((.28,0,1.14),(1.39,.664,.785))
oval((.84,0,1.18),(.85,.71,.805))
oval((-.52,0,1.33),(.66,.635,.698))
muscle((-.54,0,1.19),(-1.01,0,1.79),.56,1,1)
oval((-1.15,0,1.77),(.64,.51,.531))
oval((-1.55,0,1.665),(.56,.439,.401))
oval((-1.89,0,1.66),(.27,.374,.324))
oval((-1.78,0,1.403),(.313,.328,.148))
for s in [-1,1]:
    oval((-1.427,.432*s,1.939),(.089,.061,.068))
    muscle((-1.528,.386*s,2.003),(-1.299,.42*s,2.028),.05)
    oval((-.88,.34*s,2.19),(.126,.08,.173),(.21,s*.38,1))
    oval((-2.108,.207*s,1.777),(.055,.063,.049))
    for x in [-.62,1.01]:
        offset=.08*s
        y=.416*s
        back=x>0
        knee=x+(-.176 if back else .051)+offset
        ankle=knee+(.26 if back else -.047)
        muscle((x,y,1.356),(knee,y,.624),.357 if back else .228,1.18,1)
        muscle((knee,y,.66),(ankle,y,.197),.138 if back else .114,1,1)
        muscle((ankle,y,.21),(ankle-.14,y,.086),.104,1,1)
        for i in [-1,0,1]:
            muscle((ankle-.073,y,.097),(ankle-.321+.035*abs(i),y+.106*i,.058),.058)
sculpt('carpincho',.021)
clear()
# Forward-leaning torso, crouched pelvis and low-hanging arms.
muscle((0,.32,1.36),(0,-.08,2.47),.57, .84)
oval((0,-.103,2.405),(.837,.474,.542))
oval((0,.26,1.404),(.615,.435,.372))
oval((0,-.33,2.83),(.54,.448,.56))
oval((0,-.535,2.803),(.37,.36,.464))
oval((0,-.685,2.591),(.324,.265,.224))
oval((0,-.899,2.739),(.134,.112,.109))
oval((0,-.942,2.568),(.172,.045,.038))
oval((0,-.929,2.50),(.155,.042,.039))
for s in [-1,1]:
    muscle((0,-.868,2.965),(.284*s,-.77,3.01),.057)
    oval((.155*s,-.846,2.889),(.089,.077,.052))
    oval((.102*s,-.924,2.718),(.076,.072,.052))
    muscle((.068*s,-.879,2.852),(.22*s,-.825,2.841),.024)
    muscle((.071*s,-.824,2.818),(.106*s,-.895,2.729),.042)
    muscle((.241*s,-.694,2.828),(.186*s,-.761,2.658),.103)
    muscle((.021*s,-.527,2.305),(.567*s,-.437,2.504),.074)
    muscle((.118*s,-.321,1.807),(.469*s,-.267,2.114),.093)
    # Curved locks over the temples and down to the shoulders.
    for k in range(21):
        a=.126*k
        x=(.59+.021*cos(k*9))*sin(a+.59)
        y=-.33-.45*cos(a)
        root=(.108*s,-.396,3.352)
        crown=(s*x*.8,y*.93,3.19+.074*sin(k*3.8))
        side=(s*x,y,2.907)
        end=(s*(x+.092+.036*cos(k*9)),y+.038*sin(k),2.47+.169*cos(k*7))
        muscle(root,crown,.087,1,1)
        muscle(crown,side,.093,1,1)
        muscle(side,end,.063,1,1)
    for k in range(5):
        muscle((.05*s,-.47,3.35),(.075*k*s,-.79,3.126+.043*sin(k*4)),.072)
    muscle((.052*s,-.37,2.21),(.61*s,-.296,2.431),.226)
    shoulder=(.731*s,-.127,2.471)
    elbow=(1.018*s,-.333,1.649)
    wrist=(1.121*s,-.632,.748)
    oval(shoulder,(.29,.312,.294))
    muscle(shoulder,elbow,.192,1.13,1)
    muscle(elbow,wrist,.131,1,1)
    muscle((.911*s,-.315,2.15),(1.046*s,-.439,1.752),.109)
    muscle((1.014*s,-.416,1.607),(1.126*s,-.713,.766),.082)
    for k in [-1,0,1]:
        muscle(((1.13+.051*k)*s,-.743,.818),((1.18+.077*k)*s,-.826,.512),.021)
    muscle(elbow,(1.11*s,-.516,1.126),.164,1,1)
    muscle(wrist,(1.187*s,-.745,.502),.142,.68)
    for i in range(4):
        x=(1.071+.086*i)*s
        muscle((x,-.735,.542),(x+.107*s,-.81,.21+.045*abs(i-1)),.034)
    muscle((1.077*s,-.707,.651),(.964*s,-.81,.375),.055)
    knee=(.532*s,-.433,1.302)
    ankle=(.453*s,-.26,.212)
    muscle((.283*s,.304,1.205),knee,.284,1,1)
    muscle(knee,ankle,.154,1,1)
    muscle((.564*s,-.337,1.024),(.49*s,-.251,.489),.194)
    muscle(ankle,(.486*s,-.679,.103),.148,1.13)
    for i in range(5):
        x=(.265+.106*i)*s
        muscle((.473*s,-.536,.106),(x,-.948+.028*i,.072),.052)
def facial_detail(mesh):
    for vertex in mesh.vertices:
        p=vertex.co
        if p.y>-.75 or p.z<2.41: continue
        x,z=abs(p.x),p.z
        p.y+=.056*exp(-((x-.092)/.033)**2-((z-2.696)/.019)**2)
        p.y+=.034*exp(-(x/.158)**4-((z-2.532+.32*x*x)/.017)**2)
        p.y+=.021*exp(-((x-.157)/.113)**4-((z-2.916)/.014)**2)
    mesh.update()
sculpt('pombero',.012,facial_detail)
