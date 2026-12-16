"""Run with Python + shapely, passing paths to Barrios GeoJSON and Molinetes 2024 ZIP."""
import json,sys,zipfile,datetime,unicodedata
from shapely.geometry import shape,LineString,Polygon,box
from shapely.ops import unary_union
import shapely
features=json.load(open(sys.argv[1]))['features']
def coords(r):return [[round(x,3),round(z,3)] for x,z in r.coords]
areas=[]
for f in features:
    p=Polygon([((x+58.38157)*916,(-34.60374-y)*1110) for x,y,*_ in shape(f['geometry']).exterior.coords])
    areas.append(p.buffer(0))
city=unary_union(areas).buffer(.01).buffer(-.01).simplify(.025)
print(city.geom_type,city.bounds,city.area)
lanes=[]
for vertical in (0,1):
    for i in range(-115,100):
        line=LineString([(i*1.25,a) if vertical else (a,i*1.25) for a in (-200,200)])
        for part in shapely.get_parts(city.buffer(-.15).intersection(line)):
            if part.length>3:
                lanes.append([vertical,i*1.25,*[round(pt[vertical],2) for pt in (part.coords[0],part.coords[-1])]])
shapely.prepare(city)
blocks=[[i,j] for i in range(-115,40) for j in range(-90,92) if city.contains(box(i*1.25,j*1.25,i*1.25+1.25,j*1.25+1.25))]
print(len(blocks),len(lanes))
json.dump(dict(border=coords(city.exterior),districts=[[f['properties']['nombre'],*coords(a.representative_point())[0],coords(a.simplify(.15).exterior)] for f,a in zip(features,areas)],lanes=lanes,blocks=blocks),open('caba.json','w'),separators=(',',':'))
def norm(s):return unicodedata.normalize('NFD',s.lower().strip()).encode('ascii','ignore').decode()
stations=json.load(open('stations.json'))
aliases={'plaza miserere':'plaza de miserere','flores':'san jose de flores','callao.b':'callao','carlos pellegrini':'c. pellegrini','los incas':'de los incas','medrano':'almagro','rosas':'juan manuel de rosas','avenida de mayo':'av. de mayo','general san martin':'san martin','mariano moreno':'moreno','pueyrredon.d':'pueyrredon','scalabrini ortiz':'r.scalabrini ortiz','avenida la plata':'av. la plata','general belgrano':'belgrano','independencia.h':'independencia','pza. de los virreyes':'plaza de los virreyes','retiro e':'retiro','humberto i':'humberto 1','patricios':'parque patricios'}
lookup={(l,norm(n.split(' - ')[0])):i for l,a in stations.items() for i,(n,*_) in enumerate(a)}
counts={l:[[0]*96 for _ in a] for l,a in stations.items()}
days=set()
archive=zipfile.ZipFile(sys.argv[2])
for path in archive.namelist():
    if not path.startswith('202410'):continue
    for row in archive.read(path).decode('utf-8-sig').splitlines()[1:]:
        date,time,_,line,_,name,*rest=row.strip('";').split(';')
        day=int(date.split('/')[0])
        if day in (11,31) or datetime.date(2024,10,day).weekday()>4:continue
        days.add(day)
        l=line[-1]
        n=norm(name)
        idx=lookup[l,aliases.get(n,n)]
        counts[l][idx][int(time[:2])*4+int(time[3:5])//15]+=int(rest[-1])
print(len(days),sum(sum(a) for rows in counts.values() for a in rows)/len(days))
json.dump(dict(days=len(days),counts=counts),open('entries.json','w'),separators=(',',':'))
