# 3D Basisvoorziening: haalt de tegels op die het venster (RD: x0 y0 x1 y1) raken
import os; os.chdir(os.environ["RUW"])  # alle paden hieronder zijn binnen de map met ruwe data
import json,subprocess,sys,os,math
from concurrent.futures import ThreadPoolExecutor
from pyproj import Transformer
B="https://api.pdok.nl/kadaster/3d-basisvoorziening/ogc/v1/collections/gebouwen/3dtiles/"
T=Transformer.from_crs(28992,4979,always_xy=True)
x0,y0,x1,y1=[float(v) for v in sys.argv[1:5]]
c=[T.transform(x,y,0)[:2] for x in(x0,x1) for y in(y0,y1)]
W,S,E,N=[math.radians(f(p[i] for p in c)) for f,i in((min,0),(min,1),(max,0),(max,1))]
def get(u):
    p='tiles/'+u.replace('/','_')
    if not os.path.exists(p): subprocess.run(['curl','-sSfL','--retry','3','-m','60','-o',p,B+u],check=True)
    return p
os.makedirs('tiles',exist_ok=True)
def walk(n,depth,base):
    r=n['boundingVolume'].get('region')
    if r and (r[0]>E or r[2]<W or r[1]>N or r[3]<S): return []
    out=[]
    k=n.get('children') or []
    uri=(n.get('content') or {}).get('uri')
    if uri and uri.endswith('.json'):
        d=json.load(open(get(uri))); out+=walk(d['root'],depth+1,uri)
    elif k:
        for ch in k: out+=walk(ch,depth+1,base)
    elif uri: out.append(uri)
    return out
root=json.load(open('ts.json'))
L=walk(root['root'],0,''); print(len(L),L[:5])
json.dump(L,open('leaf.json','w'))
with ThreadPoolExecutor(8) as ex: ps=list(ex.map(get,L))
print(sum(os.path.getsize(p) for p in ps)/1e6,'MB')
