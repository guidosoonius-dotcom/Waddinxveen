# BGT-features -> bgt.pkl (soort, hoogteligging, vorm)
import os; os.chdir(os.environ["RUW"])  # alle paden hieronder zijn binnen de map met ruwe data
import json,glob,collections,numpy as np,pickle
from shapely.geometry import shape,box
from shapely import make_valid
A=box(103550,450050,106050,452650)
R={}
for n in ['waterdeel','wegdeel','begroeidterreindeel','onbegroeidterreindeel','overbruggingsdeel','vegetatieobject_punt','spoor']:
    L=[];c=collections.Counter();tot=0;seen=set()
    for f in glob.glob(f'bgt/{n}_*.json'):
        for q in json.load(open(f))['features']:
            p=q['properties'];tot+=1
            if p.get('eind_registratie') or p.get('object_eind_tijd') or q['id'] in seen: continue
            seen.add(q['id'])
            g=make_valid(shape(q['geometry']))
            if not g.intersects(A): continue
            k=p.get('functie') or p.get('fysiek_voorkomen') or p.get('type') or p.get('type_overbruggingsdeel') or ''
            if n!='wegdeel' and p.get('fysiek_voorkomen'): k=p['fysiek_voorkomen']
            c[(k,p.get('relatieve_hoogteligging'))]+=1; L.append((k,p.get('relatieve_hoogteligging'),g))
    R[n]=L; print(n,tot,len(L),c.most_common(14))
pickle.dump(R,open('bgt.pkl','wb'))
