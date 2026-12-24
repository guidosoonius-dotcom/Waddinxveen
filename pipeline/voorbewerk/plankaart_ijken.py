# Legt de plankaart op RD door de behouden panden te passen op de gebouwen
import os; os.chdir(os.environ["RUW"])  # alle paden hieronder zijn binnen de map met ruwe data
import numpy as np,json,cv2
from pyproj import Transformer
from scipy.signal import fftconvolve
P=np.fromfile('geb.bin').reshape(-1,3); P=np.stack(Transformer.from_crs(4978,28992,always_xy=True).transform(*P.T),1) if P[:,2].max()>1e6 else P; np.save('geb.npy',P)  # aardse xyz -> RD
M=json.load(open('geb.json'))
X0,Y0,W,H=104700,450950,900,1500
B=np.zeros((H,W),np.uint8)
for i,y,o,n in M:
    p=P[o:o+n]
    if np.ptp(p[:,2])<1.5 or p[:,0].max()<X0 or p[:,0].min()>X0+W or p[:,1].max()<Y0 or p[:,1].min()>Y0+H: continue
    t=((p[:,:2]-[X0,Y0])*[1,-1]+[0,H]).reshape(-1,3,2)
    for q in t: cv2.fillConvexPoly(B,np.round(q*16).astype(np.int32),1,shift=4)
K=np.load('planmask.npz')['oud'].astype(np.float32)
ys,xs=np.nonzero(K); print('oud px',xs.min(),xs.max(),ys.min(),ys.max())
K=K[ys.min()-12:ys.max()+12,xs.min()-12:xs.max()+12]; ox,oy=xs.min()-12,ys.min()-12
D=B.astype(np.float32)
def score(s,a=0):
    h,w=K.shape; c,si=np.cos(a),np.sin(a); nw,nh=int(w*s)+20,int(h*s)+20
    m=np.array([[s*c,-s*si,10],[s*si,s*c,10]],np.float32); k=cv2.warpAffine(K,m,(nw,nh),flags=cv2.INTER_AREA if s<1 else 1); k=(k>.5).astype(np.float32)
    ring=cv2.dilate(k,np.ones((9,9)))-cv2.dilate(k,np.ones((3,3)))
    ker=k/k.sum()-ring/ring.sum()
    r=fftconvolve(D,ker[::-1,::-1],mode='valid'); j=np.unravel_index(r.argmax(),r.shape); return r[j],j,m
best=max(((*score(s),s) for s in np.arange(.8,1.6,.02)),key=lambda t:t[0]); print(best[0],best[1],best[3])
best=max(((*score(s,a),s,a) for s in np.arange(best[3]-.03,best[3]+.031,.005) for a in np.radians([-2,-1,-.5,0,.5,1,2])),key=lambda t:t[0]); sc,(jy,jx),m,s,a=best; print(sc,s,np.degrees(a))
# pixel -> RD
def rd(px,py):
    u=m@np.array([px-ox,py-oy,np.ones_like(px)],float) if np.ndim(px)==0 else m@np.vstack([px-ox,py-oy,np.ones(len(px))])
    return X0+jx+u[0], Y0+H-(jy+u[1])
Mrd=[[m[0,0],m[0,1],X0+jx+m[0,2]-m[0,0]*ox-m[0,1]*oy],[-m[1,0],-m[1,1],Y0+H-jy-m[1,2]+m[1,0]*ox+m[1,1]*oy]]
json.dump(np.array(Mrd,float).tolist(),open('plan2rd.json','w')); print(Mrd)
