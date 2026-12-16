"""Generate simplified street frontage from CABA Tejido Urbano (2021).
Requires Pillow, numpy, pyshp, shapely. Run after streets.py.
"""
import sys,json,math
from pathlib import Path
import shapefile, numpy as np
from PIL import Image,ImageDraw
from shapely import LineString,Polygon,STRtree,polygons,contains,prepare
def survey(path):
    image=Image.new('L',(9600,10400))
    draw=ImageDraw.Draw(image)
    with shapefile.Reader(path,encoding='latin1') as reader:
        for record in reader.iterShapeRecords(fields=['altura','tipo']):
            h,kind=record.record
            if kind!='Edificio' or not h or h<=0:continue
            points=[(round(((x+58.38157)*916+144)*50),round(((-34.60374-y)*1110+90)*50)) for x,y in record.shape.points]
            if len(points)>2:draw.polygon(points,fill=min(255,max(1,round(h))))
    return image
if __name__=='__main__':
    path=Path(sys.argv[2])
    if not path.exists():survey(sys.argv[1]).save(path)
    print('Survey ready',flush=True)
    raster=np.asarray(Image.open(path))
    city=Polygon(json.load(open('caba.json'))['border'])
    prepare(city)
    roads=[LineString(p) for _,_,_,p in json.load(open('roads.json'))]
    roads=[r for r in roads if r.length>.02]
    candidates=[]
    for i,r in enumerate(roads):
        if r.length<.25:continue
        n=max(1,int(r.length/.19))
        w=min(.23,r.length/n-.012)
        for j in range(n):
            d=(j+.5)*r.length/n
            x,y=r.interpolate(d).coords[0]
            a,b=r.interpolate(d+.001).coords[0]
            angle=math.atan2(a-x,b-y)
            for sign in [-1,1]:
                candidates.append([i,d,x,y,math.sin(angle),math.cos(angle),sign,w])
    i,d,x,y,s,c,sign,w=np.array(candidates).T
    offsets=np.arange(.14,.47,.02)
    def sample(o):
        a=(x+s*w*o)[:,None]+(sign*c)[:,None]*offsets
        b=(y+c*w*o)[:,None]-(sign*s)[:,None]*offsets
        return raster[np.rint((b+90)*50).astype(int),np.rint((a+144)*50).astype(int)]
    heights=np.maximum(sample(0),np.maximum(sample(-.29),sample(.29)))
    mask=heights>0
    front=offsets[np.argmax(mask,axis=1)]
    back=offsets[-1-np.argmax(mask[:,::-1],axis=1)]+.01
    h=np.max(heights,axis=1)
    valid=(mask.sum(1)>=3)&(front<.34)&(x*x+y*y>.38)
    ids=np.where(valid)[0]
    depth=np.clip(back-front,.11,.28)
    corners=[]
    for v,u in [(-.5,0),(.5,0),(.5,1),(-.5,1)]:
        lateral=sign*(front+depth*u)
        corners.append(np.stack([x+s*w*v+c*lateral,y+c*w*v-s*lateral],axis=1))
    shapes=polygons(np.stack(corners,axis=1)[ids])
    keep=contains(city,shapes)
    bad,_=STRtree(roads).query(shapes,predicate='dwithin',distance=.121)
    keep[bad]=False
    # Reject overlapping corners at bends and intersections.
    left,right=STRtree(shapes).query(shapes,predicate='intersects')
    neighbors={}
    for a,b in zip(left,right):
        if a!=b:neighbors.setdefault(a,[]).append(b)
    for k in np.argsort(front[ids],kind='stable'):
        if keep[k]:
            for j in neighbors.get(k,[]):keep[j]=False
    result=[[] for _ in roads]
    for j in ids[keep]:
        result[int(i[j])].extend([round(d[j]*1000),round(front[j]*sign[j]*1000),round(depth[j]*1000),round(w[j]*1000),int(h[j])])
    print(len(ids),keep.sum(),sum(bool(r) for r in result))
    json.dump(result,open('lots.json','w'),separators=(',',':'))
