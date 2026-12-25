// Rustige achtergrondmuziek bij de presentatie. Een browser speelt pas iets af na een tik of een toets: de eerste druk in de presentatie zet de muziek aan.
// Het stuk begint gewoon bij het begin en gaat daarna zonder naad rond. pipeline/muziek.py maakt het bestand zo dat het eind overloopt in het begin van de lus.
const BESTAND = 'muziek/rustig-water.mp3', LUS = [10.146, 173.47];
const LUID = { film: .62, route: .3, stil: 0 }; // hoe hard: in de film, op de haltes en het beginscherm, en als er iets anders te horen is

export function maakMuziek(gemeld) {
  let ac = null, uit = null, stand = null, aan = true, kan = true, slaap = 0;
  try { aan = localStorage.getItem('muziek') !== 'uit'; } catch { /* geen opslag */ }
  const wil = () => aan && kan && stand !== null, doel = () => wil() ? LUID[stand] : 0;
  function pas() { // langzaam harder, vlotter zachter. Is het stil, dan mag het geluid van de browser even uit
    if (!ac) return; const v = doel(), nu = uit.gain.value; clearTimeout(slaap); uit.gain.cancelScheduledValues(0); uit.gain.setValueAtTime(nu, ac.currentTime); uit.gain.setTargetAtTime(v, ac.currentTime, v > nu ? 1.1 : .45);
    if (v && !document.hidden) ac.resume().catch(() => {}); else slaap = setTimeout(() => ac.suspend().catch(() => {}), 2600);
  }
  async function begin() {
    ac = new (window.AudioContext || window.webkitAudioContext)(); uit = ac.createGain(); uit.gain.value = 0; uit.connect(ac.destination);
    try { const r = await fetch(BESTAND); if (!r.ok) throw new Error('de muziek laadt niet: ' + r.status); const s = ac.createBufferSource(); s.buffer = await ac.decodeAudioData(await r.arrayBuffer()); s.loop = true; [s.loopStart, s.loopEnd] = LUS; s.connect(uit); s.start(); pas(); }
    catch (f) { console.error(f); kan = false; ac.close().catch(() => {}); ac = null; gemeld(); }
  }
  const wek = q => { if (!wil() || q?.target.closest?.('[aria-label^=Muziek]')) return; if (!ac) begin(); if (ac.state !== 'running' && doel()) ac.resume().catch(() => {}); };
  for (const t of ['click', 'keydown']) addEventListener(t, wek, true); // voor de knop zelf aan de beurt is: gaat die naar volledig scherm, dan telt de tik in Safari daarna niet meer voor het geluid
  document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend().catch(() => {}) : pas(); });
  return {
    zet(s) { if (s === stand) return; stand = s; pas(); },
    wissel() { aan = !aan; try { localStorage.setItem('muziek', aan ? 'aan' : 'uit'); } catch { /* geen opslag */ } wek(); pas(); gemeld(); },
    get aan() { return aan; }, get kan() { return kan; }, get stand() { return stand; }, get luid() { return uit?.gain.value ?? 0; }, get speelt() { return ac?.state === 'running'; },
  };
}
