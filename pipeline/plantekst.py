# python3 pipeline/plantekst.py: maakt docs/plan.md uit het plan (#plan) in maquette/index.html, zodat beide teksten gelijk blijven
import re, os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); s = open(f'{R}/maquette/index.html').read()
art = s[s.index('<article id="plan"'):s.index('</article>')]

def t(h):  # html -> markdown
    h = re.sub(r'<span class="(?:bron|aanname)">(.*?)</span>', r'**\1**', h); h = re.sub(r'<a [^>]*href="([^"]+)"[^>]*>(.*?)</a>', lambda m: m[2] if m[1].startswith('#') else f'[{m[2]}]({m[1]})', h)
    return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', h).replace('&nbsp;', ' ')).strip()

def tabel(h):
    rijen = [re.findall(r'<t[hd]([^>]*)>(.*?)</t[hd]>', r, re.S) for r in re.findall(r'<tr>(.*?)</tr>', h, re.S)]; kop = rijen.pop(0)
    if any('colspan' in a for a, _ in kop):  # twee kopregels samenvoegen: "groep: kolom"
        onder = iter(rijen.pop(0)); kop = [('', c if 'colspan' not in a else f'{c}: {next(onder)[1]}') for a, c in kop for _ in range(int((re.search(r'colspan="(\d+)"', a) or [0, 1])[1]))]
    L = ['| ' + ' | '.join(t(c) for _, c in r) + ' |' for r in [kop, *rijen]]; return '\n'.join([L[0], '|' + '---|' * len(kop), *L[1:]])

U, punt = [], lambda k: '' if k.endswith('?') else '.'
for sec in re.findall(r'<section.*?</section>|<figure>.*?</figure>', art, re.S):
    for m in re.finditer(r'<h2>(?P<h2>.*?)</h2>|<h3>(?P<h3>[^<]*)</h3><p>(?P<h3p>.*?)</p>|<h3[^>]*>(?P<kop>[^<]*)</h3>|<div class="groots">(?P<g>.*?)\n  </div>|<table>(?P<t>.*?)</table>|<ol class="fasen">(?P<f>.*?)</ol>|<ul class="bronnen">(?P<b>.*?)</ul>|<blockquote>(?P<q>.*?)</blockquote>|<img src="(?P<i>[^"]+)"[^>]*alt="(?P<ia>[^"]+)"|<p[^>]*>(?P<p>.*?)</p>', sec, re.S):
        d = m.groupdict()
        if d['h2']: k = t(d['h2']); U.append('## ' + k if U else '# Plan: ' + k[0].lower() + k[1:])
        elif d['h3']: U.append(f"**{t(d['h3'])}{punt(t(d['h3']))}** {t(d['h3p'])}")
        elif d['kop']: U.append('### ' + t(d['kop']))
        elif d['g']: U.append('\n'.join(f'- **{t(x)}** {t(y)}' for x, y in re.findall(r'<b>(.*?)</b><span>(.*?)</span>', d['g'], re.S)))
        elif d['t']: U.append(tabel(d['t']))
        elif d['f']: U.append('\n'.join(f'{t(x)[0]}. **{t(x)[3:]}.** {t(y)} *{t(z)}*' for x, y, z in re.findall(r'<b>(.*?)</b><span>(.*?)</span><em>(.*?)</em>', d['f'], re.S)))
        elif d['b']: U.append('\n'.join('- ' + t(x) for x in re.findall(r'<li>(.*?)</li>', d['b'], re.S)))
        elif d['q']: U.append('> ' + t(d['q']))
        elif d['i']: U.append(f"![{d['ia']}](../maquette/{d['i']})")
        elif d['p'] and 'class="knop"' not in d['p']: U.append(t(d['p']))
open(f'{R}/docs/plan.md', 'w').write('\n\n'.join(U) + '\n'); print(len(U), 'blokken naar docs/plan.md')
