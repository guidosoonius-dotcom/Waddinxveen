// De maquette zelf: three.js-scène op ware RD-coördinaten (x = oost, y = noord, z = hoogte, in meters; oorsprong linksonder).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';


const C = h => new THREE.Color(h);
// ondergrondklassen: 0 erf 1 rijbaan 2 fietspad 3 stoep 4 parkeren 5 groen 6 bos 7 weiland 8 akker 9 boomteelt 10 spoor 11 water 12 dek 13 kade
export const STIJL = {
  karton: { lucht: '#12494b', grond: ['#f3f3f0', '#cfcfcb', '#dcd6cf', '#e6e6e2', '#d9d9d5', '#dfe4d8', '#cfd9c6', '#e9ece3', '#ebe9e0', '#e0e5d8', '#bdbab3', '#155a5c', '#e0dfda', '#c8a877'], huis: '#fcfcfa', dak: '#ffffff', oud: '#e9dcc2', hout: '#d9a866', accent: '#c0803e', hub: '#8b9a98', boom: '#b9c6a5', teelt: '#c6cfb2', plaat: '#e2bd85', nieuw: '#ead2a6', zon: '#fff6ec', zonI: 2.75, hemel: '#dcebee', bodem: '#8a8074', hemelI: 1.12, env: .28, nacht: 0, kleur: 0 },
  avond: { lucht: '#071d20', grond: ['#45605f', '#2b4449', '#3a5356', '#4d6767', '#3d5659', '#3b5b50', '#315247', '#3c5a53', '#445c56', '#3d5b51', '#2d4348', '#041c20', '#46605f', '#6a624a'], huis: '#7c979a', dak: '#8fa9ab', oud: '#8a7c62', hout: '#b98548', accent: '#a4672e', hub: '#4f6568', boom: '#38564d', teelt: '#3a574c', plaat: '#7f6240', nieuw: '#6d5c40', zon: '#8fc0d8', zonI: 1.25, hemel: '#6d9ba6', bodem: '#14201f', hemelI: .75, env: .25, nacht: 1, kleur: 0 },
  kleur: { lucht: '#2b6d73', grond: ['#cfc8b8', '#7b7d7e', '#a8584a', '#b9b2a6', '#9b9994', '#86a457', '#5f8a45', '#9dba62', '#b79f6c', '#86a05a', '#8d8172', '#2f6f78', '#a9a59d', '#8d8577'], huis: '#b8765a', dak: '#8f5a48', oud: '#a65a3c', hout: '#d9a866', accent: '#c0803e', hub: '#8b9a98', boom: '#4f7d3a', teelt: '#5d8d45', plaat: '#e2bd85', nieuw: '#b9bf83', zon: '#fff0d6', zonI: 2.9, hemel: '#cfe6f0', bodem: '#6e6c4c', hemelI: 1.0, env: .3, nacht: 0, kleur: 1 },
};
const ROOD = '#ff4a1c', RUST = '#0fa3a3'; // linten: drukker en rustiger
// loopafstand tot 5, 10, 15 en meer minuten: één tint, hoe verder hoe sterker. In de avond juist lichter
export const LOOP = { licht: ['#84b9f3', '#4b8bd4', '#2360ad', '#0f3566'], donker: ['#3a679a', '#5c93cc', '#93c1ec', '#dcedfc'] };
// geluid. niveau: 50 tot 55 dB, 55 tot 60, 60 tot 65, 65 tot 70 en meer. meer en minder: verschil van 1,5 tot 3 dB, 3 tot 5 en meer
export const GELUID = { licht: { niveau: ['#d3a6dc', '#b276c3', '#8d49a5', '#642482', '#3d0a57'], meer: ['#f7966f', '#e04a1c', '#8f2403'], minder: ['#5cbcb8', '#17868a', '#06494d'] }, donker: { niveau: ['#7d5a8f', '#a479ba', '#c99fdc', '#e6c8f3', '#fbeeff'], meer: ['#c4512b', '#ff8357', '#ffc7ad'], minder: ['#23888a', '#4fc3c0', '#b4efea'] } };

// {gzip: base64} wordt een ArrayBuffer, gewone JSON blijft zoals het is
export const pak = async (r) => typeof r.gzip !== 'string' ? r : new Response(new Blob([Uint8Array.from(atob(r.gzip), c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
const ondelta = d => { const o = new Uint32Array(d.length); let v = 0; for (let i = 0; i < d.length; i++) { const z = d[i]; v += (z >>> 1) ^ -(z & 1); o[i] = v; } return o; };

export async function laad(basis, meld) {
  const N = { gebouwen: 'gebouwen.json', grond: 'grond.json', bomen: 'bomen.json', woningen: 'woningen.json', plan: 'plan.json', wegennet: 'wegennet.json', dorp: 'dorp.json', lopen: 'lopen.json', schaduw: 'schaduw.webp', schaduwPlan: 'schaduw-plan.webp', hefbrug: 'hefbrug.json' };
  let af = 0; const D = {}; const totaal = 4e6;
  await Promise.all(Object.entries(N).map(async ([k, f]) => {
    const r = await fetch(basis + f); if (!r.ok) throw new Error(`${f}: ${r.status}`);
    const rd = r.body.getReader(), L = []; for (;;) { const { done, value } = await rd.read(); if (done) break; L.push(value); af += value.length; meld(Math.min(.98, af / totaal), af); }
    const b = new Blob(L);
    D[k] = f.endsWith('.webp') ? await createImageBitmap(b, { imageOrientation: 'flipY' }) : await pak(JSON.parse(await b.text()));
  }));
  return D;
}

function lezer(v) { let o = 0; return { lees: (T, n) => { const a = new T(v.slice(o, o + n * T.BYTES_PER_ELEMENT)); o += n * T.BYTES_PER_ELEMENT; return a; } }; }
const rng = s => () => ((s = Math.imul(s ^ s >>> 15, 1 | s), s = s + Math.imul(s ^ s >>> 7, 61 | s) ^ s, (s ^ s >>> 14) >>> 0) / 4294967296);

export function binnen(p, x, y) { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i], [c, d] = p[j]; if (b > y !== d > y && x < (c - a) * (y - b) / (d - b) + a) r = !r; } return r; }

export async function maakWereld(canvas, D) {
  const P = D.plan, [BW, BH] = P.maat, klein = Math.min(innerWidth, innerHeight) < 700 || /Mobi|Android|iPhone|iPad/.test(navigator.userAgent);
  const R = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.shadowMap.autoUpdate = false; R.toneMapping = THREE.NeutralToneMapping; R.toneMappingExposure = 1;
  const S = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 8, 16000); cam.up.set(0, 0, 1); S.up.set(0, 0, 1);
  const U = { uJaar: { value: 1849 }, uDeel: { value: [0, 0, 0, 0, 0, 1e6] }, uKamer: { value: Array.from({ length: 5 }, () => 0) }, uNacht: { value: 0 }, uKleur: { value: 0 }, uFunctie: { value: 0 }, uSoort: { value: 0 }, uLoop: { value: null }, uLoopAan: { value: 0 }, uLoopM: { value: 1 }, uLoopK: { value: [0, 0, 0, 0].map(() => C('#fff')) }, uGel: { value: null }, uGelH: { value: null }, uGelAan: { value: 0 }, uGelM: { value: 1 }, uGelW: { value: 0 }, uGolf: { value: 0 }, uGelK: { value: Array.from({ length: 11 }, () => C('#fff')) }, uTijd: { value: 0 }, uAO: { value: null }, uAOp: { value: null }, uPlan: { value: 0 }, uMaat: { value: new THREE.Vector2(BW, BH) }, uVak: { value: new THREE.Vector4(...P.planvak) }, uPal: { value: STIJL.karton.grond.map(C) }, uHuis: { value: C('#fff') }, uDak: { value: C('#fff') }, uOud: { value: C('#fff') }, uHout: { value: C('#fff') }, uAccent: { value: C('#fff') }, uHub: { value: C('#fff') }, uNieuw: { value: C('#fff') }, uBoom: { value: C('#fff') } };
  const tex = b => { const t = new THREE.Texture(b); t.flipY = false; t.needsUpdate = true; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; };
  U.uAO.value = tex(D.schaduw); U.uAOp.value = tex(D.schaduwPlan); const lus = []; // wat er elk beeld moet gebeuren

  // ---- licht: één zon met schaduw, hemellicht en een zelfgemaakte studio voor de reflecties
  const zon = new THREE.DirectionalLight('#fff', 3), hemel = new THREE.HemisphereLight('#fff', '#888', 1); S.add(zon, zon.target, hemel);
  zon.target.position.set(BW / 2, BH / 2, 0); zon.position.set(BW / 2 - 1750, BH / 2 - 1250, 1500); zon.castShadow = true;
  const sc = zon.shadow.camera; sc.left = -1950; sc.right = 1950; sc.top = 1500; sc.bottom = -1500; sc.near = 200; sc.far = 5200; zon.shadow.mapSize.setScalar(klein ? 2048 : 4096); zon.shadow.bias = -.0006; zon.shadow.normalBias = 1.2; zon.shadow.radius = 2.2;
  { const st = new THREE.Scene(), m = (c, i) => new THREE.MeshBasicMaterial({ color: C(c).multiplyScalar(i), side: THREE.DoubleSide }); st.add(new THREE.Mesh(new THREE.BoxGeometry(40, 40, 20), m('#5f7f80', .5)));
    for (const [x, y, z, w, h, i] of [[-8, -6, 9, 14, 10, 6], [9, 5, 9, 10, 14, 4]]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m('#ffffff', i)); q.position.set(x, y, z); st.add(q); }
    const g = new THREE.PMREMGenerator(R); S.environment = g.fromScene(st, .03).texture; }

  // ---- hulpjes voor de shaders
  let sleutel = 0; const uniek = m => { const k = 'mq' + ++sleutel; m.customProgramCacheKey = () => k; return m; }; // anders deelt three.js één shader tussen alle materialen
  const inbouw = (m, { vkop = '', v = '', fkop = '', f = '', r = '', e = '' }) => {
    m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + vkop).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + v);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + fkop).replace('#include <color_fragment>', '#include <color_fragment>\n' + f).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + r).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + e); };
    return uniek(m); };
  const diep = (vkop, v) => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + vkop).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + v); }; return uniek(m); };
  const RAMEN = `
    float ras(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    // ramen in de gevel: (aandeel raam, id) uit wereldpositie en gevelrichting
    vec3 raam(vec3 w, vec3 n, float seed){ float u=dot(w.xy,vec2(-n.y,n.x))/2.7, z=(w.z-.7)/3.05; vec2 c=floor(vec2(u,z)), q=fract(vec2(u,z)); vec2 fw=fwidth(vec2(u,z)); float a=smoothstep(.0,.06,min(min(q.x-.22,.8-q.x),min(q.y-.2,.78-q.y))); float ver=clamp(max(fw.x,fw.y)*2.1,0.,1.); return vec3(mix(a,.32,ver), mix(ras(c+seed*91.),.5,ver), ver); }`;

  // geluid: twee kaarten van 5 bij 5 meter, een voor de grond en een met de drukste gevel per huis. Per vak [niveau, verschil] van de vorige en de nieuwe stand
  const GELK = `
    uniform sampler2D uGel,uGelH; uniform float uGelAan,uGelM,uGelW,uGolf; uniform vec3 uGelK[11];
    vec3 geldB(vec4 t){ vec2 q=mix(t.rg,t.ba,uGelM)*255.; return vec3(q.x*.25+20.,(q.y-128.)*.125,step(.5,q.x)); }
    // kleur en dekking bij een niveau g.x en een verschil g.y in dB; a: halve breedte van de rand tussen twee klassen
    vec4 gelkl(vec3 g, vec2 a){ float L=g.x, d=abs(g.y); vec3 n=uGelK[0]; for(int i=1;i<5;i++) n=mix(n,uGelK[i],smoothstep(-a.x,a.x,L-50.-5.*float(i)));
      vec3 v=mix(uGelK[8],uGelK[5],step(0.,g.y)); v=mix(v,mix(uGelK[9],uGelK[6],step(0.,g.y)),smoothstep(-a.y,a.y,d-3.)); v=mix(v,mix(uGelK[10],uGelK[7],step(0.,g.y)),smoothstep(-a.y,a.y,d-5.));
      return vec4(mix(v,n,uGelW),g.z*mix(smoothstep(-a.y,a.y,d-1.5)*smoothstep(46.,50.,max(L,L-g.y)),smoothstep(-a.x,a.x,L-50.),uGelW)); }`;
  // op de grond: de kleur van het geluid, met ringen die van de weg af lopen
  const gelGrond = `if(uGelAan>.004){ vec3 g=geldB(texture2D(uGel,vW.xy/uMaat)); vec2 a=max(fwidth(g.xy)*.75,vec2(.05)); vec4 c=gelkl(g,a); float gr=dot(diffuseColor.rgb,vec3(.3,.6,.1)); diffuseColor.rgb=vK==11?mix(diffuseColor.rgb,vec3(.25,.31,.31),uGelAan*.82*(1.-uNacht)):mix(diffuseColor.rgb,vec3(gr*.55+.36),uKleur*uGelAan*.8);
          float w=fract(g.x*.3+uTijd*.42), r=smoothstep(0.,.10,w)*smoothstep(.34,.10,w)*smoothstep(.45,.12,a.x*.3); vec3 k=c.rgb*mix(.72,1.,ao)*(1.+uGolf*r*mix(.20,.55,uNacht)); diffuseColor.rgb=mix(diffuseColor.rgb,k,c.a*uGelAan*(vK==11?.45:vK==1?.92:.8)); }`;

  // ---- ondergrond
  { const b = lezer(D.grond), [nv, ni] = b.lees(Uint32Array, 2), x = b.lees(Uint16Array, nv), y = b.lees(Uint16Array, nv), z = b.lees(Int16Array, nv), k = b.lees(Uint8Array, nv); D.grond = null;
    const pos = new Float32Array(nv * 3), nrm = new Int8Array(nv * 4); for (let i = 0; i < nv; i++) { pos[i * 3] = x[i] * P.q - P.shift * P.q; pos[i * 3 + 1] = y[i] * P.q - P.shift * P.q; pos[i * 3 + 2] = z[i] * P.q; nrm[i * 4 + 2] = 127; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 4, true)); g.setAttribute('klasse', new THREE.BufferAttribute(k, 1)); g.setIndex(new THREE.BufferAttribute(ondelta(b.lees(Uint32Array, ni)), 1));
    const m = inbouw(new THREE.MeshStandardMaterial({ roughness: .95, metalness: 0, side: THREE.DoubleSide }), {
      vkop: 'attribute float klasse; flat varying int vK; varying vec3 vW;', v: 'vK=int(klasse+.5); vW=position;',
      fkop: 'flat varying int vK; varying vec3 vW; uniform vec3 uPal[14]; uniform sampler2D uAO,uAOp; uniform vec2 uMaat; uniform vec4 uVak; uniform float uPlan,uTijd,uNacht,uJaar,uKleur;' + GELK,
      f: `float ao=texture2D(uAO,vW.xy/uMaat).r; vec2 q=(vW.xy-uVak.xy)/(uVak.zw-uVak.xy); if(all(greaterThan(q,vec2(0.)))&&all(lessThan(q,vec2(1.)))) ao=mix(ao,texture2D(uAOp,q).r,uPlan);
          ao=mix(1.,ao,clamp((uJaar-1870.)/130.,.08,1.)); diffuseColor.rgb=uPal[vK]; if(vK!=11) diffuseColor.rgb*=mix(.42,1.04,pow(ao,1.25)); ${gelGrond}`,
      r: 'if(vK==11) roughnessFactor=.13;' });
    const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.frustumCulled = false; S.add(o); }

  // ---- bestaande gebouwen: groeien op bouwjaar, verdwijnen per kamer
  const GKOP = 'attribute vec4 info; varying vec4 vI; varying vec3 vW; uniform float uJaar; uniform float uKamer[5];', GV = `
      float jr=info.x+1800.; float gr=smoothstep(jr-.5,jr+2.5,uJaar); int lt=int(info.y+.5); if(lt>=1&&lt<=5) gr*=1.-uKamer[lt-1]; transformed.z*=gr; if(gr<.002) transformed=vec3(0.,0.,-20.); vI=info; vW=transformed;`;
  { const b = lezer(D.gebouwen), [nv, ni] = b.lees(Uint32Array, 2), x = b.lees(Uint16Array, nv), y = b.lees(Uint16Array, nv), z = b.lees(Uint16Array, nv), A = [0, 1, 2, 3].map(() => b.lees(Uint8Array, nv)); D.gebouwen = null;
    const pos = new Float32Array(nv * 3), inf = new Uint8Array(nv * 4); for (let i = 0; i < nv; i++) { pos[i * 3] = (x[i] - P.shift) * P.q; pos[i * 3 + 1] = (y[i] - P.shift) * P.q; pos[i * 3 + 2] = z[i] * P.q; for (let j = 0; j < 4; j++) inf[i * 4 + j] = A[j][i]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('info', new THREE.BufferAttribute(inf, 4)); g.setIndex(new THREE.BufferAttribute(ondelta(b.lees(Uint32Array, ni)), 1));
    const m = inbouw(new THREE.MeshStandardMaterial({ roughness: .88, flatShading: true, side: THREE.DoubleSide }), {
      vkop: GKOP, v: GV, fkop: RAMEN + 'varying vec4 vI; varying vec3 vW; uniform vec3 uHuis,uDak,uOud,uLoopK[4]; uniform vec2 uMaat; uniform sampler2D uLoop; uniform float uNacht,uKleur,uFunctie,uJaar,uSoort,uLoopAan,uLoopM; ' + GELK + ' vec3 lkl(float m){ return m<.1?uLoopK[0]:m<.2?uLoopK[1]:m<.3?uLoopK[2]:uLoopK[3]; }',
      f: `vec3 wn=normalize(cross(dFdx(vW),dFdy(vW))); float dak=smoothstep(.25,.6,abs(wn.z)), sd=vI.w/255.; vec3 k=mix(uHuis,uDak,dak);
          if(uKleur>.5){ vec3 st=mix(vec3(.62,.33,.23),vec3(.80,.66,.50),step(.55,sd)); st=mix(st,vec3(.86,.84,.79),step(.86,sd)); vec3 dk=mix(vec3(.45,.22,.16),vec3(.30,.31,.33),step(.5,fract(sd*7.))); dk=mix(dk,vec3(.56,.56,.55),step(.96,abs(wn.z))); k=mix(st,dk,dak); }
          k*=1.-.07*sd; if(vI.y>6.5) k=mix(uOud,uOud*1.06,dak); int fn=int(vI.z+.5);
          vec4 lp=texture2D(uLoop,vW.xy/uMaat); if(uLoopAan>.01&&fn==0&&(vI.y<.5||vI.y>5.5)){ float ma=mix(smoothstep(.15,.4,lp.g),smoothstep(.15,.4,lp.a),uLoopM); k=mix(k,mix(lkl(lp.r),lkl(lp.b),uLoopM)*mix(.84,1.03,dak)*(1.-.05*sd),uLoopAan*ma); }
          float gl=0.; if(uGelAan>.004){ k=mix(k,vec3(dot(k,vec3(.3,.6,.1))*.5+.42)*(dak*.12+.9),uKleur*uGelAan*.85); if(fn==0&&(vI.y<.5||vI.y>5.5)){ vec4 c=gelkl(geldB(texture2D(uGelH,vW.xy/uMaat)),vec2(.01)); gl=c.a*uGelAan; k=mix(k,c.rgb*mix(.86,1.05,dak)*(1.-.05*sd),gl); } }
          if(uFunctie>.01&&fn>0&&fn<5&&(uSoort<.5||(fn==int(uSoort+.5)&&lp.a>.75))){ vec3 c=fn==1?vec3(.98,.72,.10):fn==2?vec3(.05,.50,.52):fn==3?vec3(.52,.62,.60):vec3(.20,.36,.62); k=mix(k,c*mix(.8,1.1,dak),uFunctie*(fn==3?.6:.95)); }
          vec3 rm=raam(vW,wn,sd); float gv=1.-dak; k*=mix(1.,mix(1.,.45,uKleur*.9+uNacht*.35),rm.x*gv); k*=mix(mix(.62,1.,smoothstep(0.,8.,vW.z)),1.,dak); float vers=1.-smoothstep(0.,3.,uJaar-(vI.x+1800.)); k=mix(k,vec3(.95,.62,.25),vers*.8); diffuseColor.rgb=k;`,
      e: `float brand=mix(step(.56,rm.y),.5,rm.z)*(vI.y<.5||vI.y>5.5?1.:.35)*(1.-uGelAan*.7); totalEmissiveRadiance+=uNacht*gv*rm.x*brand*mix(vec3(1.,.60,.24),vec3(1.,.80,.52),fract(rm.y*9.))*1.15+diffuseColor.rgb*gl*mix(.10,.55,uNacht);` });
    const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.customDepthMaterial = diep(GKOP, GV); S.add(o); }

  // ---- de nieuwe wijk: houten volumes, verdiepingen als fineerlagen
  const HV = 3.1;
  // per blok van de wijk staat in een kleine textuur hoe hoog het is, of het gekozen is en welke kleur het heeft. Zo groeit een blok zonder de vorm opnieuw te maken
  const NB = P.blokken.length, BT = new Float32Array(NB * 8), blokTex = new THREE.DataTexture(BT, NB, 2, THREE.RGBAFormat, THREE.FloatType); P.blokken.forEach((b, i) => BT[i * 4] = b.l); blokTex.needsUpdate = true; U.uBlok = { value: blokTex }; U.uKies = { value: C('#ff5a2a') };
  const WKOP = 'attribute vec4 blok; attribute vec4 leg; varying vec3 vW; varying vec4 vB; varying vec4 vKl; varying float vKz; uniform float uDeel[6]; uniform highp sampler2D uBlok;', WV = `
      float g=clamp((uDeel[int(blok.w+.5)]-blok.x)/max(blok.y,1.),0.,1.); g=g*g*(3.-2.*g); float hg=leg.x; vKl=vec4(0.); vKz=0.;
      if(leg.z>.5){ ivec2 bi=ivec2(int(leg.z-.5),0); vec4 b0=texelFetch(uBlok,bi,0); hg=b0.x*${HV}; vKz=b0.y; vKl=texelFetch(uBlok,bi+ivec2(0,1),0); g=max(g,b0.z); }
      transformed.z*=g*hg; if(g<.002||hg<.3) transformed=vec3(0.,0.,-20.); vW=transformed; vB=vec4(blok.z,hg*g,leg.y,g);`;
  const houtMat = () => inbouw(new THREE.MeshStandardMaterial({ roughness: .62, flatShading: true, side: THREE.DoubleSide }), {
    vkop: WKOP, v: WV, fkop: RAMEN + 'varying vec3 vW; varying vec4 vB; varying vec4 vKl; varying float vKz; uniform vec3 uHout,uAccent,uHub,uKies; uniform vec2 uMaat; uniform float uNacht;' + GELK,
    f: `vec3 wn=normalize(cross(dFdx(vW),dFdy(vW))); float dak=smoothstep(.4,.7,abs(wn.z)); vec3 k=vB.x>1.5?uHub:vB.x>.5?uAccent:uHout; k=mix(mix(k,vKl.rgb,vKl.a),uKies,vKz*.62); k*=.93+.14*vB.z; float nerf=sin((vW.x*.9+sin(vW.y*.35)*1.6)*2.1)*.5+.5; k*=mix(1.,.93+.09*nerf,dak*step(vB.x,1.5));
        float lz=vW.z/${HV}, fz=fract(lz), ln=1.-smoothstep(.0,.09+fwidth(lz),min(fz,1.-fz)); k*=mix(1.-.34*ln*(1.-smoothstep(.2,.7,fwidth(lz))),1.,dak); vec3 rm=raam(vW,wn,vB.z); float gv=(1.-dak)*step(vB.x,1.5); k*=mix(1.,.62,rm.x*gv); k*=mix(mix(.7,1.,smoothstep(0.,7.,vW.z)),1.04,dak); if(uGelAan*uGelW>.004){ vec4 c=gelkl(geldB(texture2D(uGel,(vW.xy+wn.xy*4.)/uMaat)),vec2(.12)); k=mix(k,c.rgb*(1.-.3*rm.x*gv),c.a*uGelAan*uGelW*(1.-dak)*.92); } diffuseColor.rgb=k;`,
    e: `totalEmissiveRadiance+=uNacht*gv*rm.x*mix(step(.42,rm.y),.6,rm.z)*vec3(1.,.66,.30)*1.5;` });
  const HOUT = houtMat(), HOUTD = diep(WKOP, WV);
  const prisma = L => { // L: [{p:[[x,y]..], lagen, w, cum, soort, zaad, k}]. Binnen deelgebied k is een blok aan de beurt na cum woningen. Eigen stukken staan er altijd
    const pos = [], bl = [], lg = []; const zet = (x, y, z, q) => { pos.push(x, y, z); bl.push(q.cum, q.w, q.soort, q.eigen ? 5 : q.k); lg.push(q.lagen * HV, q.zaad, q.nr || 0, 0); };
    for (const q of L) { const p = q.p, V = p.map(([x, y]) => new THREE.Vector2(x, y)); for (const t of THREE.ShapeUtils.triangulateShape(V, [])) for (const i of t) zet(p[i][0], p[i][1], 1, q); p.forEach((a, i) => { const b = p[(i + 1) % p.length]; zet(...a, 0, q); zet(...b, 0, q); zet(...b, 1, q); zet(...a, 0, q); zet(...b, 1, q); zet(...a, 1, q); }); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('blok', new THREE.Float32BufferAttribute(bl, 4)); g.setAttribute('leg', new THREE.Float32BufferAttribute(lg, 4)); return g; };
  const wijk = (() => { const teller = P.kamers.map(() => 0), rn = rng(7); return P.blokken.map((b, i) => { const cum = teller[b.k]; teller[b.k] += b.w; return { nr: i + 1, k: b.k, p: b.p, lagen: b.l, w: Math.max(b.w, 6), cum: cum + 1, soort: b.s === 'hub' ? 2 : b.s === 'accent' ? 1 : 0, zaad: rn(), x: b.p.reduce((s, q) => s + q[0], 0) / b.p.length, y: b.p.reduce((s, q) => s + q[1], 0) / b.p.length }; }); })();
  { const o = new THREE.Mesh(prisma(wijk), HOUT); o.customDepthMaterial = HOUTD; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; S.add(o); }
  // inlegplaat per kamer met groen, straten, water en binnenhoven uit het stedenbouwkundig plan
  const inVlak = (p, x, y) => binnen(p[0], x, y) && !p.slice(1).some(r => binnen(r, x, y)), LAAG = { groen: 1, weg: 2, water: 3, hof: 4 };
  const platen = P.kamers.map((k, ki) => { const pos = [], lg = [], bij = (p, l) => { const V = p.map(r => r.map(q => new THREE.Vector2(...q))), A = V.flat(); for (const t of THREE.ShapeUtils.triangulateShape(V[0], V.slice(1))) { const [a, b, c] = t.map(i => A[i]), om = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0; for (const q of om ? [a, c, b] : [a, b, c]) { pos.push(q.x, q.y, 0); lg.push(l); } } };
    bij([k.p], 0); for (const s of ['groen', 'weg', 'water', 'hof']) for (const g of P.grond) if (g.k === ki && g.s === s) bij(g.p, LAAG[s]); // in tekenvolgorde: zonder dieptebuffer ligt de laatste boven
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('laag', new THREE.Float32BufferAttribute(lg, 1)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 2 ? 1 : 0), 3));
    const m = inbouw(new THREE.MeshStandardMaterial({ roughness: .9, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }), { vkop: 'attribute float laag; flat varying int vL; varying vec3 vW;', v: 'vW=position; vL=int(laag+.5);', fkop: 'flat varying int vL; varying vec3 vW; uniform sampler2D uAOp; uniform vec4 uVak; uniform vec3 uNieuw,uBoom,uPal[14];', f: 'vec3 gk=mix(uPal[6],uBoom,.45), kk=vL==1?gk:vL==2?mix(uPal[3],uNieuw,.3):vL==3?uPal[11]:vL==4?mix(gk,uNieuw,.45):gk; diffuseColor.rgb=kk*(vL==3?1.:mix(.45,1.05,pow(texture2D(uAOp,(vW.xy-uVak.xy)/(uVak.zw-uVak.xy)).r,1.2)));', r: 'if(vL==3) roughnessFactor=.13;' });
    const o = new THREE.Mesh(g, m); o.position.z = .3; o.receiveShadow = true; o.visible = false; S.add(o); return o; });

  // ---- bouwvelden: omlijning van wat je kiest en een groene plaat als een bouwveld park wordt
  const strook = (p, b) => { const n = p.length, V = p.map((q, i) => { const a = p[(i + n - 1) % n], c = p[(i + 1) % n], u = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1, w = Math.hypot(c[0] - q[0], c[1] - q[1]) || 1, n1 = [(q[1] - a[1]) / u, (a[0] - q[0]) / u], n2 = [(c[1] - q[1]) / w, (q[0] - c[0]) / w], m = [n1[0] + n2[0], n1[1] + n2[1]], s = 2 / Math.max(1, m[0] ** 2 + m[1] ** 2); return [[q[0] - m[0] * s * b * .3, q[1] - m[1] * s * b * .3], [q[0] + m[0] * s * b * .7, q[1] + m[1] * s * b * .7]]; }), P3 = [];
    for (let i = 0; i < n; i++) { const [a, d] = V[i], [b2, c] = V[(i + 1) % n]; for (const q of [a, c, b2, a, d, c]) P3.push(q[0], q[1], 0); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P3, 3)); return g; };
  const lijnM = [['#0d2b2d', 1], ['#0d2b2d', .4], ['#e63a0e', .95]].map(([c, o]) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide })); // gekozen, aangewezen, buiten de regels
  const parkM = new THREE.MeshStandardMaterial({ roughness: .95, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 });
  const velden = new Map(P.velden.map(v => { const lijn = new THREE.Mesh(strook(v.p, 2.4), lijnM[0]), park = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(v.p.map(q => new THREE.Vector2(...q)))), parkM); lijn.position.z = .95; lijn.renderOrder = 3; park.position.z = .42; park.renderOrder = 1; park.receiveShadow = true; lijn.visible = park.visible = false; S.add(lijn, park); return [v.n, { ...v, lijn, park, x: v.p.reduce((s, q) => s + q[0], 0) / v.p.length, y: v.p.reduce((s, q) => s + q[1], 0) / v.p.length }]; }));

  // ---- bomen
  const bol = new THREE.IcosahedronGeometry(1, 0); bol.scale(1, 1, 1.2); bol.translate(0, 0, 1.35);
  const bomenMat = new THREE.MeshStandardMaterial({ roughness: .95, flatShading: true });
  const NUL = new THREE.Matrix4().makeScale(0, 0, 0), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V3 = new THREE.Vector3(), Sc = new THREE.Vector3(), Zas = new THREE.Vector3(0, 0, 1);
  let bomen, nieuweBomen, bomenIn, bomenWeg; { const b = lezer(D.bomen), [n] = b.lees(Uint32Array, 1), x = b.lees(Uint16Array, n), y = b.lees(Uint16Array, n), r = b.lees(Uint8Array, n), s = b.lees(Uint8Array, n), rn = rng(3); bomen = new THREE.InstancedMesh(bol, bomenMat, n); bomenIn = { x, y, r, s };
    for (let i = 0; i < n; i++) { const q = r[i] / 40; bomen.setMatrixAt(i, M4.compose(V3.set((x[i] - P.shift) * P.q, (y[i] - P.shift) * P.q, 0), Q.setFromAxisAngle(Zas, rn() * 6), Sc.set(q, q, q * (.85 + rn() * .5)))); } bomen.castShadow = bomen.receiveShadow = true; bomen.frustumCulled = false; S.add(bomen);
    // bestaande bomen die in een nieuw blok, straat of water zouden staan
    const groen = P.kamers.map((_, ki) => P.grond.filter(g => g.k === ki && (g.s === 'groen' || g.s === 'hof'))); bomenWeg = []; for (let i = 0; i < n; i++) { const X = (x[i] - P.shift) * P.q, Y = (y[i] - P.shift) * P.q; if (X < P.planvak[0] || X > P.planvak[2] || Y < P.planvak[1] || Y > P.planvak[3]) continue; const ki = P.kamers.findIndex(k => binnen(k.p, X, Y)); if (ki >= 0 && !groen[ki].some(g => inVlak(g.p, X, Y))) { const m = new THREE.Matrix4(); bomen.getMatrixAt(i, m); bomenWeg.push({ i, ki, m, weg: false }); } }
    // voor elk huishouden een nieuwe boom (motie van de raad), in het openbaar groen en de binnenhoven
    const J = []; P.kamers.forEach((k, ki) => { const xs = k.p.map(q => q[0]), ys = k.p.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), B = P.blokken.filter(b => b.k === ki), L = []; for (let t = 0; L.length < k.won && t < k.won * 90; t++) { const px = x0 + rn() * (x1 - x0), py = y0 + rn() * (y1 - y0), ruim = t < k.won * 45 ? 20 : 8; if (!groen[ki].some(g => inVlak(g.p, px, py)) || L.some(q => (q[0] - px) ** 2 + (q[1] - py) ** 2 < ruim) || B.some(b => [[0, 0], [2.4, 0], [-2.4, 0], [0, 2.4], [0, -2.4]].some(([a, c]) => binnen(b.p, px + a, py + c)))) continue; L.push([px, py, 1.3 + rn() * 1.3, ki, rn()]); } J.push(...L); });
    nieuweBomen = new THREE.InstancedMesh(bol, bomenMat, J.length); nieuweBomen.J = J; nieuweBomen.castShadow = true; nieuweBomen.frustumCulled = false; S.add(nieuweBomen); }
  const parkBomen = new THREE.InstancedMesh(bol, bomenMat, 1500); parkBomen.count = 0; parkBomen.castShadow = true; parkBomen.frustumCulled = false; S.add(parkBomen);

  // bouwvelden die park worden: een groene plaat met bomen, zodra dat deel van de wijk aan de beurt is
  let nuDeel = P.kamers.map(() => 0), parken = [], parkStand = ''; const tekenParken = () => { const L = parken.filter(n => { const k = velden.get(n).k; return nuDeel[k] > .4; }); if (L.join() === parkStand) return; parkStand = L.join(); let n = 0;
    for (const [nr, v] of velden) { v.park.visible = L.includes(nr); if (!v.park.visible) continue; const rn = rng(nr * 97), xs = v.p.map(q => q[0]), ys = v.p.map(q => q[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), B = Math.max(...xs) - x0, H = Math.max(...ys) - y0, G = []; for (let t = 0; t < 900 && n < 1500; t++) { const x = x0 + rn() * B, y = y0 + rn() * H; if (!binnen(v.p, x, y) || G.some(q => (q[0] - x) ** 2 + (q[1] - y) ** 2 < 46)) continue; G.push([x, y]); const s = 1.6 + rn() * 1.7; parkBomen.setMatrixAt(n++, M4.compose(V3.set(x, y, .4), Q.setFromAxisAngle(Zas, rn() * 6), Sc.set(s, s, s * (.9 + rn() * .4)))); } }
    parkBomen.count = n; parkBomen.instanceMatrix.needsUpdate = true; vuil = Math.max(vuil, 2); };
  // wat je aan de wijk verandert, beweegt soepel naar zijn nieuwe stand. lagen: per blok, kleur: per blok [r, g, b, hoeveel], kies: per blok 0 tot 1, L: nummers van bouwvelden die park zijn, golf: van zuid naar noord in plaats van alles tegelijk
  const doel = BT.slice(), wacht = new Float32Array(NB); let beweegt = false; const zetWijk = (lagen, kleur, kies, L, golf) => { for (let i = 0; i < NB; i++) { if (golf && lagen[i] !== doel[i * 4]) wacht[i] = (wijk[i].y - P.planvak[1]) / (P.planvak[3] - P.planvak[1]) * 1.1; doel[i * 4] = lagen[i]; doel[i * 4 + 1] = kies[i]; const k = kleur[i], o = (NB + i) * 4; if (k) doel.set(k, o); else doel[o + 3] = 0; } beweegt = true; parken = L; tekenParken(); };
  // blokken die er eerder moeten staan dan hun beurt, zoals een school die al open is
  const zetEerst = E => { for (let i = 0; i < NB; i++) { const v = E.has(i) ? 1 : 0; if (doel[i * 4 + 2] !== v) { doel[i * 4 + 2] = v; beweegt = true; } } }, staat = (i, deel = 1) => BT[i * 4 + 2] > .5 || U.uDeel.value[wijk[i].k] >= wijk[i].cum + wijk[i].w * deel;
  const beweeg = dt => { beweegt = false; const s = 1 - Math.exp(-dt * 11); let h = false; for (let i = 0; i < NB; i++) if (wacht[i] > 0) { wacht[i] -= dt; beweegt = true; }
    for (let i = 0; i < doel.length; i++) { const v = doel[i] - BT[i], hoog = i < NB * 4 && i % 4 === 0; if (!v || hoog && wacht[i / 4] > 0) continue; if (Math.abs(v) < .004) BT[i] = doel[i]; else { BT[i] += v * s; beweegt = true; } if (hoog || i < NB * 4 && i % 4 === 2) h = true; } blokTex.needsUpdate = true; if (h) vuil = Math.max(vuil, 2); };
  const lijnen = (gekozen, wijst, mis) => { for (const [n, v] of velden) { const m = n === gekozen ? 0 : mis.has(n) ? 2 : n === wijst ? 1 : -1; v.lijn.visible = m >= 0; if (m >= 0) v.lijn.material = lijnM[m]; } };

  // omlijning van een heel deelgebied
  const kamerLijn = P.kamers.map(k => { const o = new THREE.Mesh(strook(k.p, 5), lijnM[0]); o.position.z = .97; o.renderOrder = 3; o.visible = false; S.add(o); return o; }), toonKamer = i => kamerLijn.forEach((o, j) => o.visible = j === i);

  // ---- loopafstand: een kaart van 5 bij 5 meter met minuten en of er een huis staat. Bestaande huizen lezen er hun kleur uit. De vorige kaart blijft erbij, zodat de kleur soepel overgaat
  const LB = BW / 5, LH = BH / 5, LT = new Uint8Array(LB * LH * 4), loopTex = new THREE.DataTexture(LT, LB, LH); loopTex.magFilter = loopTex.minFilter = THREE.LinearFilter; loopTex.needsUpdate = true; U.uLoop.value = loopTex; let loopDoel = 0;
  // kaart: per vak [minuten × 5,1, 0 niets | 128 huis | 255 bestemming]. null: geen kleuren
  const zetLoop = kaart => { loopDoel = kaart ? 1 : 0; if (!kaart) return; const vers = U.uLoopAan.value < .02; for (let i = 0, j = 0; i < LT.length; i += 4, j += 2) { LT[i] = vers ? kaart[j] : LT[i + 2]; LT[i + 1] = vers ? kaart[j + 1] : LT[i + 3]; LT[i + 2] = kaart[j]; LT[i + 3] = kaart[j + 1]; } loopTex.needsUpdate = true; U.uLoopM.value = vers ? 1 : 0; };
  lus.push(dt => { const a = U.uLoopAan, m = U.uLoopM; a.value = Math.abs(loopDoel - a.value) < .01 ? loopDoel : a.value + (loopDoel - a.value) * Math.min(1, dt * 6); m.value = Math.min(1, m.value + dt * 1.8); });
  // ---- geluid: kaarten van [niveau (dB - 20) x 4, verschil x 8 + 128] voor de grond en voor de huizen. null: geen kleuren
  const [gelT, gelHT] = [THREE.LinearFilter, THREE.NearestFilter].map(f => { const t = new THREE.DataTexture(new Uint8Array(LB * LH * 4), LB, LH); t.magFilter = t.minFilter = f; t.needsUpdate = true; return t; }); U.uGel.value = gelT; U.uGelH.value = gelHT; let gelDoel = 0, gelW = 0;
  const zetGeluid = (grond, huis) => { gelDoel = grond ? 1 : 0; if (!grond) return; const vers = U.uGelAan.value < .02; for (const [t, K] of [[gelT, grond], [gelHT, huis]]) { const A = t.image.data; for (let i = 0, j = 0; i < A.length; i += 4, j += 2) { A[i] = vers ? K[j] : A[i + 2]; A[i + 1] = vers ? K[j + 1] : A[i + 3]; A[i + 2] = K[j]; A[i + 3] = K[j + 1]; } t.needsUpdate = true; } U.uGelM.value = vers ? 1 : 0; if (vers) U.uGelW.value = gelW; }, toonNiveau = aan => { gelW = aan ? 1 : 0; };
  U.uGolf.value = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1;
  lus.push(dt => { for (const [u, d] of [[U.uGelAan, gelDoel], [U.uGelW, gelW]]) u.value = Math.abs(d - u.value) < .01 ? d : u.value + (d - u.value) * Math.min(1, dt * 6); U.uGelM.value = Math.min(1, U.uGelM.value + dt * 1.8); });
  // een looproute als lint over de grond, en vaag waar er een gebouw voor staat
  const routeM = [[1, true], [.38, false]].map(([o, t]) => new THREE.MeshBasicMaterial({ color: '#e63a0e', transparent: true, opacity: o, depthTest: t, depthWrite: false, side: THREE.DoubleSide })), routeO = routeM.map((m, i) => { const o = new THREE.Mesh(new THREE.BufferGeometry(), m); o.frustumCulled = false; o.renderOrder = 5 - i; o.visible = false; S.add(o); return o; });
  const zetRoute = L => { for (const o of routeO) o.visible = !!L; if (!L) return; const pos = [], b = 2.6, n = L.length; for (let i = 0; i + 1 < n; i++) { const [ax, ay] = L[i], [cx, cy] = L[i + 1], l = Math.hypot(cx - ax, cy - ay) || 1, u = -(cy - ay) / l * b, v = (cx - ax) / l * b; pos.push(ax + u, ay + v, 0, ax - u, ay - v, 0, cx - u, cy - v, 0, ax + u, ay + v, 0, cx - u, cy - v, 0, cx + u, cy + v, 0); }
    for (const [x, y, r] of [...L.slice(1, -1).map(q => [...q, b]), [...L[0], 5.5], [...L[n - 1], 5.5]]) for (let j = 0; j < 12; j++) { const p = j * Math.PI / 6, q = p + Math.PI / 6; pos.push(x, y, 0, x + Math.cos(p) * r, y + Math.sin(p) * r, 0, x + Math.cos(q) * r, y + Math.sin(q) * r, 0); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); routeO[0].geometry.dispose(); for (const o of routeO) { o.geometry = g; o.position.z = 1.35; } };

  // ---- spoor
  { const g = [], mt = new THREE.MeshStandardMaterial({ color: '#6b6a66', roughness: .5, metalness: .4 }); for (const l of P.spoor) for (let i = 1; i < l.length; i++) g.push([l[i - 1], l[i]]); const o = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 2.2, .5), mt, g.length); g.forEach(([a, b], i) => { const dx = b[0] - a[0], dy = b[1] - a[1]; o.setMatrixAt(i, M4.compose(V3.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, .3), Q.setFromAxisAngle(Zas, Math.atan2(dy, dx)), Sc.set(Math.hypot(dx, dy) + .5, 1, 1))); }); S.add(o); }

  // ---- berkenplaat, tafel
  const plaatM = new THREE.MeshStandardMaterial({ roughness: .7 });
  { const c = document.createElement('canvas'); c.width = 4096; c.height = 128; const x = c.getContext('2d'), rn = rng(5); for (let l = 0; l < 9; l++) { const y = l * 128 / 9; x.fillStyle = l % 2 ? '#a97a44' : '#ffffff'; x.fillRect(0, y, 4096, 15); for (let i = 0; i < 420; i++) { x.fillStyle = `rgba(90,55,20,${rn() * .11})`; x.fillRect(rn() * 4096, y + rn() * 13, 20 + rn() * 160, 1 + rn() * 1.5); } }
    const mk = tekst => { const d = document.createElement('canvas'); d.width = 4096; d.height = 128; const q = d.getContext('2d'); q.drawImage(c, 0, 0); if (tekst) { q.font = '700 84px Overpass, sans-serif'; q.textBaseline = 'middle'; q.fillStyle = 'rgba(60,32,10,.86)'; q.fillText(tekst, 110, 70); q.textAlign = 'right'; q.fillText('1 : 2500', 3986, 70); } const t = new THREE.CanvasTexture(d); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
    const H = 78, wand = (w, tekst) => { const m = plaatM.clone(); m.map = mk(tekst); return [new THREE.PlaneGeometry(w, H), m]; };
    const zet = ([g, m], x0, y0, hoek) => { const o = new THREE.Mesh(g, m); o.rotation.set(Math.PI / 2, 0, 0); const h = new THREE.Group(); h.add(o); h.rotation.z = hoek; h.position.set(x0, y0, -H / 2 - .06); S.add(h); wanden.push(m); }; const wanden = []; zet(wand(BW, 'Waddinxveen'), BW / 2, 0, 0); zet(wand(BH), BW, BH / 2, Math.PI / 2); zet(wand(BW), BW / 2, BH, Math.PI); zet(wand(BH), 0, BH / 2, -Math.PI / 2); S.userData.wanden = wanden;
    // tafel met zachte schaduw onder de plaat
    const s = document.createElement('canvas'); s.width = s.height = 512; const y = s.getContext('2d'); y.filter = 'blur(26px)'; y.fillStyle = '#000'; y.fillRect(150, 146, 212, 220); const t = new THREE.CanvasTexture(s), m = new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: .55, depthWrite: false, toneMapped: false }), o = new THREE.Mesh(new THREE.PlaneGeometry(BW * 512 / 212, BH * 512 / 220), m); o.position.set(BW / 2 + 60, BH / 2 + 60, -H - 40); S.add(o); }

  // ---- hefbrug (Blender-model)
  const HB = { x: 1539.4, y: 819.4, hoek: -.148 }, brug = new THREE.Group(), deel = {}; brug.position.set(HB.x, HB.y, .62); brug.rotation.z = HB.hoek; S.add(brug);
  { const g = await new GLTFLoader().parseAsync(D.hefbrug, ''); g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); for (const o of [...g.scene.children]) { deel[o.name] = o; brug.add(o); } const sb = deel.slagboom; brug.remove(sb); deel.bomen = [];
    for (const [x, y, d] of [[-31, -5.4, 1], [31, 5.4, -1]]) { const p = new THREE.Group(), q = sb.clone(); p.position.set(x, y, 1.1); p.rotation.z = d > 0 ? 0 : Math.PI; p.add(q); brug.add(p); deel.bomen.push(q); } }
  const seinen = [-31, 31].map(x => { const o = new THREE.Mesh(new THREE.SphereGeometry(.9, 12, 8), new THREE.MeshStandardMaterial({ color: '#300', emissive: '#ff2a10', emissiveIntensity: 0 })); o.position.set(x, x < 0 ? -6.6 : 6.6, 3.4); brug.add(o); return o; });
  const zetHef = (h, boom, rood) => { if (open !== h > .4) { open = h > .4; tekenLinten.nog = true; } deel.val.position.z = h; for (const n of ['contra_west', 'contra_oost']) deel[n].position.z = 38 - h; deel.kabel_val.position.z = h; deel.kabel_val.scale.z = 43.4 - h; deel.kabel_contra.position.z = 40.4 - h; deel.kabel_contra.scale.z = 3 + h; deel.bomen.forEach(q => q.rotation.x = (1 - boom) * 1.45); seinen.forEach((s, i) => s.material.emissiveIntensity = rood ? 3.5 : 0); };

  // ---- schip
  const schip = new THREE.Group(); { const mt = (c, r = .6) => new THREE.MeshStandardMaterial({ color: c, roughness: r }), b = (w, d, h, x, z, c) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, d, h), mt(c)); o.position.set(x, 0, z); o.castShadow = true; schip.add(o); }; b(78, 9, 3, 0, .4, '#1b2b30'); b(77, 8.4, .4, 0, 2.1, '#8a2c1c'); b(56, 7, 2, 4, 3.1, '#d8d3c6'); b(9, 6.6, 4.2, -31, 4.2, '#f4f2ec'); b(5, 5.6, 2.4, -30, 7.4, '#cfdcdc'); b(4, 5, 1.4, 35, 2.6, '#1b2b30'); schip.visible = false; S.add(schip); }

  // ---- verkeer: auto's, linten met extra ritten
  const wagen = (() => { const g = new THREE.BufferGeometry(), P = [], N = []; for (const [l, b, h, x, z] of [[1, 1, .52, 0, -.24], [.52, .86, .48, -.06, .26]]) { const q = new THREE.BoxGeometry(l, b, h).translate(x, 0, z).toNonIndexed(); P.push(...q.attributes.position.array); N.push(...q.attributes.normal.array); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g; })();
  const NA = 1400, autos = new THREE.InstancedMesh(wagen, new THREE.MeshStandardMaterial({ roughness: .35, metalness: .05 }), NA); autos.count = 0; autos.frustumCulled = false; autos.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(NA * 3), 3); autos.castShadow = false; S.add(autos);
  autos.material.onBeforeCompile = s => { s.uniforms.uNacht = U.uNacht; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNacht;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=diffuseColor.rgb*(.12+uNacht*1.9);'); };
  const NL = 5200, maakLint = kleur => { const m = new THREE.MeshStandardMaterial({ color: kleur, roughness: .55, emissive: kleur, emissiveIntensity: .18, transparent: true }), L = [new THREE.BoxGeometry(1, 1, 1), new THREE.CylinderGeometry(.5, .5, 1, 14).rotateX(Math.PI / 2)].map(g => { const o = new THREE.InstancedMesh(g, m, NL); o.renderOrder = 2; /* na de inlegplaten */ o.count = 0; o.frustumCulled = false; o.receiveShadow = true; S.add(o); return o; }); return { lint: L[0], knik: L[1], m }; }, linten = [maakLint(ROOD), maakLint(RUST)];
  const breed = f => Math.abs(f) < 40 ? 0 : Math.sign(f) * (1.6 + Math.sqrt(Math.min(6000, Math.abs(f))) * .3); let zoom = 1; // min is rustiger
  const knip = (a, b, c, d) => { let u = 0, w = 1; for (const [p, q] of [[a - c, a], [c - a, BW - a], [b - d, b], [d - b, BH - b]]) { if (!p) { if (q < 0) return null; continue; } const t = q / p; if (p < 0) u = Math.max(u, t); else w = Math.min(w, t); } return u < w ? [a + (c - a) * u, b + (d - b) * u, a + (c - a) * w, b + (d - b) * w] : null; };
  // staat de brug open, of ligt er een tunnel onder, dan loopt er geen lint over het gat
  let open = false, brugVak = -1, onderVak = -1; const streepjes = (a, b, c, d) => { const l = Math.hypot(c - a, d - b), n = Math.max(1, Math.round(l / 20)); return Array.from({ length: n }, (_, k) => [k / n, (k + .6) / n]).map(([t, u]) => [a + (c - a) * t, b + (d - b) * t, a + (c - a) * u, b + (d - b) * u]); };
  const gat = (a, b, c, d, i) => { const weg = i === onderVak && i === brugVak; if (i === onderVak && !weg) return streepjes(a, b, c, d); if (!(open || weg) || i !== brugVak) return [[a, b, c, d]]; const x = c - a, y = d - b, p = a - HB.x, q = b - HB.y, A = x * x + y * y, B = 2 * (x * p + y * q), D = B * B - 4 * A * (p * p + q * q - (weg ? 3700 : 210)); if (D <= 0) return [[a, b, c, d]]; const t = (-B - Math.sqrt(D)) / 2 / A, u = (-B + Math.sqrt(D)) / 2 / A; if (u <= 0 || t >= 1) return [[a, b, c, d]]; const L = []; if (t > 0) L.push([a, b, a + x * t, b + y * t]); if (u < 1) L.push([a + x * u, b + y * u, c, d]); return L; };
  let lintNu = new Map(), lintDoel = new Map(), vakP = null;
  const zetLinten = (F, vakken, brug, onder) => { vakP = vakken; brugVak = brug; if (onder !== onderVak) { onderVak = onder; tekenLinten.nog = true; } lintDoel = new Map(); F.forEach((f, i) => { if (vakken[i].p && breed(f)) lintDoel.set(i, breed(f)); }); };
  const tekenLinten = dt => { const a = [0, 0], k = [0, 0]; let vol = false; const s = Math.min(1, dt * 4); for (const i of new Set([...lintNu.keys(), ...lintDoel.keys()])) { const d = lintDoel.get(i) || 0, n = lintNu.get(i) || 0; if (Math.abs(d - n) > .02) { vol = true; const w = n + (d - n) * s; if (Math.abs(w) < .05 && !d) lintNu.delete(i); else lintNu.set(i, w); } else if (d !== n) d ? lintNu.set(i, d) : lintNu.delete(i); }
    const z = Math.max(.34, Math.min(1.25, cam.position.distanceTo(oc.target) / 2600)); if (Math.abs(z - zoom) > .02) { zoom = z; vol = true; }
    if (!vol && !tekenLinten.nog) return; tekenLinten.nog = vol;
    for (const [i, w0] of lintNu) { const c = w0 < 0 ? 1 : 0, { lint, knik } = linten[c], h0 = c ? .5 : .55, p = vakP[i].p, w = Math.max(1.5, Math.abs(w0) * zoom); for (let j = 0; j + 3 < p.length; j += 2) for (const h of gat(p[j], p[j + 1], p[j + 2], p[j + 3], i)) { const g = knip(...h); if (!g) continue; const dx = g[2] - g[0], dy = g[3] - g[1], L = Math.hypot(dx, dy); if (a[c] < NL) lint.setMatrixAt(a[c]++, M4.compose(V3.set(g[0] + dx / 2, g[1] + dy / 2, h0), Q.setFromAxisAngle(Zas, Math.atan2(dy, dx)), Sc.set(L, w, .9))); for (const e of [0, 2]) if (k[c] < NL && (e === 0 || j + 5 > p.length)) knik.setMatrixAt(k[c]++, M4.compose(V3.set(g[e], g[e + 1], h0 - .01), Q.identity(), Sc.set(w, w, .9))); } }
    linten.forEach(({ lint, knik }, c) => { lint.count = a[c]; knik.count = k[c]; lint.instanceMatrix.needsUpdate = knik.instanceMatrix.needsUpdate = true; }); };

  // ---- eigen stukken
  const stukken = new THREE.Group(); S.add(stukken); const geest = new THREE.Group(); geest.visible = false; S.add(geest);
  const stukMesh = (def, x, y, hoek, spook) => { const c = Math.cos(hoek), s = Math.sin(hoek), pl = q => q.map(([a, b]) => [a * c - b * s, a * s + b * c]), g = new THREE.Group();
    if (def.vlak) { const o = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(pl(def.vlak).map(q => new THREE.Vector2(...q)))), new THREE.MeshStandardMaterial({ color: def.kleur || '#9db67d', roughness: .95, transparent: spook, opacity: spook ? .7 : 1, polygonOffset: true, polygonOffsetFactor: -4 })); o.position.z = .6; o.receiveShadow = true; g.add(o); }
    if (def.vol) { const geo = prisma(def.vol.map((v, i) => ({ p: pl(v.p), lagen: v.l, w: 1, cum: -10, eigen: true, soort: v.s ?? 0, zaad: (i * .37 + .3) % 1 }))), o = new THREE.Mesh(geo, spook ? new THREE.MeshStandardMaterial({ color: ROOD, transparent: true, opacity: .55, flatShading: true }) : HOUT); if (spook) { const p = geo.attributes.position, l = geo.attributes.leg; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * l.getX(i)); } else o.customDepthMaterial = HOUTD; o.castShadow = !spook; o.receiveShadow = !spook; o.frustumCulled = false; g.add(o); }
    if (def.bomen) { const o = new THREE.InstancedMesh(bol, bomenMat, def.bomen.length); def.bomen.forEach(([a, b, r], i) => { const [[u, v]] = pl([[a, b]]); o.setMatrixAt(i, M4.compose(V3.set(u, v, .5), Q.identity(), Sc.set(r, r, r * 1.1))); }); o.castShadow = !spook; o.frustumCulled = false; g.add(o); }
    g.position.set(x, y, 0); return g; };
  const bereik = new THREE.Mesh(new THREE.RingGeometry(.985, 1, 96), new THREE.MeshBasicMaterial({ color: '#0a7d80', transparent: true, opacity: .9, depthTest: false })); bereik.visible = false; bereik.position.z = 2; bereik.renderOrder = 5; S.add(bereik);
  const brug2 = new THREE.Group(), tunnel = new THREE.Group(), tunnelHef = new THREE.Group(), paaltjes = new THREE.Group(); brug2.visible = tunnel.visible = tunnelHef.visible = paaltjes.visible = false; S.add(brug2, tunnel, tunnelHef, paaltjes);

  // ---- camera
  const oc = new OrbitControls(cam, canvas); oc.enableDamping = true; oc.dampingFactor = .07; oc.maxPolarAngle = 1.42; oc.minDistance = 90; oc.maxDistance = 6500; oc.zoomToCursor = true; oc.screenSpacePanning = false; oc.rotateSpeed = .55;
  const kader = { x: 0, y: 0 }; // verschuiving zodat de maquette naast het paneel in beeld staat
  const STANDEN = { overzicht: [[1250, 1040, 0], -.5, .84, 4700], noordkade: [[1590, 1790, 0], -.95, .98, 1500], hefbrug: [[1530, 835, 13], -.62, 1.2, 330], centrum: [[1050, 700, 0], -.5, .95, 1200], knip: [[1500, 1080, 0], -.5, .8, 700], intro: [[1250, 1250, 0], -1.15, .66, 6200] };
  const stand = n => { const [t, az, pol, r] = Array.isArray(n) ? n : STANDEN[n], asp = cam.aspect, f = asp < 1.25 ? Math.min(2, 1.25 / asp) : 1, d = r * f; return { t: new THREE.Vector3(...t), p: new THREE.Vector3(t[0] + d * Math.sin(pol) * Math.sin(az), t[1] - d * Math.sin(pol) * Math.cos(az), t[2] + d * Math.cos(pol)) }; };
  let vlucht = null; const vlieg = (n, duur = 1.8) => { const b = stand(n); if (!duur) { oc.target.copy(b.t); cam.position.copy(b.p); oc.update(); return; } const s0 = new THREE.Spherical().setFromVector3(new THREE.Vector3().subVectors(cam.position, oc.target).applyAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2)), s1 = new THREE.Spherical().setFromVector3(new THREE.Vector3().subVectors(b.p, b.t).applyAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2)); let dt = s1.theta - s0.theta; dt -= Math.round(dt / (2 * Math.PI)) * 2 * Math.PI; vlucht = { t: 0, duur, s0, s1, dt, a: oc.target.clone(), b: b.t }; };
  canvas.addEventListener('pointerdown', () => vlucht = null); canvas.addEventListener('wheel', () => vlucht = null, { passive: true });

  // ---- stijl
  let stijl = null; const zetStijl = n => { const s = STIJL[n]; stijl = n; S.background = C(s.lucht); U.uPal.value = s.grond.map(C); U.uHuis.value = C(s.huis); U.uDak.value = C(s.dak); U.uOud.value = C(s.oud); U.uHout.value = C(s.hout); U.uAccent.value = C(s.accent); U.uHub.value = C(s.hub); U.uNieuw.value = C(s.nieuw); U.uBoom.value = C(s.boom); U.uNacht.value = s.nacht; U.uKleur.value = s.kleur; lijnM[0].color = lijnM[1].color = C(s.nacht ? '#ffe9c4' : '#0d2b2d'); U.uLoopK.value = (s.nacht ? LOOP.donker : LOOP.licht).map(C); { const g = s.nacht ? GELUID.donker : GELUID.licht; U.uGelK.value = [...g.niveau, ...g.meer, ...g.minder].map(C); } parkM.color = U.uPal.value[6].clone().lerp(C(s.boom), .45); zon.color = C(s.zon); zon.intensity = s.zonI; hemel.color = C(s.hemel); hemel.groundColor = C(s.bodem); hemel.intensity = s.hemelI; S.environmentIntensity = s.env; bomenMat.color = C(s.boom); S.userData.wanden.forEach(m => m.color = C(s.plaat)); linten.forEach(l => l.m.emissiveIntensity = s.nacht ? .5 : .2); };

  // hoe ver elk deelgebied is, van 0 tot 1. De blokken van een deelgebied komen een voor een omhoog, elk huishouden krijgt een boom
  const zetDeel = d => { nuDeel = [...d]; let tot = 0; P.kamers.forEach((k, i) => { U.uDeel.value[i] = d[i] * (k.won + 8); const p = Math.max(0, Math.min(1, d[i] * k.won / 22)); U.uKamer.value[i] = p; platen[i].visible = p > .01; platen[i].material.opacity = p; tot += p * k.ha; }); U.uPlan.value = tot / P.kamers.reduce((s, k) => s + k.ha, 0);
    nieuweBomen.J.forEach(([x, y, r, ki, u], i) => { const n = P.kamers[ki].won, g = Math.max(0, Math.min(1, (d[ki] * (n + 30) - u * n * .9) / 25)); nieuweBomen.setMatrixAt(i, M4.compose(V3.set(x, y, g ? .3 : -30), Q.identity(), Sc.setScalar(Math.max(.001, r * g)))); }); nieuweBomen.instanceMatrix.needsUpdate = true;
    let anders = false; for (const b of bomenWeg) { const w = U.uKamer.value[b.ki] > .5; if (w !== b.weg) { b.weg = w; anders = true; bomen.setMatrixAt(b.i, w ? NUL : b.m); } } if (anders) bomen.instanceMatrix.needsUpdate = true; tekenParken(); };

  // ---- lus
  let vuil = 3, frame = 0; const maat = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; const pr = Math.min(devicePixelRatio || 1, klein ? 1.6 : 2); if (canvas.width !== Math.round(w * pr) || canvas.height !== Math.round(h * pr) || maat.k !== kader.x + ',' + kader.y) { maat.k = kader.x + ',' + kader.y; R.setPixelRatio(pr); R.setSize(w, h, false); cam.aspect = w / h; if (kader.x || kader.y) cam.setViewOffset(w, h, kader.x, kader.y, w, h); else cam.clearViewOffset(); cam.updateProjectionMatrix(); } };
  let vorig = performance.now(), actief = true; const teken = nu => { requestAnimationFrame(teken); if (!actief) { vorig = nu; return; } const dt = Math.max(0, Math.min(.1, (nu - vorig) / 1000)); vorig = nu; stap(dt); };
  const stap = dt => { maat(); U.uTijd.value += dt; if (vlucht) { vlucht.t += dt / vlucht.duur; const u = Math.min(1, vlucht.t), e = u < .5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2, { s0, s1 } = vlucht, sp = new THREE.Spherical(Math.exp(Math.log(s0.radius) * (1 - e) + Math.log(s1.radius) * e), s0.phi + (s1.phi - s0.phi) * e, s0.theta + vlucht.dt * e); oc.target.lerpVectors(vlucht.a, vlucht.b, e); cam.position.copy(new THREE.Vector3().setFromSpherical(sp).applyAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2).add(oc.target)); if (u >= 1) vlucht = null; }
    oc.target.x = Math.max(0, Math.min(BW, oc.target.x)); oc.target.y = Math.max(0, Math.min(BH, oc.target.y)); oc.update(); if (beweegt) beweeg(dt); for (const f of lus) f(dt); tekenLinten(dt); frame++; if (vuil && (vuil > 1 || frame % 4 === 0)) { R.shadowMap.needsUpdate = true; vuil = Math.max(0, vuil - 1); } R.render(S, cam); };
  const straal = new THREE.Raycaster(), grondvlak = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const prik = (cx, cy) => { const r = canvas.getBoundingClientRect(); straal.setFromCamera(new THREE.Vector2((cx - r.left) / r.width * 2 - 1, 1 - (cy - r.top) / r.height * 2), cam); const p = straal.ray.intersectPlane(grondvlak, new THREE.Vector3()); return p && p.x > 0 && p.y > 0 && p.x < BW && p.y < BH ? p : null; };
  // welk blok ligt onder de muis? Per blok: waar loopt de straal boven zijn grondvlak, en is hij daar lager dan het dak
  const kiesBlok = (cx, cy) => { const r = canvas.getBoundingClientRect(); straal.setFromCamera(new THREE.Vector2((cx - r.left) / r.width * 2 - 1, 1 - (cy - r.top) / r.height * 2), cam); const { origin: o, direction: d } = straal.ray; let best = null, tb = Infinity; if (d.z > -1e-4) return null;
    for (let i = 0; i < NB; i++) { const b = wijk[i], h = BT[i * 4] * HV, p = b.p; if (h < .3 || !staat(i, .5)) continue; const T = []; for (let j = 0, k = p.length - 1; j < p.length; k = j++) { const [ax, ay] = p[k], ex = p[j][0] - ax, ey = p[j][1] - ay, n = d.x * ey - d.y * ex; if (Math.abs(n) < 1e-9) continue; const t = ((ax - o.x) * ey - (ay - o.y) * ex) / n, u = ((ax - o.x) * d.y - (ay - o.y) * d.x) / n; if (u >= 0 && u < 1) T.push(t); } T.sort((a, c) => a - c);
      for (let j = 0; j + 1 < T.length; j += 2) { const t = Math.max(T[j], (h - o.z) / d.z); if (t > 0 && t <= T[j + 1] && o.z + d.z * t >= 0 && t < tb) { tb = t; best = i; } } }
    if (best !== null) return { v: P.blokken[best].v, b: best }; const g = straal.ray.intersectPlane(grondvlak, new THREE.Vector3()); if (g) for (const [n, v] of velden) if (binnen(v.p, g.x, g.y)) { if (nuDeel[v.k] > .4) return { v: n, b: -1 }; } return null; };
  const kc = [C('#f7f6f2'), C('#8fa3a4'), C('#27393c'), C('#d9d4c8')], kr = C('#ffc21f'), kp = new THREE.Vector3();
  zetHef(0, 0, false); zetStijl('karton'); vlieg('intro', 0);

  return { THREE, S, cam, oc, R, U, P, lus, kader, stand, vlieg, zetStijl, get stijl() { return stijl; }, zetDeel, get deel() { return nuDeel; }, staat: i => staat(i), zetEerst, zetLoop, zetGeluid, toonNiveau, zetRoute, toonKamer, zetLinten, zetHef, zetJaar: j => { U.uJaar.value = j; brug.visible = j >= 1936; vuil = Math.max(vuil, 1); bomen.count = Math.round(bomenIn.x.length * Math.min(1, Math.max(0, (j - 1880) / 100))); }, schaduw: (n = 2) => vuil = Math.max(vuil, n), prik, zetWijk, lijnen, kiesBlok, wijk, velden, HV, hoogte: i => BT[i * 4] * HV, toonLinten: aan => linten.forEach(({ lint, knik }) => lint.visible = knik.visible = aan), start: () => requestAnimationFrame(teken), stap, zetActief: a => actief = a,
    HB, schip, stukken, stukMesh, geest, bereik, brug2, tunnel, tunnelHef, paaltjes, bol, bomenMat, parkBomen,
    zetAutos: (L) => { let n = 0; for (const a of L) { if (n >= NA) break; if (a.onder || a.x < 3 || a.y < 3 || a.x > BW - 3 || a.y > BH - 3) continue; const d = kp.set(a.x, a.y, 0).distanceTo(cam.position), s = Math.max(1.12, Math.min(4.2, d / 520)); autos.setMatrixAt(n, M4.compose(V3.set(a.x, a.y, a.z + .75 * s), Q.setFromAxisAngle(Zas, a.h), Sc.set(4.4 * s, 1.9 * s, 1.5 * s))); autos.setColorAt(n++, a.nk ? kr : kc[a.i % 4]); } autos.count = n; autos.instanceMatrix.needsUpdate = autos.instanceColor.needsUpdate = true; },
    scherm: (x, y, z) => { kp.set(x, y, z).project(cam); return { x: (kp.x + 1) / 2 * canvas.clientWidth, y: (1 - kp.y) / 2 * canvas.clientHeight, voor: kp.z < 1 }; } };
}
