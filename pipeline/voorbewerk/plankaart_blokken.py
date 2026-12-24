# Plankaart -> kamers en bouwvolumes in RD (blok.pkl)
import os; os.chdir(os.environ["RUW"])  # alle paden hieronder zijn binnen de map met ruwe data
import numpy as np,json,cv2,pickle
from PIL import Image
from scipy import ndimage as nd
from shapely.geometry import Polygon,MultiPolygon,Point,box
from shapely.ops import unary_union
from shapely import make_valid
A=np.asarray(Image.open('plankaart.png').convert('RGB')).astype(int); r,g,b=A[...,0],A[...,1],A[...,2]
T=json.load(open('plan2rd.json')); rd=lambda p:np.c_[T[0][0]*p[:,0]+T[0][2],T[1][1]*p[:,1]+T[1][2]]
blue=(b>120)&(r<120)&(b-r>50); blue[:,840:]=0; blue[:,:450]=0
bl=cv2.morphologyEx(blue.astype(np.uint8),cv2.MORPH_CLOSE,cv2.getStructuringElement(2,(13,13)))
L,n=nd.label(bl==0); s=nd.sum(np.ones_like(L),L,range(1,n+1)); big=[i+1 for i,v in enumerate(s) if 8000<v<200000]
NM={}; 
for i in big: cy,cx=nd.center_of_mass(L==i); NM[cy]=i
kam={}
for nm,(cy,i) in zip(['S noord','M noord','L','M zuid','S zuid'],sorted(NM.items())):
    m=nd.binary_dilation(L==i,iterations=4).astype(np.uint8); c=max(cv2.findContours(m,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)[0],key=cv2.contourArea); c=cv2.approxPolyDP(c,1.5,True)[:,0].astype(float)
    kam[nm]=Polygon(rd(c+.5)); print(nm,round(kam[nm].area/1e4,2),'ha',[round(v) for v in kam[nm].centroid.coords[0]])
zz=np.array([(556,817),(667,845),(645,980),(636,1032),(599,1022),(601,1012),(516,993),(541,880)],float); kam['S zuid']=Polygon(rd(zz)); print('S zuid',round(kam['S zuid'].area/1e4,2))
# bouwvolumes: grijs (bouwblok), oranje, donkergrijs. Zwarte omlijning hoort bij het blok -> per deelvolume contour + 1px
plan=np.zeros(A.shape[:2],bool); 
for i in big: plan|=nd.binary_dilation(L==i,iterations=3)
mx,mn=A.max(2),A.min(2)
cv2.fillPoly(pz:=plan.astype(np.uint8),[zz.astype(np.int32)],1); plan=pz>0
M={'accent':(r>170)&(g<140)&(b<110),'hub':(mx<115)&(mn>50)&(mx-mn<25),'blok':(mn>205)&(mx<240)&(mx-mn<10)}
out=[]
for k,m in M.items():
    m=m&plan; m=nd.binary_opening(m,iterations=2 if k=='hub' else 1); m=cv2.morphologyEx(m.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((2,2)))
    l,n=nd.label(m)
    for i in range(1,n+1):
        q=(l==i).astype(np.uint8)
        if q.sum()<(28 if k=='blok' else 60): continue
        q=cv2.resize(q,None,fx=4,fy=4,interpolation=cv2.INTER_CUBIC); q=cv2.GaussianBlur((l==i).repeat(4,0).repeat(4,1).astype(np.float32),(0,0),2.2)
        c=max(cv2.findContours((q>.42).astype(np.uint8),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)[0],key=cv2.contourArea)
        c=cv2.approxPolyDP(c,4.2,True)[:,0].astype(float)/4
        if len(c)<3: continue
        P=make_valid(Polygon(rd(c)))
        if P.geom_type!='Polygon': P=max(getattr(P,'geoms',[P]),key=lambda z:z.area)
        P=P.buffer(.75,join_style=2)
        if P.area<45: continue
        kn=max(kam,key=lambda z:kam[z].intersection(P).area); out.append((k,kn,P))
import collections
print(collections.Counter((k,kn) for k,kn,_ in out)); fp={kn:sum(P.area for k,n2,P in out if n2==kn and k!='hub') for kn in kam}
BVO={'S noord':17189,'M noord':59540,'L':42411,'M zuid':23070,'S zuid':24376}
print({k:(round(v),round(BVO[k]/v,2)) for k,v in fp.items()})
pickle.dump((kam,out),open('blok.pkl','wb'))
