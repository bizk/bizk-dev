"""Run python streets.py callejero.geojson barrios.geojson with Shapely 2."""
import json,sys,collections,re
from shapely import LineString,Polygon,line_merge,MultiLineString,get_parts
from shapely.strtree import STRtree
city=Polygon(json.load(open('caba.json'))['border'])
groups=collections.defaultdict(list)
for feature in json.load(open(sys.argv[1]))['features']:
    p=feature['properties']
    name=re.sub(r'\.(?=[A-Z])','. ',p['nom_mapa'] or p['nomoficial'] or '').title()
    mode=2 if p['tipo_c'] in ('AVENIDA','BOULEVARD') else 0 if p['tipo_c'] in ('SENDERO','PASAJE PEATONAL','CALLE PEATONAL') else 3 if 'AUTOPISTA' in (p['tipo_c'] or '') else 1
    path=LineString([(round((x+58.38157)*916,2),round((-34.60374-y)*1110,2)) for x,y,*_ in feature['geometry']['coordinates']])
    if path.length:groups[name,mode].append(path)
districts=[(p[0],Polygon(p[3])) for p in json.load(open('caba.json'))['districts']]
comunas={f['properties']['nombre']:int(f['properties']['comuna']) for f in json.load(open(sys.argv[2]))['features']}
lookup=STRtree([p for n,p in districts])
roads=[]
for (name,m),paths in groups.items():
    for path in get_parts(line_merge(MultiLineString(paths)).intersection(city)):
        if path.length<.04:continue
        mid=path.interpolate(.5,normalized=True)
        comuna=comunas[districts[lookup.nearest(mid)][0]]
        roads.append([name,m,comuna,[[round(x,3),round(y,3)] for x,y in path.simplify(.014).coords]])
roads.sort(key=lambda x:x[0])
json.dump(roads,open('roads.json','w'),ensure_ascii=False,separators=(',',':'))
print(len(roads))
