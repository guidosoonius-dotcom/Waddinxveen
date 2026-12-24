# Plankaart uit de visie (pagina 59) -> maskers per kleur
import os; os.chdir(os.environ["RUW"])  # alle paden hieronder zijn binnen de map met ruwe data
import numpy as np,json
from PIL import Image
from scipy import ndimage as nd
A=np.asarray(Image.open('plankaart.png').convert('RGB')).astype(int); r,g,b=A[...,0],A[...,1],A[...,2]
A=A.copy(); A[:,:520]=255; A[:,840:]=255; r,g,b=A[...,0],A[...,1],A[...,2]
mx,mn=A.max(2),A.min(2)
masks={'accent':(r>180)&(g<130)&(b<100),'hub':(mx<110)&(mn>55)&(mx-mn<25),'oud':(mx<45),'blok':(mn>210)&(mx<238)&(mx-mn<8)}
out={}
for k,m in masks.items():
    m=nd.binary_opening(m,iterations=1 if k!='oud' else 2); L,n=nd.label(m); s=nd.sum(m,L,range(1,n+1)); keep=[i+1 for i,v in enumerate(s) if v>(60 if k!='oud' else 80)]; print(k,n,len(keep),sorted([int(s[i-1]) for i in keep])[:8]); out[k]=(L,keep)
np.savez('planmask.npz',**{k:np.isin(L,keep) for k,(L,keep) in out.items()},lab_blok=out['blok'][0])
