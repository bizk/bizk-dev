"""Prepare CABA public green spaces and reproducible illustrative tree locations."""
import json,sys,random
import shapely as sh
from shapely.geometry import Polygon,LineString,shape
from shapely.affinity import affine_transform

def ring(coords):
    return [[round(x,3),round(z,3)] for x,z in list(coords)[:-1]]

city=Polygon(json.load(open("caba.json"))["border"])
roads=[LineString(points) for _,_,_,points in json.load(open('roads.json'))]
tree=sh.STRtree(roads)
random.seed(1445)
areas=[]
for f in json.load(open(sys.argv[1]))["features"]:
    p=f['properties']
    if p['clasificac'].startswith('PATIO'):continue
    source=affine_transform(shape(f['geometry']),[916,0,0,-1110,58.38157*916,-34.60374*1110])
    for poly in sh.get_parts(sh.make_valid(source).intersection(city)):
        if poly.geom_type!='Polygon' or poly.area<.012:continue
        poly=poly.simplify(.025)
        if poly.area<.012:continue
        x0,z0,x1,z1=poly.bounds
        samples=[]
        if p['clasificac']!='CANTERO CENTRAL':
            interior=poly.buffer(-.052)
            sh.prepare(interior)
            step=.185 if poly.area<12 else .29
            for i in range(int((x1-x0)/step)+1):
                for j in range(int((z1-z0)/step)+1):
                    x=x0+(i+.1+random.random()*.8)*step
                    z=z0+(j+.1+random.random()*.8)*step
                    if sh.contains_xy(interior,x,z) and random.random()<.66:samples.append((x,z))
        if samples:
            conflicts,_=tree.query(sh.points(samples),predicate='dwithin',distance=.145)
            excluded=set(conflicts)
            samples=[(round(x,2),round(z,2)) for k,(x,z) in enumerate(samples) if k not in excluded]
        center=poly.representative_point()
        name=(p['nom_mapa'] or p['nombre'] or '') if poly.area>1.5 and p['clasificac']!='CANTERO CENTRAL' else ''
        areas.append([name,round(center.x,2),round(center.y,2),[ring(poly.exterior.coords)]+[ring(h.coords) for h in poly.interiors],samples])
print(len(areas),'polygons',sum(len(a[4]) for a in areas),'trees')
json.dump(areas,open('parks.json','w'),separators=(',',':'),ensure_ascii=False)
