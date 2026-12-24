// Het verkeer per wegvak met de hele wijk erbij, in elke variant van de maquette (extra verbinding, met en zonder knip). Voor geluid.mjs en toets-geluid.mjs
import { Net, vraag, OEVERS, weerstand, AANNAMES } from '../maquette/verkeer.js';
export function stromen(N, P, D) { // [{ k, knip, nieuw, weg, S }]: ritten van de wijk, van bedrijven die vertrekken, en huidig verkeer dat anders gaat rijden
  const net = new Net(N), m = AANNAMES.mijden, mid = p => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length], K = P.kamers.map(k => ({ ...k, knoop: net.wijk[k.n], knoopNu: net.knoopBij(...mid(k.p), 'Noordkade') }));
  const { nieuw, weg } = vraag(K, K.map(() => 1), AANNAMES); net.oever('geen'); const W = net.verdeel(weg, m).F, uit = [];
  for (const k of ['geen', 'brug', 'tunnel', 'hefbrug']) for (const knip of [false, true]) { const o = OEVERS[k], [straf, mijden] = weerstand(o, m); net.oever(o.plek, knip, straf); const L = D[k + (knip ? '+knip' : '')] || [], S = []; for (let i = 0; i < L.length; i += 2) S.push([L[i], L[i + 1]]); uit.push({ k, knip, nieuw: net.verdeel(nieuw, mijden).F, weg: W, S }); }
  return uit;
}
export function varianten(N, P, D, ST) { // totaal per vak
  return [ST.nu, ST.straks, ...stromen(N, P, D).map(({ nieuw, weg, S }) => { const F = nieuw.map((f, i) => f - weg[i] + (ST.straks[i] || 0)); for (const [i, d] of S) F[i] += d; return F.map(q => Math.max(0, q)); })];
}
