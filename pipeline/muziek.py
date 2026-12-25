# python3 pipeline/muziek.py <opname>: maakt van een opname de achtergrondmuziek van de presentatie (maquette/muziek/rustig-water.mp3), zonder naad als hij rondgaat
# Het stuk speelt vanaf het begin tot EIND en springt dan terug naar START. In de laatste maten voor EIND klinkt de muziek van vlak voor START er al doorheen, dus je hoort de sprong niet.
# START en EIND staan ook in maquette/muziek.js (LUS). STAART: na EIND gaat het bestand nog even door, omdat niet elke browser het bestand op precies hetzelfde punt laat beginnen
import os, re, subprocess, sys
import numpy as np

R = 48000; MAAT = 3.3332                  # seconden per maat (72 tellen per minuut)
START = 6.813 + MAAT                      # begin van de tweede maat na de inzet op 6,813 s
EIND = 170.137 + MAAT                     # 49 maten verder. Daar is het stuk even zacht en past het akkoord bij dat van het begin
OVER = 2 * MAAT; STAART = .6; LUFS = -20  # zo lang loopt het in elkaar over, en zo hard staat het (EBU R 128)
RUSTIG = 'acompressor=threshold=-26dB:ratio=2:attack=150:release=1200:knee=6dB'  # harde stukken iets zachter, zodat het op de achtergrond blijft
UIT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'maquette', 'muziek', 'rustig-water.mp3')

def ff(*a, inn=None): return subprocess.run(['ffmpeg', '-v', 'info', '-hide_banner', '-nostdin' if inn is None else '-y', *a], input=inn, capture_output=True, check=True)
x = np.frombuffer(ff('-i', sys.argv[1], '-af', RUSTIG, '-f', 'f32le', '-ac', '2', '-ar', str(R), '-').stdout, np.float32).reshape(-1, 2).astype(np.float64)
a, z, o, s = (round(v * R) for v in (START, EIND, OVER, STAART)); assert len(x) > z and a > o
u = np.linspace(0, np.pi / 2, o)[:, None]; y = np.concatenate([x[:z - o], x[z - o:z] * np.cos(u) + x[a - o:a] * np.sin(u), x[a:a + s]])
hard = float(re.findall(r'I:\s+(-?[\d.]+) LUFS', ff('-f', 'f32le', '-ac', '2', '-ar', str(R), '-i', '-', '-af', 'ebur128', '-f', 'null', '-', inn=y.astype(np.float32).tobytes()).stderr.decode())[-1])
y *= min(10 ** ((LUFS - hard) / 20), .84 / np.abs(y).max()); os.makedirs(os.path.dirname(UIT), exist_ok=True)
ff('-f', 'f32le', '-ac', '2', '-ar', str(R), '-i', '-', '-c:a', 'libmp3lame', '-b:a', '96k', '-map_metadata', '-1', UIT, inn=y.astype(np.float32).tobytes())
print(f'was {hard} LUFS, lus van {START:.3f} tot {EIND:.3f} s, bestand {len(y) / R:.1f} s en {os.path.getsize(UIT) / 1e6:.2f} MB')
