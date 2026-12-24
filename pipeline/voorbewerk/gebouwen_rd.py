# geb.bin (hoekpunten van de 3D-gebouwen ten opzichte van het midden van de aarde) -> geb.npy (RD x en y, hoogte boven de ellipsoïde), in stukken tegelijk
import os; os.chdir(os.environ["RUW"])  # alle paden hieronder zijn binnen de map met ruwe data
import numpy as np
from concurrent.futures import ThreadPoolExecutor
from pyproj import Transformer
P = np.fromfile('geb.bin', np.float64).reshape(-1, 3); Q = np.empty_like(P)
def stuk(i):
    a, b = Transformer.from_crs(4978, 4979, always_xy=True), Transformer.from_crs(4979, 28992, always_xy=True); lon, lat, h = a.transform(*P[i:i + 200000].T); x, y = b.transform(lon, lat, h)[:2]; Q[i:i + 200000] = np.c_[x, y, h]
with ThreadPoolExecutor(4) as ex: list(ex.map(stuk, range(0, len(P), 200000)))
np.save('geb.npy', Q); print(len(Q), 'hoekpunten naar RD', Q.min(0).round(), Q.max(0).round())
