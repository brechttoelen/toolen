'use client';
import Info from './info';
import Blok from './blok';
import { Rij, Chips, Schakelaar, KiesRij } from './paneelstijl';
import TerugKnop from './TerugKnop';
import { Documenten, Meer, EenheidKeuze, useEenheid, maat, Maatveld, Eenheid } from './bouwerkop';
import { zetKlembord, klembord } from './klembord';

// Tentbouwer: de vorm van een tent in 3D. Sleep een wand op een zijde (of klik), kies het dak per travee.
// Kadertent en booghal per travee, pagodes gekoppeld in een rij, vouwtent als losse module.
// Indicatieve weergave: de tentbouwer bepaalt de constructie, verankering en ballast.
import { useBouwerSchild, schildProps } from './bouwerschild';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Icoon } from './iconen';
import { createPortal } from 'react-dom';
import dynamic from 'next/dynamic';
import { webglKan } from './StellingStudio';
import { TentFotoBeeld } from './TentDrieGL';
const TentDrieGL = dynamic(() => import('./TentDrieGL'), { ssr: false, loading: () => <div className="fm-wz fm-sub" style={{ display: 'grid', placeItems: 'center' }}>3D laden…</div> });
import { TENTTYPES, WANDEN, wandSoort, DAKEN, dakSoort, ALU, tentMaten, tentSegmenten, dakHoogte, tentTelling, ZIJDEN, segGroep, TERRAS_H, isTentBouw, tentTypeVan, tentGroep, stukKleur, intergevels, binnenOpeningen, wandPanelen, standaardWandVan, isVrijeTent, doekHoogte, stretchMasten, stretchPalen, sailPieken, sailOmtrek, RAND_H, frameRuns, frameLeden, runVan, runBuren, bannerMaat, FRAME_Z0, FRAME_Z1, FRAME_RAND, FRAME_UIT } from './tentbouw';
import { publiekeUrl } from './db';
import { DoekUpload } from './doekupload';
import { DoekKnop } from './doekkiezer';
import TentVloerPlan, { VloerPalet } from './TentVloerPlan';
import { StellingPlannen } from './stellingplannen';

const getal = (v, d = 2) => Number(v).toLocaleString('nl-BE', { maximumFractionDigits: d });
const rad = (g) => (g * Math.PI) / 180;
const P2 = (q) => q.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
const standaardWand = standaardWandVan;
// Licht: elk vlak krijgt een tint volgens zijn stand, zodat wit doek ook vorm heeft.
const LICHT = (() => { const v = [-0.45, -0.65, 0.62]; const n = Math.hypot(...v); return v.map((x) => x / n); })();
function tint(hex, pts, zacht = false) {
  if (!hex || hex[0] !== '#' || pts.length < 3) return hex;
  // Normaal volgens Newell (ook goed bij dubbele punten).
  const nv = [0, 0, 0];
  pts.forEach((p, k) => { const q = pts[(k + 1) % pts.length]; nv[0] += (p[1] - q[1]) * (p[2] + q[2]); nv[1] += (p[2] - q[2]) * (p[0] + q[0]); nv[2] += (p[0] - q[0]) * (p[1] + q[1]); });
  const l = Math.hypot(...nv); if (!l) return hex;
  const f = (zacht ? 0.86 : 0.74) + (zacht ? 0.14 : 0.26) * Math.abs((nv[0] * LICHT[0] + nv[1] * LICHT[1] + nv[2] * LICHT[2]) / l);
  const n = parseInt(hex.slice(1), 16); const k = (x) => Math.round(x * f).toString(16).padStart(2, '0');
  return `#${k((n >> 16) & 255)}${k((n >> 8) & 255)}${k(n & 255)}`;
}
// Kijkrichtingen in Nakijken (hoek, kantel van de 3D-camera).
const KIJK_T = { vrij: [32, 24], V: [-90, 6], L: [0, 6], A: [90, 6], R: [180, 6], boven: [0, 85] };
// Vertrekpunten bij een nieuwe tent: wand per zijde (de voorgevel krijgt de ingang).
const START_TENT = [
  { k: 'dicht', naam: 'Gesloten', uitleg: 'PVC wit rondom, dubbele deur in de voorgevel', wand: 'wit', voor: 'deur2' },
  { k: 'ramen', naam: 'Met ramen', uitleg: 'Vensterstroken in de zijwanden, glazen dubbele deur voor', wand: 'venster', gevel: 'wit', voor: 'glasdeur' },
  { k: 'hout', naam: 'Hospitality', uitleg: 'Houtlook met ramen rondom, houten dubbele deur voor', wand: 'hotlook', voor: 'houtdeur2' },
  { k: 'open', naam: 'Open', uitleg: 'Alle zijden open (marktkraam, overkapping)', wand: 'open' },
];
// Wat je best nakijkt: geen ingang, geen nooduitgang, bedrukte doeken of frames zonder ontwerp.
export function tentMeldingen(m, t, segs, standaard) {
  const uit = []; const soort = (k, zijde) => t.wanden?.[k] || (zijde === 'I' ? 'wit' : standaard);
  const allePan = (k) => Object.values(t.panelen?.[k] || {});
  const buiten = segs.filter((sg) => sg.zijde !== 'I');
  const ingang = buiten.some((sg) => { const w = wandSoort(soort(sg.key, sg.zijde)); if (w.deur || w.rits || w.rol || !w.kleur) return true; return allePan(sg.key).some((x) => { const q = wandSoort(x); return q.deur || q.rits || !q.kleur; }); });
  if (!ingang) uit.push({ soort: 'fout', tekst: 'Geen deur, ritsdeur of open zijde: er is geen ingang.' });
  const nood = buiten.some((sg) => soort(sg.key, sg.zijde) === 'nood' || allePan(sg.key).includes('nood'));
  const opp = m.L * m.B;
  if (opp >= 100 && !nood && buiten.some((sg) => wandSoort(soort(sg.key, sg.zijde)).kleur)) uit.push({ soort: 'let', tekst: `Tent van ${Math.round(opp)} m² zonder nooduitgang. Vraag na hoeveel er nodig zijn.` });
  const zonderOntwerp = segs.filter((sg) => soort(sg.key, sg.zijde) === 'doek' && !t.doeken?.[sg.key]).length;
  if (zonderOntwerp) uit.push({ soort: 'let', tekst: `${zonderOntwerp} ${zonderOntwerp === 1 ? 'wand' : 'wanden'} met bedrukt doek zonder ontwerp.` });
  const frames = Object.values(t.frames || {}).filter((v) => !v).length;
  if (frames) uit.push({ soort: 'let', tekst: `${frames} signing ${frames === 1 ? 'frame' : 'frames'} zonder banner.` });
  return uit;
}
export const MELDING_TENT = 'Indicatieve weergave. Enkel de plannen van de tentbouwer zijn bindend.';

// ---------- 3D ----------
// kies(seg) / dakKies(i) = klik op een wand of een dakvlak; drop(seg, data) = iets op een wand gesleept.
// Alles op de grond (vloer, terras, vloerlijnen) ligt onder wanden en dak: altijd eerst tekenen. Anders kwam
// een grote vloer met zijn gemiddelde diepte vóór de verre dakvlakken (gaten in het dak bij het draaien).
const GROND_Z = 0.12; const GROND_D = 1e6;
const TentDrieSvg = memo(TentDrie0);
// Groot beeld: echte 3D (three.js) zoals de stellingbouwer. Klein voorbeeld: een foto van die 3D. Zonder WebGL: de 2D-tekening.
function TentDrie1(props) {
  const [gl, setGl] = useState(false);
  useEffect(() => { setGl(webglKan()); }, []);
  const { it, el, tent, groep, items, doekMap, vloer, mini, kies, dakKies, drop, gekozen, gekozenPan, gekozenDak = null, kiesLid, sleepInter, zicht = null } = props;
  const interactief = props.interactief ?? !mini;
  const prims = useMemo(() => (gl ? tentTeken({ it, el, tent, groep, items, doekMap, vloer, mini: false, kies, dakKies, drop, gekozen, gekozenPan, kiesLid }).prims : null), [gl, it, el, tent, groep, items, doekMap, vloer, gekozen, gekozenPan]); // eslint-disable-line react-hooks/exhaustive-deps
  const [over, setOver] = useState(null);
  if (!gl || !prims) return <TentDrieSvg {...props} />;
  if (mini || !interactief) {
    const sleutel = JSON.stringify([tent || it?.velden?.tent || {}, el?.id, it?.parameters, (groep || []).map((g) => g.it?.id), vloer ? 1 : 0]);
    return <TentFotoBeeld prims={prims} sleutel={sleutel} terugval={<TentDrieSvg {...props} />} />;
  }
  const m = tentMaten({ ...it, velden: { ...(it?.velden || {}), tent: tent || it?.velden?.tent || {} } }, el);
  const kiesGl = (d) => { if (!d) { kies?.(null); return; } if (d.lid != null && kiesLid) { kiesLid(Number(d.lid), { seg: d.seg || null, pan: d.pan != null ? Number(d.pan) : null, dak: d.dak != null ? Number(d.dak) : null }); return; } if (d.seg && kies) { kies(d.seg, d.pan != null ? Number(d.pan) : null); return; } if (d.dak != null && dakKies) { dakKies(Number(d.dak)); return; } kies?.(null); };
  const label = !over || over.lid != null ? null : over.inter != null ? `Intergevel naar spant ${Math.max(1, Math.min(m.n - 1, Math.round(over.inter / m.travee)))}` : over.frame && over.seg ? `Banner op het signing frame (${segNaam(over.seg, m)})` : over.seg ? `Op ${segNaam(over.seg, m)}${over.pan != null ? ` · paneel ${Number(over.pan) + 1}` : ''}` : over.dak != null ? `Dak travee ${Number(over.dak) + 1}` : null;
  const kz = gekozenDak != null ? { dak: String(gekozenDak) } : gekozen ? { seg: gekozen, pan: gekozenPan != null ? String(gekozenPan) : null } : null;
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <TentDrieGL matenKnop={!!props.matenKnop} prims={prims} kies={kies || dakKies || kiesLid ? kiesGl : null} drop={drop || null} sleepInter={sleepInter || null} gekozen={kz} onOver={setOver} hoek={zicht?.[0] ?? 32} kantel={zicht?.[1] ?? 24} tip={props.interactief === false || mini ? '' : 'Ctrl + C / V = opmaak overnemen'} />
      {label && <span className="fm-tb-over">{label}</span>}
    </div>
  );
}
export const TentDrie = memo(TentDrie1);
// Duimnagel voor de bibliotheek: een tent van één travee (of de standaardmaat) in 3D.
export function TentDuim({ el, maat = 40, terugval = null }) {
  const [gl, setGl] = useState(false);
  useEffect(() => { setGl(webglKan()); }, []);
  const prims = useMemo(() => (gl ? tentTeken({ it: { parameters: {}, velden: { tent: {} } }, el, mini: true }).prims : null), [gl, el]);
  if (!prims) return terugval;
  return <TentFotoBeeld prims={prims} sleutel={`duim|${el.id}|${el.updated_at || ''}`} maat={maat} terugval={terugval} />;
}
// De tent als lijst van tekenstukken: SVG-lagen (2D-weergave) en dezelfde stukken in wereldcoördinaten (3D).
// Kleur van de tentvloer in het beeld (los van het vloerelement): donker zoals bij Altiro, grijs of licht hout.
const VLOERKLEUR = { donker: '#3B3F45', grijs: '#9AA0A6', hout: '#D2B48C' };
export function tentTeken({ it, el, tent, groep = null, items = null, doekMap = new Map(), vloer = false, mini = false, kies, dakKies, drop, gekozen = null, gekozenPan = null, kiesLid = null }, { stand = [32, 24], zoom = 1, schuif = [0, 0], maat = { w: 600, h: 400 }, clipPre = 'tg', over = null } = {}) {
  const t0 = tent || it?.velden?.tent || {};
  // De groep: deze tent (met de tent uit de bouwer) en de tenten die er op het plan aan gekoppeld zijn.
  const leden = (groep || [{ it, el, T: (q) => q, open: new Set() }]).map((g, k) => {
    const t = k === 0 ? t0 : g.it?.velden?.tent || {};
    return { ...g, k, t, hoofd: k === 0, vl: k === 0 ? vloer : !!g.it?.velden?.vloer, m: tentMaten({ ...g.it, velden: { ...(g.it?.velden || {}), tent: t } }, g.el) };
  });
  const th = rad(stand[0]); const ph = rad(stand[1]);
  // Omhullende van de hele groep (met luifels en terrassen).
  const rand = (g) => { const { m, t } = g; const lf = t.luifel || {}; const tr = t.terras || {}; const tt = (k) => Number(tr[k]) || 0;
    let x0 = -Math.max(Number(lf.V) || 0, tt('V')); let x1 = m.L + Math.max(Number(lf.A) || 0, tt('A')); let y0 = -tt('L'); let y1 = m.B + tt('R');
    for (const s of t.stukken || []) { x0 = Math.min(x0, s.x - s.b / 2); x1 = Math.max(x1, s.x + s.b / 2); y0 = Math.min(y0, s.y - s.d / 2); y1 = Math.max(y1, s.y + s.d / 2); }
    return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(g.T); };
  const allePt = leden.flatMap(rand); const gx = allePt.map((p) => p[0]); const gy = allePt.map((p) => p[1]);
  const cx = (Math.min(...gx) + Math.max(...gx)) / 2; const cy = (Math.min(...gy) + Math.max(...gy)) / 2; const hMax = Math.max(...leden.map((g) => g.m.nok));
  const proj = ([x0, y0, z]) => { const x = x0 - cx; const y = y0 - cy; const xr = x * Math.cos(th) - y * Math.sin(th); const yr = x * Math.sin(th) + y * Math.cos(th); return [xr, -z * Math.cos(ph) - yr * Math.sin(ph), yr * Math.cos(ph) - z * Math.sin(ph)]; };
  const hoekpunten = allePt.flatMap(([x, y]) => [proj([x, y, 0]), proj([x, y, hMax])]);
  const xs = hoekpunten.map((p) => p[0]); const ys = hoekpunten.map((p) => p[1]);
  const pad = mini ? 10 : 50;
  const s = Math.min((maat.w - pad * 2) / Math.max(1, Math.max(...xs) - Math.min(...xs)), (maat.h - pad * 2) / Math.max(1, Math.max(...ys) - Math.min(...ys)), 140) * zoom;
  const ox = maat.w / 2 - ((Math.min(...xs) + Math.max(...xs)) / 2) * s + schuif[0]; const oy = maat.h / 2 - ((Math.min(...ys) + Math.max(...ys)) / 2) * s + schuif[1];
  let lidNu = null; // gekoppelde tent die nu getekend wordt (klik = die tent bewerken)
  let Tf = (q) => q; // omzetting van de tent die nu getekend wordt naar de eerste tent
  const W3 = (q) => { const [x, y] = Tf([q[0], q[1]]); return [x, y, q[2]]; };
  const S = (q) => { const p = proj(W3(q)); return [p[0] * s + ox, p[1] * s + oy, p[2]]; };
  const lagen = []; const prims = [];
  const dataVan = (x = {}) => { const d = {}; for (const k of ['data-seg', 'data-pan', 'data-dak', 'data-lid', 'data-frame']) if (x[k] != null) d[k.slice(5)] = String(x[k]); return d; };
  let bias = 0; // dieptecorrectie (wanden onder een stretchdoek)
  let vast = null; // diepte van de wand waar details (deur, raam, lijnen) op liggen: altijd vóór die wand getekend
  const vlak = (pts, vul, rnd, extra = {}, dd = 0) => { const lid = lidNu; if (lid != null && kiesLid) extra = { ...extra, 'data-lid': lid, style: { cursor: 'pointer' } }; const q = pts.map(S); const w = pts.map(W3); prims.push({ k: 'vlak', w, vul, rand: rnd, op: extra.fillOpacity ?? 1, data: dataVan(extra) }); const z = rnd === 'vul'; lagen.push({ d: w.every((p) => p[2] <= GROND_Z) ? GROND_D + q.reduce((a, p) => a + p[2], 0) / q.length - (Number(dd) || 0) : dd === 'min' ? Math.min(...q.map((p) => p[2])) - 0.02 - bias : vast != null && dd > 0 ? vast - dd : q.reduce((a, p) => a + p[2], 0) / q.length - dd - bias, el: (k) => <polygon key={k} points={P2(q)} fill={vul ? tint(vul, w, z) : 'none'} stroke={z ? tint(vul, w, z) : rnd || 'none'} strokeWidth={0.8} strokeLinejoin="round" {...extra} /> }); };
  const lijn = (a, b, kl, w = 1, dd = 0, extra = {}) => { const p = S(a); const q = S(b); prims.push({ k: 'lijn', a: W3(a), b: W3(b), kl, w, data: dataVan(extra) }); lagen.push({ d: a[2] <= GROND_Z && b[2] <= GROND_Z ? GROND_D + (p[2] + q[2]) / 2 - (Number(dd) || 0) - 0.01 : dd === 'min' ? Math.min(p[2], q[2]) - 0.05 - bias : vast != null && dd > 0 ? vast - dd : (p[2] + q[2]) / 2 - dd - bias, el: (k) => <line key={k} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke={kl} strokeWidth={w} strokeLinecap="round" {...extra} /> }); };
  // Beeld op een rechthoek (affiene projectie: een rechthoek wordt een parallellogram).
  const beeld = (lb, rb, lo, href, dd = 0) => { const A = S(lb); const B = S(rb); const C = S(lo); prims.push({ k: 'beeld', A: W3(lb), B: W3(rb), C: W3(lo), href }); const d = dd === 'min' ? Math.min(A[2], B[2], C[2], B[2] + C[2] - A[2]) - 0.03 - bias : (A[2] + B[2] + C[2]) / 3 - dd;
    lagen.push({ d, el: (k) => <image key={k} href={href} x={0} y={0} width={1} height={1} preserveAspectRatio="none" transform={`matrix(${B[0] - A[0]} ${B[1] - A[1]} ${C[0] - A[0]} ${C[1] - A[1]} ${A[0]} ${A[1]})`} style={{ pointerEvents: 'none' }} /> }); };
  // Beeld over een vlak met een eigen omtrek (bv. een doek over de hele gevel, met de spits).
  let clipN = 0;
  const beeldVorm = (lb, rb, lo, omtrek, href, dd = 0) => { const A = S(lb); const B = S(rb); const C = S(lo); const q = omtrek.map(S); prims.push({ k: 'beeld', A: W3(lb), B: W3(rb), C: W3(lo), omtrek: omtrek.map(W3), href }); const d = Math.min(...q.map((p) => p[2])) - dd; const id = `${clipPre}-${clipN++}`;
    lagen.push({ d, el: (k) => <g key={k} style={{ pointerEvents: 'none' }}><clipPath id={id}><polygon points={P2(q)} /></clipPath><g clipPath={`url(#${id})`}><image href={href} x={0} y={0} width={1} height={1} preserveAspectRatio="none" transform={`matrix(${B[0] - A[0]} ${B[1] - A[1]} ${C[0] - A[0]} ${C[1] - A[1]} ${A[0]} ${A[1]})`} /></g></g> }); };
  const lw = mini ? 0.6 : 1; const kolom0 = mini ? 1.4 : 2.6; const geen = { style: { pointerEvents: 'none' } };
  // Trap naar buiten: p0 → p1 is de voorkant van het bordes, n = naar buiten, h = hoogte.
  const trap = (p0, p1, n, h) => {
    const k = Math.max(1, Math.ceil(h / 0.18)); const tr = 0.3;
    for (let i = 0; i < k; i++) {
      const a = i * tr; const b = (i + 1) * tr; const ztop = (h * (k - i)) / (k + 1);
      const Q = (p, f) => [p[0] + n[0] * f, p[1] + n[1] * f];
      vlak([[...Q(p0, a), ztop], [...Q(p1, a), ztop], [...Q(p1, b), ztop], [...Q(p0, b), ztop]], '#B08B5A', '#6B4423', geen);
      vlak([[...Q(p0, b), 0], [...Q(p1, b), 0], [...Q(p1, b), ztop], [...Q(p0, b), ztop]], '#9A7448', '#6B4423', geen);
    }
  };
  // Leuning langs a → b op hoogte h (staanders om de 2 m).
  const leuning = (a, b, h) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.05) return; const n = Math.max(1, Math.ceil(l / 2));
    for (let i = 0; i <= n; i++) { const f = i / n; const p = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; lijn([...p, h], [...p, h + 1], '#4B5563', 1.4 * lw, 0.01); }
    lijn([...a, h + 1], [...b, h + 1], '#374151', 1.6 * lw, 0.01); lijn([...a, h + 0.5], [...b, h + 0.5], '#6B7280', 1 * lw, 0.01);
  };

  // Stretchtent en sailcloth tent: doek als vlakkennet, met masten, palen en spanbanden.
  const vrijeTent = (g) => {
    const { m, t, hoofd } = g; const dk = dakSoort(t.doek || t.dak || (m.type === 'sail' ? 'zeildoek' : 'wit'));
    const dakD = hoofd || kiesLid ? { 'data-dak': 0, style: { cursor: dakKies ? 'pointer' : undefined } } : geen;
    const hout = '#A47148'; const staal = '#6B7280';
    if (m.type === 'stretch') {
      const Z = (x, y) => doekHoogte(m, t, x, y);
      const nx = mini ? 12 : Math.min(40, Math.max(14, Math.round(m.L / 0.5))); const ny = mini ? 8 : Math.min(32, Math.max(10, Math.round(m.B / 0.5)));
      const X = (i) => (m.L * i) / nx; const Y = (j) => (m.B * j) / ny;
      const H = Array.from({ length: nx + 1 }, (_, i) => Array.from({ length: ny + 1 }, (_, j) => Z(X(i), Y(j))));
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) vlak([[X(i), Y(j), H[i][j]], [X(i + 1), Y(j), H[i + 1][j]], [X(i + 1), Y(j + 1), H[i + 1][j + 1]], [X(i), Y(j + 1), H[i][j + 1]]], dk.kleur, 'vul', { fillOpacity: dk.dekking, strokeWidth: 0.6, ...dakD });
      // Zijde tot op de grond: het doek loopt verder naar buiten tot op de grond.
      const zij = { L: [[0, 0], [m.L, 0], [0, -1]], A: [[m.L, 0], [m.L, m.B], [1, 0]], R: [[m.L, m.B], [0, m.B], [0, 1]], V: [[0, m.B], [0, 0], [-1, 0]] };
      for (const [z, [a, b, n]] of Object.entries(zij)) if (t.grond?.[z]) {
        const k = mini ? 6 : 14; for (let i = 0; i < k; i++) { const p = (f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; const p0 = p(i / k); const p1 = p((i + 1) / k);
          vlak([[...p0, Z(...p0)], [...p1, Z(...p1)], [p1[0] + n[0] * 0.9, p1[1] + n[1] * 0.9, 0.02], [p0[0] + n[0] * 0.9, p0[1] + n[1] * 0.9, 0.02]], dk.kleur, 'vul', { fillOpacity: dk.dekking, strokeWidth: 0.6, ...dakD }); }
      }
      for (const ms of stretchMasten(m, t)) { lijn([ms.x, ms.y, 0], [ms.x, ms.y, ms.h + 0.2], staal, kolom0 * 1.1, 0.02); }
      for (const pl of stretchPalen(m, t)) {
        const z = Z(pl.x + pl.n[0] * 0.01, pl.y + pl.n[1] * 0.01); lijn([pl.x, pl.y, 0], [pl.x, pl.y, z + 0.15], staal, kolom0 * 0.8, 0.01);
        if (!mini) { const q = [pl.x + pl.n[0] * 1.6, pl.y + pl.n[1] * 1.6]; lijn([pl.x, pl.y, z + 0.1], [...q, 0], '#9CA3AF', 0.7 * lw, 0.01); }
      }
      return;
    }
    // Sailcloth: ringen van de middellijn naar de omtrek, hoogte uit sailHoogte.
    const pk = sailPieken(m, t); const R = m.B / 2; const x0 = pk[0][0]; const x1 = pk[pk.length - 1][0];
    const fijn = []; const stap = mini ? 1.2 : 0.5; const rx = Math.min(R, m.L / 2);
    const xs = [...new Set([...Array.from({ length: Math.max(1, Math.round((x1 - x0) / stap)) + 1 }, (_, k) => x0 + ((x1 - x0) * k) / Math.max(1, Math.round((x1 - x0) / stap))), ...pk.map((p) => p[0])])].sort((a, b) => a - b);
    if (x1 - x0 > 0.01) for (const x of xs.slice(0, -1)) fijn.push([x, 0]);
    const nb = Math.max(8, Math.round((Math.PI * R) / stap)); for (let k = 0; k < nb; k++) { const a = -Math.PI / 2 + (Math.PI * k) / nb; fijn.push([x1 + rx * Math.cos(a), R + R * Math.sin(a)]); }
    if (x1 - x0 > 0.01) for (const x of [...xs].reverse().slice(0, -1)) fijn.push([x, m.B]);
    for (let k = 0; k < nb; k++) { const a = Math.PI / 2 + (Math.PI * k) / nb; fijn.push([x0 + rx * Math.cos(a), R + R * Math.sin(a)]); }
    const J = mini ? 4 : 10; const kern = (b) => [Math.max(x0, Math.min(x1, b[0])), R];
    const pt = (b, j) => { const c = kern(b); const f = j / J; const x = c[0] + (b[0] - c[0]) * f; const y = c[1] + (b[1] - c[1]) * f; return [x, y, doekHoogte(m, t, x, y)]; };
    for (let k = 0; k < fijn.length; k++) { const b0 = fijn[k]; const b1 = fijn[(k + 1) % fijn.length];
      for (let j = 0; j < J; j++) vlak([pt(b0, j), pt(b1, j), pt(b1, j + 1), pt(b0, j + 1)], dk.kleur, 'vul', { fillOpacity: dk.dekking, strokeWidth: 0.6, ...dakD }); }
    // Volant aan de dakrand, middenmasten met piek, zijpalen met scheerlijnen.
    const om = sailOmtrek(m);
    for (let k = 0; k < fijn.length; k++) { const a = fijn[k]; const b = fijn[(k + 1) % fijn.length]; vlak([[...a, m.zijH], [...b, m.zijH], [...b, m.zijH - 0.3], [...a, m.zijH - 0.3]], dk.kleur, 'vul', { fillOpacity: Math.max(0.8, dk.dekking), strokeWidth: 0.5, ...geen }); }
    for (const p of pk) lijn([p[0], p[1], 0], [p[0], p[1], m.nok + 0.6], hout, kolom0 * 1.3, 0.02);
    for (let k = 0; k < om.length - 1; k++) {
      const p = om[k]; const vorige = om[(k - 1 + om.length - 1) % (om.length - 1)]; const volg = om[k + 1]; const dx = volg[0] - vorige[0]; const dy = volg[1] - vorige[1]; const l = Math.hypot(dx, dy) || 1;
      lijn([p[0], p[1], 0], [p[0], p[1], m.zijH + 0.15], hout, kolom0 * 0.8, 0.01);
      if (!mini) lijn([p[0], p[1], m.zijH + 0.1], [p[0] + (dy / l) * 1.8, p[1] - (dx / l) * 1.8, 0], '#9CA3AF', 0.7 * lw, 0.01);
    }
  };
  for (const g of leden) {
    Tf = g.T; lidNu = g.hoofd ? null : g.k; const { m } = g; const ark = m.vorm === 'ark';
    // The Ark: goudzand doek en houten spanten, tenzij je zelf iets anders kiest.
    const t = ark ? { dak: 'goudzand', ...g.t } : g.t; const alu = ark && !t.kleur ? '#A47148' : ALU[t.kleur] || ALU.naturel; const hoofd = g.hoofd; const kolom = ark ? kolom0 * 1.7 : kolom0;
    const vh = Math.max(0, Number(t.vloerH) || 0);
    // Deuren en ramen die in het binnenplan van deze tent getekend zijn, per segment.
    const binnen = new Map(); for (const o of items ? binnenOpeningen({ ...g.it, velden: { ...(g.it?.velden || {}), tent: t } }, g.el, items) : []) binnen.set(o.key, [...(binnen.get(o.key) || []), o]);
    const lf = t.luifel || {}; const lV = Number(lf.V) || 0; const lA = Number(lf.A) || 0;
    // Vloer (verhoogd: met zijkant, zichtbaar door transparante wanden).
    if (g.vl || vh > 0) {
      const vkl = VLOERKLEUR[t.vloerKleur] || (typeof g.vl === 'object' && g.vl ? stukKleur(g.vl) : '#C9A26B');
      const z = Math.max(0.06, vh);
      // Vloercassettes ook in de tent zichtbaar: de vloer als tegels op maat van het vloerelement (lange zijde in de lengte van de tent).
      const cL = typeof g.vl === 'object' && g.vl ? Math.max(Number(g.vl.breedte_m) || 0, Number(g.vl.diepte_m) || 0) : 0; const cB = typeof g.vl === 'object' && g.vl ? Math.min(Number(g.vl.breedte_m) || 0, Number(g.vl.diepte_m) || 0) : 0;
      const tegels = m.type !== 'sail' && cL >= 0.3 && cB >= 0.3 && Math.ceil(m.L / cL) * Math.ceil(m.B / cB) <= 2500;
      if (tegels) { for (let x = 0; x < m.L - 0.01; x += cL) for (let y = 0; y < m.B - 0.01; y += cB) { const x1 = Math.min(m.L, x + cL); const y1 = Math.min(m.B, y + cB); vlak([[x, y, z], [x1, y, z], [x1, y1, z], [x, y1, z]], vkl, '#8A6A45', geen, -0.5); } }
      else vlak((m.type === 'sail' ? sailOmtrek(m).slice(0, -1) : [[0, 0], [m.L, 0], [m.L, m.B], [0, m.B]]).map(([x, y]) => [x, y, z]), vkl, '#8A6A45', geen, -0.5);
      if (vh > 0.1) { const e = 0.06; const c = [[e, e], [m.L - e, e], [m.L - e, m.B - e], [e, m.B - e]]; for (let k = 0; k < 4; k++) { const p = c[k]; const q = c[(k + 1) % 4]; vlak([[...p, 0], [...q, 0], [...q, z], [...p, z]], '#A9844F', '#8A6A45', geen, 0.3); } }
    }

    // Wanden per segment (gekoppelde zijden zijn open, tenzij er bewust een wand op staat).
    const segs = tentSegmenten(m, t);
    for (const sg of segs) {
      const gekop = g.open.has(sg.key) && !t.wanden?.[sg.key];
      // Doek over de hele gevel (zijwand + spits): de wanden van die gevel worden dat doek.
      const gDoek = !gekop && (sg.zijde === 'V' || sg.zijde === 'A' || sg.zijde === 'I') && (m.type === 'kader' || m.type === 'boog') ? t.gevelDoek?.[sg.zijde === 'I' ? `I-${sg.sp}` : sg.zijde] || null : null;
      const w = gekop ? wandSoort('open') : gDoek ? wandSoort('doek') : wandSoort(t.wanden?.[sg.key] || (sg.zijde === 'I' ? 'wit' : standaardWand(m, sg)));
      const [ax, ay] = sg.a; const [bx, by] = sg.b; const len = Math.hypot(bx - ax, by - ay);
      const P = (f, z) => [ax + (bx - ax) * f, ay + (by - ay) * f, z];
      const aan = hoofd && gekozen === sg.key;
      // Stretchtent: de wand loopt tot onder het doek (de bovenkant volgt het doek); anders de zijwandhoogte.
      const vrij = m.type === 'stretch'; const NB = vrij ? 6 : 0;
      const tops = vrij ? Array.from({ length: NB + 1 }, (_, k) => { const p = P(k / NB, 0); return [p[0], p[1], Math.max(1.8, doekHoogte(m, t, p[0], p[1]) - 0.05)]; }) : null;
      const zh = vrij ? Math.min(...tops.map((q) => q[2])) : m.zijH; bias = vrij ? -0.8 : 0;
      const data = hoofd || kiesLid ? { 'data-seg': sg.key, style: { cursor: kies || drop ? 'pointer' : undefined } } : geen;
      const top = (sg.zijde === 'V' || sg.zijde === 'A' || sg.zijde === 'I') && (m.type === 'kader' || m.type === 'boog');
      // Gevelvlak boven de zijwand: dicht (dakzeil) of transparant; een intergevel loopt door tot het dak.
      const gv = sg.zijde === 'I' ? 'dicht' : (t.gevelZ?.[sg.zijde] || t.gevel || 'dicht');
      // Gekoppelde gevel: open, behalve de spits als de buur lager is (smallere tent ertegen): die blijft dicht.
      const spitsDicht = gekop && g.spits?.has(sg.key);
      if (top && (!(gekop && sg.zijde !== 'I') || spitsDicht) && (gv !== 'open' || gDoek || spitsDicht)) {
        const n = 10; const tp = Array.from({ length: n + 1 }, (_, k) => { const p = P(k / n, 0); return [p[0], p[1], dakHoogte(m, p[0], p[1])]; });
        const gdo = gDoek ? doekMap.get(gDoek) : null;
        const dk = gDoek ? { kleur: gdo?.eigenschappen?.kleur || '#0F766E', dekking: 0.97 } : gv === 'transparant' ? dakSoort('transparant') : dakSoort(t.dakPer?.[sg.zijde === 'V' ? 0 : sg.zijde === 'A' ? m.n - 1 : sg.sp] || t.dak);
        vlak([P(0, zh), ...tp, P(1, zh)], dk.kleur, '#9CA3AF', { fillOpacity: dk.dekking, ...data });
        if (gv === 'transparant' && !mini) for (const f of [1 / 3, 2 / 3]) { const p = P(f, 0); lijn([p[0], p[1], zh], [p[0], p[1], dakHoogte(m, p[0], p[1])], alu, kolom * 0.6, 0.01); }
      }
      if (gekop) { if (hoofd && !mini) lijn(P(0, zh), P(1, zh), '#0E7490', 3 * lw, 0.02); continue; }
      // Wand in panelen van ± 1 m: per paneel een soort (raam, paneel, deur …); een dubbele deur is 2 panelen breed.
      const panelen = gDoek ? [{ i: 0, n: 1, f0: 0, f1: 1, soort: 'doek', w: wandSoort('doek') }] : wandPanelen(m, t, sg, sg.zijde === 'I' ? 'wit' : standaardWand(m, sg));
      const heelDoek = w.doek && panelen.length === 1 || (w.doek && panelen.every((x) => x.w.doek));
      for (const pn of panelen) {
        const pw = pn.w; const F = (u) => pn.f0 + (pn.f1 - pn.f0) * u; const Q = (u, z) => P(F(u), z); const pl = len * (pn.f1 - pn.f0);
        const pd = hoofd || kiesLid ? { 'data-seg': sg.key, 'data-pan': pn.i, style: { cursor: kies || drop ? 'pointer' : undefined } } : geen;
        const paan = aan && (gekozenPan == null || gekozenPan === pn.i);
        if (pw.rol) { lijn(Q(0, zh - 0.15), Q(1, zh - 0.15), '#E5E7EB', (mini ? 3 : 7) * lw, -0.01); lijn(Q(0, zh - 0.15), Q(1, zh - 0.15), '#9CA3AF', 0.8, -0.011); }
        if (pw.k === 'open' || pw.rol) {
          if (paan || (hoofd && kies)) vlak([Q(0, 0.02), Q(1, 0.02), Q(1, zh), Q(0, zh)], paan ? '#2563EB' : '#FFFFFF', paan ? '#2563EB' : 'none', { fillOpacity: paan ? 0.12 : 0.001, strokeDasharray: '5 4', ...pd }, -0.01);
          continue;
        }
        const ontwerp = pw.doek ? doekMap.get(gDoek || t.doeken?.[sg.key]) : null;
        const kl = pw.doek ? ontwerp?.eigenschappen?.kleur || pw.kleur : pw.kleur;
        const boven = vrij && panelen.length === 1 ? [...tops].reverse() : [Q(1, zh), Q(0, zh)];
        // PVC hangt als één doek per travee: geen naden per meter. Modules (glas, ABS, hout) wel met hun rand.
        const module = pw.glas || pw.paneel || pw.hout || pw.raster || pw.vakken || pw.deur;
        // Steigerhout met glas: het paneel zelf is glas (doorzichtig); hout en kaders komen er als latten op.
        const glasHout = pw.raster && !mini;
        vast = null; vlak([Q(0, 0), Q(1, 0), ...boven], glasHout ? '#C3D3DE' : kl, paan ? '#2563EB' : module ? '#B6BCC4' : 'vul', { fillOpacity: glasHout ? 0.16 : pw.dekking, strokeWidth: paan ? 2.5 : 0.7, ...pd });
        vast = lagen[lagen.length - 1].d;
        if (mini && !pw.deur && !pw.raster) continue;
        // Details net buiten het wandvlak (in 3D zichtbaar, geen z-gevecht): latten, kaders, stijlen en panelen.
        const nx = (by - ay) / (len || 1); const ny = -(bx - ax) / (len || 1);
        const D = (u, z, e = 0.012) => { const q = Q(u, z); return [q[0] + nx * e, q[1] + ny * e, z]; };
        const strip = (u0, z0, u1, z1, kleur, op = 1, e = 0.012) => vlak([D(u0, z0, e), D(u1, z0, e), D(u1, z1, e), D(u0, z1, e)], kleur, 'vul', { fillOpacity: op, ...geen }, 0.005);
        const bu = (m0) => m0 / Math.max(0.05, pl); // meter → fractie van het paneel
        // Steigerhout zoals op de plannen van de tentbouwer (Altiro): warme, licht verschillende planken met een donkere
        // naad, zwarte profielen en ramen met een zwart roedenraster; deuren in lichter hout met kruisverband.
        const HOUTK = ['#B5A06B', '#A8935F', '#BFAB77', '#9B8755']; const DEURK = ['#DDD0A6', '#D2C497', '#E3D7AF', '#CDBE8F']; const HZW = '#2A2622'; const HREGEL = '#C9BB8C';
        // Georgische ramen (PVC met vensterstrook): helder raam met witte roeden in elk vak van 1 m.
        if (pw.strook) { const z0 = 1.0; const z1 = Math.min(2.0, zh - 0.3); strip(0.08, z0, 0.92, z1, '#C9DCEB', 0.55, 0.008); for (const u of [0.08, 0.5 - bu(0.012), 0.92 - bu(0.025)]) strip(u, z0, u + bu(0.025), z1, '#F8FAFC'); for (const z of [z0, (z0 + z1) / 2, z1 - 0.025]) strip(0.08, z, 0.92, z + 0.025, '#F8FAFC'); }
        // Glaswand: aluminium kader met een onderregel en een tussenregel.
        if (pw.glas && !pw.deur && !mini) { for (const u of [0, 1 - bu(0.05)]) strip(u, 0, u + bu(0.05), zh, alu); for (const z of [0, 0.25, zh - 0.06]) strip(0, z, 1, z + 0.06, alu); strip(0, 0.06, 1, 0.25, '#D1D5DB', 0.95, 0.006); }
        // ABS-wand: harde panelen met een groef om de 50 cm en een aluminium stijl.
        if (pw.paneel && !mini) {
          // ABS-cassette: een ingezet vak met schuine ribben per paneel van 1 m, en een aluminium stijl.
          const r = bu(0.09); strip(r, 0.12, 1 - r, zh - 0.12, '#F3F4F6', 1, 0.01);
          for (const [u0, u1] of [[r, 1 - r]]) for (const zz of [0.25, 0.42, 0.59].map((f) => f * zh)) { const w0 = 0.05; vlak([D(u0 + bu(0.05), zz, 0.018), D(u1 - bu(0.05), zz + 0.22, 0.018), D(u1 - bu(0.05), zz + 0.22 + w0, 0.018), D(u0 + bu(0.05), zz + w0, 0.018)], '#D9DDE2', 'vul', geen, 0.006); }
          strip(1 - bu(0.04), 0, 1, zh, alu);
        }
        // Steigerhout dicht: staande planken van ± 20 cm, in licht verschillende tinten.
        if (pw.hout && !pw.raster && !pw.deur && !mini) { strip(0, 0, 1, zh, '#3A3324', 1, 0.008); const nb = Math.max(2, Math.round(pl / 0.2)); for (let k2 = 0; k2 < nb; k2++) strip(k2 / nb + bu(0.008), 0.04, (k2 + 1) / nb - bu(0.008), zh - 0.08, HOUTK[(k2 * 7 + sg.i * 3 + pn.i * 5) % 4]); strip(0, zh - 0.08, 1, zh, HZW, 1, 0.016); strip(0, 0, 1, 0.04, HZW, 1, 0.016); }
        // Steigerhout met glas: houten onderpaneel, glas in een houten kader met een tussenregel.
        if (pw.raster && !mini) {
          const zo = 0.75; const zt = zh - 0.1; const r = bu(0.05);
          strip(0, 0, 1, zo, '#3A3324', 1, 0.008);
          const nb = Math.max(2, Math.round(pl / 0.2)); for (let k2 = 0; k2 < nb; k2++) strip(k2 / nb + bu(0.008), 0.04, (k2 + 1) / nb - bu(0.008), zo, HOUTK[(k2 * 5 + sg.i + pn.i * 3) % 4]);
          // Zwart kader met roeden: 2 ruiten breed, 3 hoog.
          for (const z of [zo, zo + (zt - zo) / 3, zo + (2 * (zt - zo)) / 3, zt]) strip(0, z - 0.02, 1, z + 0.03, HZW, 1, 0.016);
          for (const u of [0, 0.5 - r / 2, 1 - r]) strip(u, zo, u + r, zt, HZW, 1, 0.016);
          strip(0, zt, 1, zh, HZW, 1, 0.016); strip(0, 0, 1, 0.04, HZW, 1, 0.016);
        }
        if (pw.vakken && !pw.hout) for (const z of [0.6, zh - 0.45]) strip(0, z, 1, z + 0.02, '#CBD5E1');
        if (pw.rits) { strip(0.5 - bu(0.012), 0, 0.5 + bu(0.012), zh - 0.05, '#4B5563'); strip(0.5 - bu(0.04), zh - 0.25, 0.5 + bu(0.04), zh - 0.2, '#374151'); }
        if (pw.deur) {
          // Deur: 0,9 m (enkel) of 1,8 m (dubbel) in zijn paneel(en), duidelijk getekend met kader en klinken.
          const db = Math.min(pl - 0.08, pn.n === 2 ? 1.8 : 0.9); const f0 = 0.5 - db / pl / 2; const f1 = 0.5 + db / pl / 2; const dh = Math.min(vh + 2.1, zh - 0.1);
          vlak([D(f0, vh, 0.01), D(f1, vh, 0.01), D(f1, dh, 0.01), D(f0, dh, 0.01)], pw.glas ? '#B9D3E6' : pw.hout ? '#CFC193' : '#EEF0F2', pw.hout ? '#2A2622' : '#4B5563', { fillOpacity: pw.glas ? 0.45 : 1, strokeWidth: 1.8 * lw, ...pd }, 0.006);
          const vl = pn.n === 2 ? [[f0, 0.5], [0.5, f1]] : [[f0, f1]]; const kd = bu(0.06); const kk = pw.hout ? '#2A2622' : alu;
          if (!mini) {
            // Kader rond de deur en rond elk deurblad; paniekbalk op 1 m.
            strip(f0 - kd, vh, f0, dh + 0.06, kk, 1, 0.016); strip(f1, vh, f1 + kd, dh + 0.06, kk, 1, 0.016); strip(f0 - kd, dh, f1 + kd, dh + 0.06, kk, 1, 0.016);
            for (const [u0, u1] of vl) {
              if (pw.hout) {
                // Steigerhouten deur: staande planken met regels en een kruis (zoals bij een wood tent).
                const nb = Math.max(3, Math.round((u1 - u0) * pl / 0.15)); for (let k2 = 0; k2 < nb; k2++) strip(u0 + ((u1 - u0) * k2) / nb + bu(0.005), vh + 0.02, u0 + ((u1 - u0) * (k2 + 1)) / nb - bu(0.005), dh - 0.02, DEURK[k2 % 4], 1, 0.014);
                const zm = (vh + dh) / 2;
                for (const z of [vh + 0.18, zm - 0.06, dh - 0.3]) strip(u0, z, u1, z + 0.12, HREGEL, 1, 0.02);
                for (const [p0, p1] of [[[u0, vh + 0.3], [u1, zm - 0.06]], [[u1, vh + 0.3], [u0, zm - 0.06]], [[u0, zm + 0.06], [u1, dh - 0.3]], [[u1, zm + 0.06], [u0, dh - 0.3]]]) {
                  const w0 = bu(0.05); vlak([D(p0[0] - w0, p0[1], 0.022), D(p0[0] + w0, p0[1], 0.022), D(p1[0] + w0, p1[1], 0.022), D(p1[0] - w0, p1[1], 0.022)], HREGEL, 'vul', geen, 0.006);
                }
                const links = pn.n === 2 && u0 === f0; strip(links || pn.n === 1 ? u1 - bu(0.14) : u0 + bu(0.04), vh + 1.0, links || pn.n === 1 ? u1 - bu(0.04) : u0 + bu(0.14), vh + 1.04, '#1F2937', 1, 0.03);
              } else {
                strip(u0, vh, u0 + kd / 1.5, dh, kk, 1, 0.016); strip(u1 - kd / 1.5, vh, u1, dh, kk, 1, 0.016); strip(u0, vh, u1, vh + 0.18, pw.glas ? kk : '#D1D5DB', 1, 0.016);
                strip(u0 + bu(0.08), vh + 0.98, u1 - bu(0.08), vh + 1.04, pw.nood || pw.glas ? '#9CA3AF' : '#6B7280', 1, 0.03);
              }
            }
          }
          if (pw.nood) vlak([Q(0.5 - 0.2 / pl, dh + 0.06), Q(0.5 + 0.2 / pl, dh + 0.06), Q(0.5 + 0.2 / pl, dh + 0.26), Q(0.5 - 0.2 / pl, dh + 0.26)], '#16A34A', '#166534', geen, 0.007);
          // Verhoogde vloer zonder terras aan die zijde: een trapje voor de deur.
          if (vh > 0.15 && sg.zijde !== 'I' && !(Number(t.terras?.[sg.zijde]) > 0)) { const nx = (by - ay) / len; const ny = -(bx - ax) / len; trap(Q(f0, 0), Q(f1, 0), [nx, ny], vh); }
        }
      }
      vast = null;
      // Bedrukt doek over de hele wand: het beeld over het segment.
      const ontwerpS = heelDoek && !gDoek ? doekMap.get(t.doeken?.[sg.key]) : null;
      if (ontwerpS?.eigenschappen?.beeld) beeld(P(0, zh), P(1, zh), P(0, 0), publiekeUrl(ontwerpS.eigenschappen.beeld), 0.005);
      vast = S(P(0.5, zh * 0.6))[2];
      for (const o of binnen.get(sg.key) || []) {
        const f0 = Math.max(0, o.f - o.b / len / 2); const f1 = Math.min(1, o.f + o.b / len / 2);
        if (o.type === 'raam') vlak([P(f0, vh + 1), P(f1, vh + 1), P(f1, Math.min(zh - 0.2, vh + 2)), P(f0, Math.min(zh - 0.2, vh + 2))], '#BFDBFE', '#475569', { fillOpacity: 0.8, ...geen }, 0.009);
        else { const dh = Math.min(vh + 2.1, zh - 0.1); vlak([P(f0, vh), P(f1, vh), P(f1, dh), P(f0, dh)], '#94A3B8', '#1F2937', { fillOpacity: 0.95, strokeWidth: 1.4 * lw, ...geen }, 0.009); if (o.dubbel) lijn(P((f0 + f1) / 2, vh), P((f0 + f1) / 2, dh), '#374151', lw, 0.01); }
      }
    }

    bias = 0; vast = null;
    // Doek over de hele gevel: één beeld over zijwand en spits.
    if (m.type === 'kader' || m.type === 'boog') for (const z of ['V', 'A', ...intergevels(m, t).map((sp) => `I-${sp}`)]) {
      const gd = t.gevelDoek?.[z] && doekMap.get(t.gevelDoek[z]); if (!gd?.eigenschappen?.beeld || g.open.has(`${z}-0`)) continue;
      // Intergevel: het beeld leesbaar vanaf de voorkant (zoals de voorgevel).
      const x = z === 'V' ? 0 : z === 'A' ? m.L : Number(z.split('-')[1]) * m.travee; const yl = z === 'A' ? 0 : m.B; const yr = z === 'A' ? m.B : 0; const n = 16;
      const omtrek = [[x, yl, 0], [x, yr, 0], ...Array.from({ length: n + 1 }, (_, k) => { const y = yr + ((yl - yr) * k) / n; return [x, y, dakHoogte(m, x, y)]; })];
      beeldVorm([x, yl, m.nok], [x, yr, m.nok], [x, yl, 0], omtrek, publiekeUrl(gd.eigenschappen.beeld), -0.03);
    }
    // Terrassen: bordes met leuning en een trap in het midden van de buitenrand.
    const th0 = Number(t.terrasH) > 0 ? Number(t.terrasH) : vh > 0 ? vh : TERRAS_H;
    for (const [z, d0] of Object.entries(t.terras || {})) {
      const d = Number(d0) || 0; if (d <= 0) continue;
      const kant = { V: [[0, m.B], [0, 0], [-1, 0]], A: [[m.L, 0], [m.L, m.B], [1, 0]], L: [[0, 0], [m.L, 0], [0, -1]], R: [[m.L, m.B], [0, m.B], [0, 1]] }[z]; if (!kant) continue;
      const [p0, p1, n] = kant; const O = (p, f) => [p[0] + n[0] * f, p[1] + n[1] * f]; const q0 = O(p0, d); const q1 = O(p1, d);
      vlak([[...p0, th0], [...p1, th0], [...q1, th0], [...q0, th0]], '#C9A26B', '#8A6A45', geen);
      for (const [a, b] of [[q0, q1], [p0, q0], [p1, q1]]) vlak([[...a, 0], [...b, 0], [...b, th0], [...a, th0]], '#A9844F', '#8A6A45', geen);
      const l = Math.hypot(q1[0] - q0[0], q1[1] - q0[1]); const tb = Math.min(1.5, l - 0.5); const fm0 = 0.5 - tb / l / 2; const fm1 = 0.5 + tb / l / 2;
      const Lq = (f) => [q0[0] + (q1[0] - q0[0]) * f, q0[1] + (q1[1] - q0[1]) * f];
      if (th0 > 0.2) { leuning(q0, Lq(fm0), th0); leuning(Lq(fm1), q1, th0); trap(Lq(fm0), Lq(fm1), n, th0); } else leuning(q0, q1, th0);
      if (th0 > 0.2) { leuning(p0, q0, th0); leuning(p1, q1, th0); }
    }

    // Losse vloerstukken (terras, podium, rijplaten) zoals gelegd in "Vloer leggen".
    for (const s of t.stukken || []) {
      const hb = Number(s.b) / 2; const hd = Number(s.d) / 2; const x0 = Number(s.x) - hb; const x1 = Number(s.x) + hb; const y0 = Number(s.y) - hd; const y1 = Number(s.y) + hd;
      const z = Math.max(0.04, Number(s.h) || 0); const kl = s.kleur || '#C9A26B';
      vlak([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], kl, '#4B3A26', { ...geen, strokeWidth: 0.6 });
      for (const [a, b] of [[[x0, y0], [x1, y0]], [[x1, y0], [x1, y1]], [[x1, y1], [x0, y1]], [[x0, y1], [x0, y0]]]) vlak([[...a, 0], [...b, 0], [...b, z], [...a, z]], kl, '#4B3A26', { ...geen, fillOpacity: 0.85, strokeWidth: 0.5 });
    }

    if (isVrijeTent(m)) vrijeTent(g);
    else {
    // Dak
    // Dakvlakken op hun dichtste punt sorteren: lange vlakken vallen anders weg achter gevels en palen bij het draaien.
    const dakVlak = (pts, i, dk, extra = {}) => vlak(pts, dk.kleur, '#9CA3AF', { fillOpacity: dk.dekking, ...(hoofd || kiesLid ? { 'data-dak': i, style: { cursor: dakKies ? 'pointer' : undefined } } : geen), ...extra }, 'min');
    for (let i = 0; i < m.n; i++) {
      const x0 = i * m.travee; const x1 = (i + 1) * m.travee; const dk = dakSoort(t.dakPer?.[i] || t.dak);
      const banden = dk.streep && !mini ? 4 : 1;
      for (let bnd = 0; bnd < banden; bnd++) {
        const a0 = x0 + ((x1 - x0) * bnd) / banden; const b0 = x0 + ((x1 - x0) * (bnd + 1)) / banden; const kl = dk.streep && bnd % 2 ? { ...dk, kleur: dk.streep } : dk;
        // Het dakzeil steekt aan de gevels een beetje over het spant, zodat het frame eronder verdwijnt.
        const OV = mini ? 0 : 0.09; const a = i === 0 && bnd === 0 ? a0 - OV : a0; const b = i === m.n - 1 && bnd === banden - 1 ? b0 + OV : b0;
        if (m.type === 'kader') {
          dakVlak([[a, 0, m.zijH], [b, 0, m.zijH], [b, m.B / 2, m.nok], [a, m.B / 2, m.nok]], i, kl);
          dakVlak([[a, m.B, m.zijH], [b, m.B, m.zijH], [b, m.B / 2, m.nok], [a, m.B / 2, m.nok]], i, kl);
        } else if (m.type === 'boog') {
          const n = mini ? 6 : 12;
          for (let k = 0; k < n; k++) { const y0 = (m.B * k) / n; const y1 = (m.B * (k + 1)) / n; dakVlak([[a, y0, dakHoogte(m, a, y0)], [b, y0, dakHoogte(m, b, y0)], [b, y1, dakHoogte(m, b, y1)], [a, y1, dakHoogte(m, a, y1)]], i, kl); }
        }
      }
      // Boord van het dakzeil: aan de gevels en langs de dakrand hangt het zeil ± 20 cm naar beneden over het frame
      // (zoals bij een verhuurtent: van buiten zie je enkel de staanders, niet de spanten of de nokbalk).
      if ((m.type === 'kader' || m.type === 'boog') && !mini) {
        const BD = 0.2; const OV = 0.09; const nS = m.type === 'kader' ? 2 : 16;
        const gevel = (x) => { for (let k = 0; k < nS; k++) { const y0 = (m.B * k) / nS; const y1 = (m.B * (k + 1)) / nS; const h0 = dakHoogte(m, Math.max(0, Math.min(m.L, x)), y0); const h1 = dakHoogte(m, Math.max(0, Math.min(m.L, x)), y1); vlak([[x, y0, h0 + 0.01], [x, y1, h1 + 0.01], [x, y1, h1 - BD], [x, y0, h0 - BD]], dk.kleur, 'vul', { fillOpacity: Math.max(0.85, dk.dekking), ...geen }); } };
        if (i === 0) gevel(-OV); if (i === m.n - 1) gevel(m.L + OV);
        for (const [y, yo] of [[0, -0.07], [m.B, m.B + 0.07]]) { const xa = i === 0 ? -OV : x0; const xb = i === m.n - 1 ? m.L + OV : x1; vlak([[xa, yo, m.zijH + 0.03], [xb, yo, m.zijH + 0.03], [xb, yo, m.zijH - 0.16], [xa, yo, m.zijH - 0.16]], dk.kleur, 'vul', { fillOpacity: Math.max(0.85, dk.dekking), ...geen }); vlak([[xa, y, m.zijH + 0.02], [xb, y, m.zijH + 0.02], [xb, yo, m.zijH + 0.03], [xa, yo, m.zijH + 0.03]], dk.kleur, 'vul', { fillOpacity: Math.max(0.85, dk.dekking), ...geen }); }
      }
      if (m.type === 'pagode' || m.type === 'vouw') {
        const tp = [(x0 + x1) / 2, m.B / 2, m.nok]; const c = [[x0, 0], [x1, 0], [x1, m.B], [x0, m.B]];
        // Pagode: hol puntdak (vlak aan de rand, steil naar de piek); vouwtent: rechte vlakken.
        // Vouwtent (easy-up): het doek hangt licht door tussen de rand en de punt.
        const nb = m.type === 'pagode' ? (mini ? 3 : 6) : (mini ? 2 : 4); const zf = (f) => m.zijH + (m.nok - m.zijH) * dakBol(m.type, f);
        const L2 = (a, f) => [a[0] + (tp[0] - a[0]) * f, a[1] + (tp[1] - a[1]) * f, zf(f)];
        for (let k = 0; k < 4; k++) {
          const p = c[k]; const q = c[(k + 1) % 4]; const kl = dk.streep && k % 2 ? { ...dk, kleur: dk.streep } : dk;
          for (let b = 0; b < nb; b++) { const f0 = b / nb; const f1 = (b + 1) / nb; const pts = b === nb - 1 ? [L2(p, f0), L2(q, f0), tp] : [L2(p, f0), L2(q, f0), L2(q, f1), L2(p, f1)];
            // Vouwtent: één doek per zijde, zonder lijnen tussen de stroken.
            if (m.type === 'vouw') vlak(pts, kl.kleur, 'vul', { fillOpacity: kl.dekking, ...(hoofd || kiesLid ? { 'data-dak': i, style: { cursor: dakKies ? 'pointer' : undefined } } : geen) }, 'min'); else dakVlak(pts, i, kl); }
        }
        for (let k = 0; k < 4; k++) {
          const p = c[k]; const q = c[(k + 1) % 4];
          if (m.type === 'vouw') {
            // Volant: een band van 30 cm rondom, net buiten de poten, in de kleur van het doek.
            const [nx, ny] = [[0, -1], [1, 0], [0, 1], [-1, 0]][k]; const o = 0.03; const P = (r, z) => [r[0] + nx * o, r[1] + ny * o, z];
            vlak([P(p, m.zijH + 0.02), P(q, m.zijH + 0.02), P(q, m.zijH - 0.3), P(p, m.zijH - 0.3)], dk.kleur, '#9CA3AF', { fillOpacity: 1, ...geen });
          } else vlak([[p[0], p[1], m.zijH], [q[0], q[1], m.zijH], [q[0], q[1], m.zijH - 0.22], [p[0], p[1], m.zijH - 0.22]], dk.kleur, '#9CA3AF', { fillOpacity: Math.max(0.6, dk.dekking), ...geen });
        }
        if (m.type === 'pagode') lijn(tp, [tp[0], tp[1], m.nok + 0.35], alu, 2 * lw, -0.01);
      }
    }

    // Constructie: staanders, dakliggers, gevelstaanders, dakrand.
    const spanten = Array.from({ length: m.n + 1 }, (_, k) => k * m.travee);
    for (const x of spanten) {
      for (const y of [0, m.B]) lijn([x, y, 0], [x, y, m.zijH], m.type === 'vouw' ? VOUW_FRAME : alu, m.type === 'vouw' ? kolom * 0.5 : kolom, 0.01);
      if (m.type === 'kader' || m.type === 'boog') { const n = m.type === 'kader' ? 2 : 12; for (let k = 0; k < n; k++) { const y0 = (m.B * k) / n; const y1 = (m.B * (k + 1)) / n; lijn([x, y0, dakHoogte(m, x, y0)], [x, y1, dakHoogte(m, x, y1)], alu, kolom * 0.85, 'min'); } }
    }
    if (m.type !== 'vouw') for (const y of [0, m.B]) lijn([0, y, m.zijH], [m.L, y, m.zijH], alu, kolom * 0.7, 0.01);
    if (m.type === 'kader') lijn([0, m.B / 2, m.nok], [m.L, m.B / 2, m.nok], alu, kolom * 0.6, 'min');
    if (m.type === 'kader' || m.type === 'boog') for (const sg of segs.filter((x) => (x.zijde === 'V' || x.zijde === 'A' || x.zijde === 'I') && !t.gevelVrij?.[x.zijde])) { const [x, y] = sg.b; if (y > 0.01 && y < m.B - 0.01) lijn([x, y, 0], [x, y, dakHoogte(m, x, y)], alu, kolom * 0.8, 0.01); }
    if (m.type === 'pagode' || m.type === 'vouw') for (let i = 0; i < m.n; i++) {
      const x0 = i * m.travee; const x1 = x0 + m.travee; const tp = [(x0 + x1) / 2, m.B / 2, m.nok]; const nb = m.type === 'pagode' ? 6 : 4;
      for (const [x, y] of [[x0, 0], [x1, 0], [x1, m.B], [x0, m.B]]) for (let b = 0; b < nb; b++) { const P = (f) => [x + (tp[0] - x) * f, y + (tp[1] - y) * f, m.zijH + (m.nok - m.zijH) * dakBol(m.type, f)]; lijn(P(b / nb), P((b + 1) / nb), m.type === 'vouw' ? VOUW_FRAME : alu, kolom * (m.type === 'vouw' ? 0.25 : 0.5), 0.02); }
    }
    if (!mini && m.type !== 'vouw') for (const x of spanten) for (const y of [0, m.B]) { const v = S([x, y, 0]); prims.push({ k: 'voet', p: W3([x, y, 0]) }); lagen.push({ d: v[2] + 0.05, el: (k) => <rect key={k} x={v[0] - 5} y={v[1] - 2.5} width={10} height={5} fill="#6B7280" /> }); }

    }
    // Luifel aan een gevel
    for (const [z, d] of [['V', lV], ['A', lA]]) if (d > 0) {
      const x = z === 'V' ? 0 : m.L; const xo = z === 'V' ? -d : m.L + d; const y0 = m.B * 0.15; const y1 = m.B * 0.85; const h0 = Math.min(m.zijH, 2.6) + 0.1; const h1 = h0 - 0.3;
      vlak([[x, y0, h0], [x, y1, h0], [xo, y1, h1], [xo, y0, h1]], dakSoort(t.dak).kleur, '#9CA3AF', { fillOpacity: 0.95, ...geen });
      for (const y of [y0, y1]) lijn([xo, y, 0], [xo, y, h1], alu, kolom * 0.7, 0.01);
    }
  }
  Tf = (q) => q; lidNu = null;

  // Signing frames: buizenkader boven de dakrand met een banner. Gekoppelde frames die op één lijn aansluiten (ook over
  // gekoppelde tenten heen) zijn één doorlopend kader met één banner: het beeld loopt over de hele lengte en wordt per
  // deel uitgeknipt. Elk deel sorteert op zijn eigen dichtste punt: vooraan vóór het dak, achteraan erachter.
  for (const r of frameRuns(leden)) {
    const u = [(r.B[0] - r.A[0]) / r.len, (r.B[1] - r.A[1]) / r.len]; const n = [u[1] * FRAME_UIT, -u[0] * FRAME_UIT];
    const zh = Math.max(...r.delen.map((d) => leden[d.k].m.zijH)); const z0 = zh + FRAME_Z0; const z1 = zh + FRAME_Z1;
    const Pw = (f, z) => [r.A[0] + u[0] * r.len * f + n[0], r.A[1] + u[1] * r.len * f + n[1], z];
    const bm = bannerMaat(r.len); const fi0 = bm.ins / r.len; const fi1 = 1 - fi0; const zb0 = z0 + FRAME_RAND; const zb1 = z1 - FRAME_RAND;
    const fo = doekMap.get(r.doek); const kl = fo?.eigenschappen?.kleur || '#3730A3'; const href = fo?.eigenschappen?.beeld ? publiekeUrl(fo.eigenschappen.beeld) : null;
    const fVan = (p) => ((p[0] - r.A[0]) * u[0] + (p[1] - r.A[1]) * u[1]) / r.len; const meer = r.delen.length > 1;
    r.delen.forEach((d, i) => {
      const g = leden[d.k]; lidNu = g.hoofd ? null : g.k; const eerste = i === 0; const laatste = i === r.delen.length - 1;
      const fa = fVan(d.A); const fb = fVan(d.B); const f0 = Math.max(fi0, fa); const f1 = Math.min(fi1, fb);
      const data = g.hoofd ? { 'data-seg': d.key, 'data-frame': '1', style: { cursor: kies || drop ? 'pointer' : undefined } } : { ...geen, 'data-frame': '1' };
      const q = [Pw(f0, zb0), Pw(f1, zb0), Pw(f1, zb1), Pw(f0, zb1)];
      vlak(q, kl, meer ? 'none' : '#1E1B4B', { ...data, fillOpacity: 0.97 }, 'min');
      if (href) beeldVorm(Pw(fi0, zb1), Pw(fi1, zb1), Pw(fi0, zb0), q, href, 0.03);
      // Rand van de banner zonder naad tussen de delen; buizen boven en onder; staanders aan de uiteinden en, tussen
      // twee delen, een tussenstaander achter de banner (enkel zichtbaar boven en onder het doek).
      if (meer) { for (const z of [zb0, zb1]) lijn(Pw(f0, z), Pw(f1, z), '#1E1B4B', 0.8, 'min'); if (eerste) lijn(Pw(f0, zb0), Pw(f0, zb1), '#1E1B4B', 0.8, 'min'); if (laatste) lijn(Pw(f1, zb0), Pw(f1, zb1), '#1E1B4B', 0.8, 'min'); }
      for (const z of [z0, z1]) lijn(Pw(fa, z), Pw(fb, z), '#9CA3AF', 1.6 * lw, 'min');
      if (eerste) lijn(Pw(fa, z0 - 0.1), Pw(fa, z1), '#9CA3AF', 1.8 * lw, 'min');
      if (laatste) lijn(Pw(fb, z0 - 0.1), Pw(fb, z1), '#9CA3AF', 1.8 * lw, 'min');
      else { lijn(Pw(fb, z0 - 0.1), Pw(fb, zb0), '#9CA3AF', 1.8 * lw, 'min'); lijn(Pw(fb, zb1), Pw(fb, z1), '#9CA3AF', 1.8 * lw, 'min'); }
    });
  }
  lidNu = null;

  lagen.sort((a, b) => b.d - a.d);
  const grond = [[Math.min(...gx) - 2, Math.min(...gy) - 2], [Math.max(...gx) + 2, Math.min(...gy) - 2], [Math.max(...gx) + 2, Math.max(...gy) + 2], [Math.min(...gx) - 2, Math.max(...gy) + 2]].map(([x, y]) => S([x, y, 0]));
  const m = leden[0].m;
  return { lagen, prims, grond, m, leden };
}

function TentDrie0({ it, el, tent, groep = null, items = null, doekMap = new Map(), vloer = false, mini = false, interactief = !mini, kies, dakKies, drop, gekozen = null, gekozenPan = null, kiesLid = null }) {
  const ref = useRef(null); const [maat, setMaat] = useState({ w: 600, h: 400 });
  const [stand, setStand] = useState([32, 24]); const [zoom, setZoom] = useState(1); const [schuif, setSchuif] = useState([0, 0]); const sleep = useRef(null);
  useEffect(() => { const e = ref.current; if (!e) return undefined; const ro = new ResizeObserver(() => setMaat({ w: e.clientWidth || 600, h: e.clientHeight || 400 })); ro.observe(e); return () => ro.disconnect(); }, []);
  const [over, setOver] = useState(null);
  const clipPre = useMemo(() => `tg${Math.random().toString(36).slice(2, 8)}`, []);
  const { lagen, grond, m } = tentTeken({ it, el, tent, groep, items, doekMap, vloer, mini, kies, dakKies, drop, gekozen, gekozenPan, kiesLid }, { stand, zoom, schuif, maat, clipPre, over });

  // Draaien, zoomen, verschuiven (zoals de stellingbouwer).
  const vingers = useRef(new Map()); const [schuifModus, setSchuifModus] = useState(false);
  const zoomOm = (f, px, py) => { setZoom((z0) => { const nz = Math.max(0.3, Math.min(20, z0 * f)); const k = nz / z0; const cx = maat.w / 2; const cy = maat.h / 2; setSchuif(([sx, sy]) => [(px - cx) - ((px - cx) - sx) * k, (py - cy) - ((py - cy) - sy) * k]); return nz; }); };
  const lokaal = (e) => { const b = ref.current.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  const onder = (e) => { const n = document.elementFromPoint(e.clientX, e.clientY); const pan = n?.getAttribute?.('data-pan'); return { lid: n?.getAttribute?.('data-lid') ?? null, seg: n?.getAttribute?.('data-seg') || null, pan: pan != null ? Number(pan) : null, dak: n?.getAttribute?.('data-dak') ?? null, frame: !!n?.getAttribute?.('data-frame') }; };
  const neer = (e) => {
    if (!interactief) return; vingers.current.set(e.pointerId, lokaal(e)); e.currentTarget.setPointerCapture?.(e.pointerId);
    if (vingers.current.size === 2) { const [a, b] = [...vingers.current.values()]; sleep.current = { knijp: Math.hypot(a[0] - b[0], a[1] - b[1]), hoek: Math.atan2(b[1] - a[1], b[0] - a[0]), mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; return; }
    sleep.current = { x: e.clientX, y: e.clientY, st: stand, sc: schuif, pan: schuifModus || e.button !== 0 || e.shiftKey, klik: onder(e), ver: 0 };
  };
  const beweeg = (e) => {
    const g = sleep.current; if (!g) return;
    if (vingers.current.has(e.pointerId)) vingers.current.set(e.pointerId, lokaal(e));
    if (g.knijp != null && vingers.current.size === 2) {
      const [a, b] = [...vingers.current.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (d > 10) { zoomOm(d / g.knijp, mid[0], mid[1]); g.knijp = d; }
      const hk = Math.atan2(b[1] - a[1], b[0] - a[0]); let dh = hk - g.hoek; if (dh > Math.PI) dh -= 2 * Math.PI; if (dh < -Math.PI) dh += 2 * Math.PI;
      if (Math.abs(dh) > 0.002) { setStand(([h0, k0]) => [h0 - (dh * 180) / Math.PI, k0]); g.hoek = hk; }
      setSchuif(([sx, sy]) => [sx + mid[0] - g.mid[0], sy + mid[1] - g.mid[1]]); g.mid = mid; return;
    }
    const dx = e.clientX - g.x; const dy = e.clientY - g.y; g.ver = Math.max(g.ver, Math.hypot(dx, dy));
    if (g.ver < 4) return;
    if (g.pan) setSchuif([g.sc[0] + dx, g.sc[1] + dy]); else setStand([g.st[0] - dx * 0.4, Math.max(5, Math.min(85, g.st[1] + dy * 0.25))]);
  };
  const los = (e) => {
    const g = sleep.current; vingers.current.delete(e.pointerId);
    // Een klik (zonder slepen) op een wand of dak = kiezen.
    if (g && g.knijp == null && g.ver < 4 && vingers.current.size === 0) { if (g.klik.lid != null && kiesLid) kiesLid(Number(g.klik.lid), { seg: g.klik.seg || null, pan: g.klik.pan ?? null, dak: g.klik.dak != null ? Number(g.klik.dak) : null }); else if (g.klik.seg && kies) kies(g.klik.seg, g.klik.pan); else if (g.klik.dak != null && dakKies) dakKies(Number(g.klik.dak)); else if (kies) kies(null); }
    if (vingers.current.size === 0) sleep.current = null; else if (vingers.current.size === 1) { const [p] = [...vingers.current.values()]; const b = ref.current.getBoundingClientRect(); sleep.current = { x: p[0] + b.left, y: p[1] + b.top, st: stand, sc: schuif, pan: false, klik: {}, ver: 99 }; }
  };
  const wiel = (e) => { if (!interactief) return; const [px, py] = lokaal(e); zoomOm(e.ctrlKey ? Math.exp(-e.deltaY * 0.01) : e.deltaY < 0 ? 1.15 : 1 / 1.15, px, py); };
  useEffect(() => { const n = ref.current; if (!n || !interactief) return undefined; const stop = (e) => e.preventDefault(); n.addEventListener('wheel', stop, { passive: false }); return () => n.removeEventListener('wheel', stop); }, [interactief]);
  return (
    <div ref={ref} className={`fm-wz${mini ? ' mini' : ''}`} style={interactief ? { touchAction: 'none' } : undefined} onPointerDown={neer} onPointerMove={beweeg} onPointerUp={los} onPointerCancel={los} onWheel={wiel} onContextMenu={(e) => e.preventDefault()}
      onDragOver={drop ? (e) => { e.preventDefault(); const o = onder(e); setOver(o.seg ? `${o.frame ? 'frame' : 'seg'}:${o.seg}${o.pan != null ? `:${o.pan}` : ''}` : o.dak != null ? `dak:${o.dak}` : null); } : undefined}
      onDragLeave={drop ? () => setOver(null) : undefined}
      onDrop={drop ? (e) => { e.preventDefault(); setOver(null); const o = onder(e); const dd = e.dataTransfer.getData('text/fm-tent'); if (o.lid != null && kiesLid) kiesLid(Number(o.lid), { seg: o.seg, pan: o.pan, dak: o.dak != null ? Number(o.dak) : null, drop: dd }); else drop(o, dd); } : undefined}>
      {interactief && (
        <div className="fm-wz-zoom" onPointerDown={(e) => e.stopPropagation()}>
          <button type="button" aria-label="Inzoomen" onClick={() => zoomOm(1.4, maat.w / 2, maat.h / 2)}><Icoon naam="plus" maat={14} /></button>
          <button type="button" aria-label="Uitzoomen" onClick={() => zoomOm(1 / 1.4, maat.w / 2, maat.h / 2)}><Icoon naam="min" maat={14} /></button>
          <button type="button" className={schuifModus ? 'aan' : ''} aria-pressed={schuifModus} title={schuifModus ? 'Slepen verschuift nu (klik om terug te draaien)' : 'Slepen = verschuiven'} onClick={() => setSchuifModus((x) => !x)}><Icoon naam="verplaats" maat={14} /></button>
          <button type="button" aria-label="Terug naar het geheel" title="Terug naar het geheel" onClick={() => { setZoom(1); setSchuif([0, 0]); setStand([32, 24]); }}><Icoon naam="herstel" maat={14} /></button>
        </div>
      )}
      <svg width={maat.w} height={maat.h}>
        <polygon points={P2(grond)} fill="#D4D8CF" />
        {lagen.map((l, k) => l.el(k))}
      </svg>
      {over && <span className="fm-tb-over">{over.startsWith('frame:') ? `Banner op het signing frame (${segNaam(over.slice(6), m)})` : over.startsWith('seg:') ? (() => { const [k, pn] = over.slice(4).split(':'); return `Op ${segNaam(k, m)}${pn != null ? ` · paneel ${Number(pn) + 1}` : ''}`; })() : `Dak travee ${Number(over.slice(4)) + 1}`}</span>}
    </div>
  );
}

export function segNaam(key, m) {
  const d = key.split('-'); const z = d[0]; const g = m.type === 'pagode' || m.type === 'vouw' ? 1 : Math.max(1, Math.round(m.B / 5));
  if (z === 'I') return `intergevel spant ${Number(d[1]) + 1}${g > 1 ? ` deel ${Number(d[2]) + 1}` : ''}`;
  const n = z === 'L' || z === 'R' ? m.n : g;
  return n > 1 ? `${ZIJDEN[z].toLowerCase()} ${Number(d[1]) + 1}` : ZIJDEN[z].toLowerCase();
}

// ---------- Bovenaanzicht: alle zijden aanklikbaar (ook de achterkant) ----------
// Vak dat zijn eigen maat meet en doorgeeft (het aanzicht Boven vult de ruimte).
function BovenVak({ children }) {
  const ref = useRef(null); const [maat, setMaat] = useState(null);
  useEffect(() => { const el = ref.current; if (!el) return undefined; const meet = () => setMaat([el.clientWidth, el.clientHeight]); meet(); const ro = new ResizeObserver(meet); ro.observe(el); return () => ro.disconnect(); }, []);
  return <div ref={ref} className="fm-tb-boven">{maat && children(maat)}</div>;
}
function TentSchema({ m, t, gekozen, onKies, onDrop, open = new Set(), onInter, groot = null, buren = [], onBuur = null, onSleepInter = null }) {
  const tr = t.terras || {}; const d = (k) => Number(tr[k]) || 0;
  // groot = [breedte, hoogte] van het vak: het aanzicht Boven. Dan passen ook de gekoppelde tenten in beeld.
  const bp = groot ? buren.flat() : [];
  const x0 = Math.min(-d('V'), ...bp.map((q) => q[0])); const x1 = Math.max(m.L + d('A'), ...bp.map((q) => q[0]));
  const y0 = Math.min(-d('L'), ...bp.map((q) => q[1])); const y1 = Math.max(m.B + d('R'), ...bp.map((q) => q[1]));
  const rand = groot ? 46 : 20; const W = groot ? Math.max(320, groot[0]) : 260;
  const sc = Math.min((W - 2 * rand) / (x1 - x0), (groot ? Math.max(200, groot[1]) - 2 * rand : 150) / (y1 - y0)); const H = (y1 - y0) * sc + 2 * rand; const X = (x) => rand + (x - x0) * sc; const Y = (y) => rand + (y - y0) * sc;
  const svgRef = useRef(null); const [sleep, setSleep] = useState(null); // { sp, x } intergevel die versleept wordt
  const naarX = (e) => { const r = svgRef.current.getBoundingClientRect(); return (e.clientX - r.left - rand) / sc + x0; };
  const fs = groot ? 12 : 10;
  return (
    <svg ref={svgRef} className={`fm-tb-schema${groot ? ' groot' : ''}`} width={W} height={H} onDragOver={(e) => e.preventDefault()}
      onPointerMove={sleep ? (e) => setSleep({ ...sleep, x: Math.max(m.travee, Math.min(m.L - m.travee, naarX(e))), ver: true }) : undefined}
      onPointerUp={sleep ? () => { if (sleep.ver) onSleepInter?.(`I-${sleep.sp}-0`, sleep.x); else onInter?.(sleep.sp); setSleep(null); } : undefined}
      onPointerLeave={sleep ? () => setSleep(null) : undefined}>
      {groot && buren.map((pts, k) => (
        <g key={`b${k}`} style={{ cursor: onBuur ? 'pointer' : undefined }} onClick={() => onBuur?.(k)}>
          <title>Gekoppelde tent: klik om haar wanden te bewerken</title>
          <polygon points={pts.map(([x, y]) => `${X(x)},${Y(y)}`).join(' ')} fill="#F3F4F6" stroke="#6B7280" strokeWidth={2} />
        </g>
      ))}
      {[['V', -d('V'), 0, d('V'), m.B], ['A', m.L, 0, d('A'), m.B], ['L', 0, -d('L'), m.L, d('L')], ['R', 0, m.B, m.L, d('R')]].filter((q) => d(q[0]) > 0).map(([k, x, y, w, h]) => <rect key={k} x={X(x)} y={Y(y)} width={w * sc} height={h * sc} fill="#E7D3B0" stroke="#A9844F" />)}
      {m.type === 'sail' ? <polygon points={sailOmtrek(m).map(([x, y]) => `${X(x)},${Y(y)}`).join(' ')} fill="#F9FAFB" stroke="#D1D5DB" /> : <rect x={X(0)} y={Y(0)} width={m.L * sc} height={m.B * sc} fill="#F9FAFB" stroke={m.type === 'stretch' ? '#9CA3AF' : '#D1D5DB'} strokeDasharray={m.type === 'stretch' ? '4 3' : undefined} />}
      {m.type === 'stretch' && stretchMasten(m, t).map((ms, k) => <circle key={`m${k}`} cx={X(ms.x)} cy={Y(ms.y)} r={3.5} fill="#6B7280" />)}
      {m.type === 'sail' && sailPieken(m, t).map((p, k) => <circle key={`p${k}`} cx={X(p[0])} cy={Y(p[1])} r={3.5} fill="#A47148" />)}
      {Array.from({ length: m.n - 1 }, (_, k) => (
        <g key={k} style={{ cursor: onInter ? (t.inter?.[k + 1] && onSleepInter ? 'ew-resize' : 'pointer') : undefined }}
          onClick={t.inter?.[k + 1] && onSleepInter ? undefined : () => onInter?.(k + 1)}
          onPointerDown={t.inter?.[k + 1] && onSleepInter ? (e) => { e.preventDefault(); setSleep({ sp: k + 1, x: (k + 1) * m.travee, ver: false }); } : undefined}>
          <title>{t.inter?.[k + 1] ? (onSleepInter ? 'Intergevel: slepen = naar een ander spant, klik = weghalen' : 'Intergevel weghalen') : 'Intergevel plaatsen op deze spant'}</title>
          <line x1={X((k + 1) * m.travee)} y1={Y(0)} x2={X((k + 1) * m.travee)} y2={Y(m.B)} stroke="transparent" strokeWidth={12} />
          {!t.inter?.[k + 1] && <line x1={X((k + 1) * m.travee)} y1={Y(0)} x2={X((k + 1) * m.travee)} y2={Y(m.B)} stroke="#D1D5DB" strokeDasharray="3 3" />}
        </g>
      ))}
      {tentSegmenten(m, t).map((sg) => {
        const gekop = open.has(sg.key) && !t.wanden?.[sg.key];
        const w = gekop ? wandSoort('open') : wandSoort(t.wanden?.[sg.key] || (sg.zijde === 'I' ? 'wit' : standaardWand(m, sg))); const aan = gekozen === sg.key;
        return (
          <g key={sg.key} style={{ cursor: 'pointer' }} onClick={() => onKies(sg.key)} onDrop={(e) => { e.preventDefault(); e.stopPropagation(); onDrop({ seg: sg.key }, e.dataTransfer.getData('text/fm-tent')); }}>
            <line x1={X(sg.a[0])} y1={Y(sg.a[1])} x2={X(sg.b[0])} y2={Y(sg.b[1])} stroke="transparent" strokeWidth={16} />
            <line x1={X(sg.a[0])} y1={Y(sg.a[1])} x2={X(sg.b[0])} y2={Y(sg.b[1])} stroke={aan ? '#2563EB' : gekop ? '#0E7490' : w.k === 'open' ? '#D1D5DB' : w.kleur === '#F8FAFC' ? '#6B7280' : w.kleur} strokeWidth={(aan ? 6 : 4) * (groot ? 1.8 : 1)} strokeDasharray={w.k === 'open' || gekop ? '4 4' : w.deur ? '10 3' : undefined} strokeLinecap="round" />
            {t.frames && sg.key in t.frames && <line x1={X(sg.a[0])} y1={Y(sg.a[1])} x2={X(sg.b[0])} y2={Y(sg.b[1])} stroke="#3730A3" strokeWidth={t.frameKoppel?.[sg.key] ? 3.5 : 2} transform={`translate(${(sg.b[1] - sg.a[1]) / Math.hypot(sg.b[0] - sg.a[0], sg.b[1] - sg.a[1]) * 5} ${-(sg.b[0] - sg.a[0]) / Math.hypot(sg.b[0] - sg.a[0], sg.b[1] - sg.a[1]) * 5})`} />}
          </g>
        );
      })}
      {sleep?.ver && <line x1={X(Math.round(sleep.x / m.travee) * m.travee)} y1={Y(0)} x2={X(Math.round(sleep.x / m.travee) * m.travee)} y2={Y(m.B)} stroke="#2563EB" strokeWidth={3} strokeDasharray="6 4" pointerEvents="none" />}
      <text x={X(m.L / 2)} y={Y(0) - 6} textAnchor="middle" fontSize={fs} fill="#6B7280">Linkerzijde · {getal(m.L)} m</text>
      <text x={X(m.L / 2)} y={Y(m.B) + 14} textAnchor="middle" fontSize={fs} fill="#6B7280">Rechterzijde</text>
      <text x={X(0) - 6} y={Y(m.B / 2)} textAnchor="middle" fontSize={fs} fill="#6B7280" transform={`rotate(-90 ${X(0) - 6} ${Y(m.B / 2)})`}>Voor · {getal(m.B)} m</text>
      <text x={X(m.L) + 12} y={Y(m.B / 2)} textAnchor="middle" fontSize={fs} fill="#6B7280" transform={`rotate(-90 ${X(m.L) + 12} ${Y(m.B / 2)})`}>Achter</text>
    </svg>
  );
}

// ---------- De bouwer ----------
const r3 = (x) => Math.round(x * 1000) / 1000;
// De bouwer bewerkt één tent tegelijk; gekoppelde tenten bewerk je in dezelfde bouwer (klik erop in 3D of kies ze bovenaan).
export default function TentStudio(props) {
  const { it, el, groep, items, elementen = [], onActie, onZet, vloer, onVloer } = props;
  const [lid, setLid] = useState(null); const [zicht, setZicht] = useState('3d');
  const elMap = useMemo(() => new Map(elementen.map((e) => [e.id, e])), [elementen]);
  const it2 = lid ? (items || []).find((x) => x.id === lid) : null; const el2 = it2 ? elMap.get(it2.element_id) : null;
  const groep2 = useMemo(() => (it2 && el2 ? tentGroep(it2, el2, items || [], elMap) : null), [it2, el2, items, elMap]);
  const ledenLijst = (groep || []).map((g) => ({ id: g.it.id, naam: g.it.naam || g.el?.naam || 'Tent' }));
  // Gekoppelde tenten zijn één geheel: klik op een wand van een andere tent maakt die tent actief en voert de klik
  // meteen uit, met dezelfde stap en hetzelfde gekozen wandtype.
  const [start, setStart] = useState(null);
  const stapels = useRef({}); // ongedaan-stapel per tent: blijft bewaard als je naar de andere tent gaat
  const stapelVan = (id) => (stapels.current[id] ||= { terug: [], vooruit: [] });
  const kiesLid = (id, mee = null) => { setStart(mee); setLid(!id || id === it.id ? null : id); };
  if (lid && it2 && el2) {
    return <TentStudioLid key={lid} {...props} it={it2} el={el2} groep={groep2} vloer={it2.velden?.vloer ? elMap.get(it2.velden.vloer) || true : false} onVloer={onActie ? (id) => onActie('tent-vloer', { _it: lid, vloer: id }) : null}
      onZet={(tent) => onActie?.('tent-lid', { _it: lid, tent })} onActie={onActie ? (s, a) => onActie(s, { _it: lid, ...(a || {}) }) : null}
      leden={ledenLijst} actiefLid={lid} kiesLid={kiesLid} zicht={zicht} setZicht={setZicht} start={start} stapel={stapelVan(lid)} />;
  }
  return <TentStudioLid key="hoofd" {...props} onZet={onZet} vloer={vloer} onVloer={onVloer} leden={ledenLijst} actiefLid={it.id} kiesLid={kiesLid} zicht={zicht} setZicht={setZicht} start={start} stapel={stapelVan(it.id)} />;
}

function TentStudioLid({ it, el, schrijven, onZet, onSluit, doeken: ontwerpen = [], vloer = false, groep = null, items = null, elementen = [], onVloer = null, onActie = null, leden = [], actiefLid = null, kiesLid = null, zicht = '3d', setZicht = () => {}, start = null, stapel = null }) {
  const [t, setT] = useState(it.velden?.tent || {});
  const terugL = useRef(stapel?.terug || []); const vooruitL = useRef(stapel?.vooruit || []);
  // Naast elke stap: wat die stap in de gekoppelde tenten veranderde ([{ lid, voor, na }] of null), zodat één Ctrl + Z het geheel terugzet.
  const terugK = useRef(stapel?.terugK || terugL.current.map(() => null)); const vooruitK = useRef(stapel?.vooruitK || vooruitL.current.map(() => null));
  useEffect(() => () => { if (stapel) { stapel.terug = terugL.current; stapel.vooruit = vooruitL.current; stapel.terugK = terugK.current; stapel.vooruitK = vooruitK.current; } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const zetBuren = (buren, kant) => { for (const b of buren || []) onActie?.('tent-lid', { _it: b.lid, tent: b[kant] }); };
  // buren = [{ lid, voor, na }]: dezelfde wijziging in gekoppelde tenten (Hele zijde over de koppeling), in dezelfde ongedaan-stap.
  const zet = (n, buren = null) => { terugL.current.push(t); terugK.current.push(buren?.length ? buren : null); vooruitL.current = []; vooruitK.current = []; setT(n); onZet?.(n); zetBuren(buren, 'na'); };
  const terug = () => { const p = terugL.current.pop(); const b = terugK.current.pop() || null; if (!p) return; vooruitL.current.push(t); vooruitK.current.push(b); setT(p); onZet?.(p); zetBuren(b, 'voor'); };
  const opnieuw = () => { const p = vooruitL.current.pop(); const b = vooruitK.current.pop() || null; if (!p) return; terugL.current.push(t); terugK.current.push(b); setT(p); onZet?.(p); zetBuren(b, 'na'); };
  const m = tentMaten({ ...it, velden: { ...(it.velden || {}), tent: t } }, el);
  const [wand, setWand] = useState(start?.wand ?? null); /* null = kiezen */ const [bereik, setBereik] = useState(start?.bereik || 'paneel'); const heleZijde = bereik === 'zijde'; const [gekozenPan, setGekozenPan] = useState(null); const [ontwerp, setOntwerp] = useState(start?.ontwerp || '');
  const [gekozen, setGekozen0] = useState(null);
  // Gekozen dakvlak (travee); een wand kiezen wist het dak en omgekeerd.
  const [gekozenDak, setGekozenDak] = useState(null);
  // Stappen zoals de stellingbouwer: Bouwen, Branding, Nakijken.
  const [scherm, setScherm0] = useState(start?.scherm || 'bouwen'); const [kijk, setKijk] = useState('vrij');
  const [startWeg, setStartWeg] = useState(() => !!start || Object.keys(it.velden?.tent || {}).length > 0);
  const setGekozen = (k) => { setGekozen0(k); if (k != null) setGekozenDak(null); };
  const [kiesStuk, setKiesStuk] = useState(null); const [hNieuw, setHNieuw] = useState(0);
  const [tentKies, setTentKies] = useState(null); const [tentLengte, setTentLengte] = useState(10); const [dwars, setDwars] = useState(false);
  const doekMap = useMemo(() => new Map(ontwerpen.map((d) => [d.id, d])), [ontwerpen]);
  const open = groep?.[0]?.open || new Set();
  // Komt er een tent tegen deze tent (nieuwe koppeling), dan verdwijnt de wand op die zijde: één geheel.
  const openSleutel = [...open].sort().join('|');
  const vorigOpen = useRef(null);
  useEffect(() => {
    const nu = openSleutel ? openSleutel.split('|') : []; const voor = vorigOpen.current; vorigOpen.current = nu;
    if (!voor || !schrijven) return;
    const nieuw = nu.filter((k) => !voor.includes(k) && t.wanden?.[k]);
    if (!nieuw.length) return;
    const w = { ...t.wanden }; for (const k of nieuw) delete w[k];
    zet({ ...t, wanden: w });
  }, [openSleutel]); // eslint-disable-line react-hooks/exhaustive-deps
  const telling = useMemo(() => tentTelling({ ...it, velden: { ...(it.velden || {}), tent: t } }, el, open, groep), [it, el, t, open, groep]);
  // Materiaalstaat van het geheel: deze tent plus de gekoppelde tenten (een doorlopend signing frame telt enkel bij deze tent).
  const [staatGeheel, setStaatGeheel] = useState(true);
  const tellingGeheel = useMemo(() => {
    const som = new Map(telling.map((x) => [x.naam, x.aantal]));
    for (const g of (groep || []).slice(1)) for (const x of tentTelling(g.it, g.el, g.open || new Set(), null)) som.set(x.naam, (som.get(x.naam) || 0) + x.aantal);
    return [...som.entries()].map(([naam, aantal]) => ({ naam, aantal }));
  }, [telling, groep]);
  const segs = tentSegmenten(m, t);
  // Nakijken geldt voor het geheel: ook de meldingen van de gekoppelde tenten, met hun naam ervoor.
  const meldingenBuren = useMemo(() => (groep || []).slice(1).flatMap((g) => { try { const mg = g.m || tentMaten(g.it, g.el); const tg = g.it?.velden?.tent || {}; return tentMeldingen(mg, tg, tentSegmenten(mg, tg), standaardWand(mg)).map((x) => ({ ...x, tekst: `${g.it?.naam || g.el?.naam || 'Gekoppelde tent'}: ${x.tekst}` })); } catch { return []; } }), [groep]);
  const meldingen = useMemo(() => [...tentMeldingen(m, t, segs, standaardWand(m)), ...meldingenBuren, ...groepMeldingen(m, groep)], [t, m.L, m.B, m.n, m.type, groep, meldingenBuren]); // eslint-disable-line react-hooks/exhaustive-deps
  const setScherm = (k) => { setScherm0(k); if (k !== 'bouwen') setZicht('3d'); if (k === 'branding') setWand((w) => (w === 'doek' || w === 'frame' ? w : 'doek')); else if (k === 'bouwen') setWand((w) => (w === 'doek' || w === 'frame' ? null : w)); };
  const startMet = (pr) => { const wanden = {}; for (const sg of segs) if (sg.zijde !== 'I' && !open?.has(sg.key)) wanden[sg.key] = (sg.zijde === 'V' || sg.zijde === 'A') && pr.gevel ? pr.gevel : pr.wand; if (pr.voor) { const v = segs.filter((sg) => sg.zijde === 'V'); const mid = v[Math.floor(v.length / 2)] || segs[0]; if (mid && !open.has(mid.key)) wanden[mid.key] = pr.voor; } zet({ ...t, wanden, panelen: {} }); setStartWeg(true); };
  const modulair = m.type === 'kader' || m.type === 'boog'; const vrij = isVrijeTent(m);
  const zetMastH = (k, v) => { const hs = [...(t.mastHs || [])]; hs[k] = Number(v) > 0 ? Number(v) : undefined; zet({ ...t, mastHs: hs }); };
  // Intergevel naar een ander spant slepen: wand, doek en panelen gaan mee.
  const verplaatsInter = (seg, x) => {
    if (!schrijven || !seg?.startsWith('I-') || !(m.n > 1)) return;
    const sp = Number(seg.split('-')[1]); const nsp = Math.max(1, Math.min(m.n - 1, Math.round(x / m.travee)));
    if (nsp === sp || t.inter?.[nsp]) return;
    const inter = { ...(t.inter || {}) }; delete inter[sp]; inter[nsp] = true;
    const her = (o) => { if (!o) return o; const n = {}; for (const [k, v] of Object.entries(o)) { const d = k.split('-'); n[d[0] === 'I' && Number(d[1]) === sp ? `I-${nsp}-${d[2]}` : k] = v; } return n; };
    zet({ ...t, inter, wanden: her(t.wanden), doeken: her(t.doeken), panelen: her(t.panelen), frames: her(t.frames) });
    if (gekozen?.startsWith(`I-${sp}-`)) setGekozen(`I-${nsp}-${gekozen.split('-')[2]}`);
  };
  const zetInter = (sp) => { if (!schrijven) return; const inter = { ...(t.inter || {}) }; if (inter[sp]) delete inter[sp]; else inter[sp] = true; zet({ ...t, inter }); };
  // Signing frames: t.frames per tent; frames met dezelfde t.frameKoppel-id die op één lijn aansluiten zijn één kader met
  // één banner, ook over de gekoppelde tenten van de groep heen (runs). Een wijziging aan een andere tent gaat via het plan.
  const frLeden = useMemo(() => frameLeden({ ...it, velden: { ...(it.velden || {}), tent: t } }, el, groep, open), [it, el, t, groep, open]);
  const runs = useMemo(() => frameRuns(frLeden), [frLeden]);
  // Delen (uit runs) aanpassen: banner (doek) en/of koppel-id (null = weg). basis0 = de eigen tent om van te vertrekken.
  const zetDelen = (delen, { doek, koppel } = {}, basis0 = null) => {
    let eigen = basis0;
    frLeden.forEach((g, k) => {
      const mijn = delen.filter((d) => d.k === k); if (!mijn.length) return;
      const tk = k === 0 && basis0 ? basis0 : g.t; const fr = { ...(tk.frames || {}) }; const fk = { ...(tk.frameKoppel || {}) };
      for (const d of mijn) { if (!(d.key in fr)) continue; if (doek !== undefined) fr[d.key] = doek; if (koppel === null) delete fk[d.key]; else if (koppel) fk[d.key] = koppel; }
      const n = { ...tk, frames: fr, frameKoppel: Object.keys(fk).length ? fk : undefined };
      if (k === 0) eigen = n; else if (onActie && groep?.[k]?.it?.id) onActie('tent-lid', { _it: groep[k].it.id, tent: n });
    });
    if (eigen) zet(eigen);
  };
  // Frame plaatsen of weghalen (id null = wisselen; '' = plaatsen; ontwerp-id = plaatsen met banner, over het hele gekoppelde kader).
  const zetFrame = (key, id) => { if (!schrijven || !key || key.startsWith('I-')) return; const fr = { ...(t.frames || {}) }; const fk = { ...(t.frameKoppel || {}) }; const keys = heleZijde ? segs.filter((x) => segGroep(x.key) === segGroep(key)).map((x) => x.key) : [key];
    const weg = id == null && key in fr; for (const k of keys) { if (weg) { delete fr[k]; delete fk[k]; } else fr[k] = id || fr[k] || ''; }
    const basis = { ...t, frames: fr, frameKoppel: Object.keys(fk).length ? fk : undefined }; const r = id ? runVan(runs, key) : null;
    if (r && r.delen.length > 1) zetDelen(r.delen, { doek: id }, basis); else zet(basis); setGekozen(key); };
  const zetBanner = (key, id) => { const r = runVan(runs, key); if (!schrijven || !r) return; zetDelen(r.delen, { doek: id }, t); };
  // Twee aansluitende kaders worden één (zelfde koppel-id, één banner); ontkoppelen = weer aparte frames met elk hun banner.
  const koppelRuns = (r, q) => { if (!schrijven || !r || !q) return; zetDelen([...r.delen, ...q.delen], { koppel: r.koppel || q.koppel || `fk${Math.random().toString(36).slice(2, 8)}`, doek: r.doek || q.doek || undefined }, t); };
  const ontkoppelRun = (r) => { if (!schrijven || !r) return; zetDelen(r.delen, { koppel: null }, t); };
  const zetTerras = (z, v) => zet({ ...t, terras: { ...(t.terras || {}), [z]: Math.max(0, Math.round((Number(v) || 0) * 100) / 100) } });

  // Een wandsoort op een segment (of de hele zijde) zetten; een ontwerp = bedrukt doek.
  const zetWand = (key, soort, ontwerpId = null, enkel = false) => {
    if (!schrijven || !key) return;
    const keys = heleZijde && !enkel ? segs.filter((s) => segGroep(s.key) === segGroep(key)).map((s) => s.key) : [key];
    const wanden = { ...(t.wanden || {}) }; const dk = { ...(t.doeken || {}) };
    const pan = { ...(t.panelen || {}) };
    for (const k of keys) { wanden[k] = soort; delete pan[k]; if (soort === 'doek' && ontwerpId) dk[k] = ontwerpId; else delete dk[k]; }
    // Hele zijde loopt door over de koppeling: de segmenten van een gekoppelde tent die in het verlengde van deze zijde liggen krijgen dezelfde wand.
    const buren = [];
    if (heleZijde && !enkel && (groep || []).length > 1) {
      const eigen = segs.filter((sg) => keys.includes(sg.key) && sg.a && sg.b); const s0 = eigen[0];
      if (s0) {
        const dx = s0.b[0] - s0.a[0]; const dy = s0.b[1] - s0.a[1]; const dl = Math.hypot(dx, dy) || 1; const ux = dx / dl; const uy = dy / dl;
        const afstand = (q) => Math.abs((q[0] - s0.a[0]) * uy - (q[1] - s0.a[1]) * ux);
        for (const g of groep.slice(1)) {
          try {
            const tg = g.it?.velden?.tent || {}; const mg = g.m || tentMaten(g.it, g.el); if (!g.T || !g.it?.id) continue;
            const raak = tentSegmenten(mg, tg).filter((sg) => sg.zijde !== 'I' && sg.a && sg.b && !(g.open?.has(sg.key) && !tg.wanden?.[sg.key]) && afstand(g.T(sg.a)) < 0.3 && afstand(g.T(sg.b)) < 0.3).map((sg) => sg.key);
            if (!raak.length) continue;
            const w2 = { ...(tg.wanden || {}) }; const d2 = { ...(tg.doeken || {}) }; const p2 = { ...(tg.panelen || {}) };
            for (const k of raak) { w2[k] = soort; delete p2[k]; if (soort === 'doek' && ontwerpId) d2[k] = ontwerpId; else delete d2[k]; }
            buren.push({ lid: g.it.id, voor: tg, na: { ...tg, wanden: w2, doeken: d2, panelen: p2 } });
          } catch { /* die tent blijft zoals ze is */ }
        }
      }
    }
    zet({ ...t, wanden, doeken: dk, panelen: pan }, buren); setGekozen(key); setGekozenPan(null);
    if (buren.length) meld(`Hele zijde, ook in ${buren.length === 1 ? 'de gekoppelde tent' : `${buren.length} gekoppelde tenten`}`);
  };
  // Eén paneel van 1 m (raam, paneel, deur …); een dubbele deur neemt dit en het volgende paneel.
  const perPaneel = (soort) => !vrij && soort !== 'doek';
  const zetPaneel = (key, i, soort) => {
    if (!schrijven || key == null || i == null) return;
    const sg = segs.find((x) => x.key === key); if (!sg) return;
    const n = wandPanelen(m, t, sg, sg.zijde === 'I' ? 'wit' : standaardWand(m, sg)); const max = n.length ? n[n.length - 1].i + n[n.length - 1].n : 1;
    let j = i; if (wandSoort(soort).deur === 2 && j >= max - 1) j = Math.max(0, max - 2);
    const pan = { ...(t.panelen || {}) }; const rij = { ...(pan[key] || {}) };
    rij[j] = soort; if (wandSoort(soort).deur === 2) delete rij[j + 1];
    pan[key] = rij; zet({ ...t, panelen: pan }); setGekozen(key); setGekozenPan(j);
  };
  const zetWandOfPaneel = (key, pan, soort, ontwerpId = null) => {
    if (bereik === 'paneel' && pan != null && perPaneel(soort)) zetPaneel(key, pan, soort); else zetWand(key, soort, ontwerpId);
  };
  const zetDak = (i, soort) => { if (!schrijven) return; zet({ ...t, dakPer: { ...(t.dakPer || {}), [i]: soort } }); };
  const drop = (o, data) => {
    if (!data) return;
    if (data.startsWith('wand:') && o.seg) zetWandOfPaneel(o.seg, o.pan, data.slice(5));
    else if (data.startsWith('doek:') && o.seg) { if (wand === 'frame' || o.frame) zetFrame(o.seg, data.slice(5)); else zetWand(o.seg, 'doek', data.slice(5)); }
    else if (data === 'frame' && o.seg) zetFrame(o.seg, '');
    else if (data.startsWith('dak:') && o.dak != null) zetDak(o.dak, data.slice(4));
    else if (data.startsWith('dak:') && o.seg) zet({ ...t, dak: data.slice(4), dakPer: {} });
  };
  const klik = (key, pan = null) => { if (!key) { setGekozen(null); setGekozenPan(null); return; } if (schrijven && wand === 'frame') zetFrame(key, null); else if (schrijven && wand && !(wand === 'doek' && !ontwerp)) zetWandOfPaneel(key, pan, wand === 'doek' ? 'doek' : wand, wand === 'doek' ? ontwerp || null : null); else { setGekozen(key); setGekozenPan(pan); } };

  // Kwam je hier door op een wand of dak van deze tent te klikken (of er iets op te slepen) terwijl een gekoppelde
  // tent actief was: voer die klik nu uit.
  useEffect(() => {
    const k = start?.klik; if (!k) return;
    if (k.drop != null) drop({ seg: k.seg, pan: k.pan, dak: k.dak }, k.drop);
    else if (k.seg) klik(k.seg, k.pan ?? null);
    else if (k.dak != null && scherm === 'bouwen') { setGekozen(null); setGekozenPan(null); setGekozenDak(k.dak); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Kopiëren en plakken van de opmaak van een wand of paneel (Ctrl + C / Ctrl + V), ook naar een gekoppelde tent.
  // Branding werkt zoals in de stellingbouwer: in die stap staat het doek meteen klaar, je kiest een ontwerp en klikt een zijde.
  useEffect(() => { if (scherm === 'branding' && schrijven) setWand((w) => w || 'doek'); }, [scherm]); // eslint-disable-line react-hooks/exhaustive-deps
  const eenheid = useEenheid();
  const [drieWeg, setDrieWeg] = useState(false); // het kleine 3D-venster in Boven en Grondplan kan weg als het in de weg zit
  const [melding, setMelding] = useState(''); const meldT = useRef(null);
  const meld = (x) => { setMelding(x); clearTimeout(meldT.current); meldT.current = setTimeout(() => setMelding(''), 2600); };
  useEffect(() => () => clearTimeout(meldT.current), []);
  const kopieerOpmaak = () => {
    if (!gekozen) return false;
    const pk = gekozenPan != null ? t.panelen?.[gekozen]?.[gekozenPan] : null;
    if (pk) { zetKlembord({ soort: 'tent-paneel', wand: pk }); meld(`Paneel gekopieerd: ${wandSoort(pk).naam}`); return true; }
    const w = t.wanden?.[gekozen] || null; zetKlembord({ soort: 'tent-wand', wand: w, doek: t.doeken?.[gekozen] || null, panelen: t.panelen?.[gekozen] ? { ...t.panelen[gekozen] } : null });
    meld(`Wand gekopieerd${w ? `: ${wandSoort(w).naam}` : ''}`); return true;
  };
  const plakOpmaak = () => {
    const k = klembord('tent-'); if (!k || !schrijven || !gekozen) return false;
    if (k.soort === 'tent-paneel') { if (gekozenPan != null && perPaneel(k.wand)) zetPaneel(gekozen, gekozenPan, k.wand); else zetWand(gekozen, k.wand, null, true); meld('Geplakt'); return true; }
    const wanden = { ...(t.wanden || {}) }; const dk = { ...(t.doeken || {}) }; const pan = { ...(t.panelen || {}) };
    if (k.wand) wanden[gekozen] = k.wand; else delete wanden[gekozen];
    if (k.doek) dk[gekozen] = k.doek; else delete dk[gekozen];
    if (k.panelen) pan[gekozen] = { ...k.panelen }; else delete pan[gekozen];
    zet({ ...t, wanden, doeken: dk, panelen: pan }); meld('Geplakt'); return true;
  };

  const [doekPdfBezig, setDoekPdfBezig] = useState(false);
  const doekZijden = Object.entries(t.doeken || {}).filter(([k, id]) => id && t.wanden?.[k] === 'doek');
  const doekGevels = Object.entries(t.gevelDoek || {}).filter(([, id]) => id);
  const maakDoekPdf = async () => {
    if (doekPdfBezig) return; setDoekPdfBezig(true);
    try {
      const [{ doekenPdfVlak }, drie] = await Promise.all([import('./doekenPdf'), import('./TentDrieGL')]);
      const { prims } = tentTeken({ it, el, tent: t, groep, items, doekMap, vloer });
      const lijst = doekZijden.map(([k, id]) => { const sg = segs.find((x) => x.key === k); if (!sg?.a || !sg?.b) return null;
        return { L: Math.hypot(sg.b[0] - sg.a[0], sg.b[1] - sg.a[1]), H: m.zijH, soort: 'Zijwand', kant: segNaam(k, m), ontwerp: doekMap.get(id)?.naam || '', midden: null, n: null }; }).filter(Boolean);
      // Doek over een hele gevel: bij een kadertent de puntgevel (zijwand tot nok), anders de rechthoek tot de nok.
      for (const [z, id] of doekGevels) lijst.push({ L: m.B, H: m.nok, top: m.type === 'kader' ? [[0, m.zijH], [m.B / 2, m.nok], [m.B, m.zijH]] : null, soort: z === 'V' ? 'Voorgevel' : z === 'A' ? 'Achtergevel' : 'Tussengevel', kant: m.type === 'kader' ? 'hele gevel' : 'hele gevel, rechthoek tot de nok', ontwerp: doekMap.get(id)?.naam || '', midden: null, n: null });
      // Signing frames: één banner per doorlopend kader (ook over de gekoppelde tent heen), met de bestelmaat van de banner.
      try { for (const r of frameRuns(frameLeden({ ...it, velden: { ...(it.velden || {}), tent: t } }, el, groep))) { const bm = bannerMaat(r.len); if (bm.l > 0.05) lijst.push({ L: bm.l, H: bm.h, soort: 'Signing frame', kant: r.delen?.length > 1 ? `${r.delen.length} segmenten doorlopend` : 'boven de dakrand', ontwerp: doekMap.get(r.doek)?.naam || '', midden: null, n: null }); } } catch { /* zonder frames */ }
      await doekenPdfVlak({ doeken: lijst, titel: String(it.velden?.naam || it.naam || el?.naam || 'Tent'), sub: [el?.naam, el?.leverancier].filter(Boolean).join(' · '), maakGroep: (T) => drie.tentGroep(T, prims), voet: 'Maten in mm: breedte van het segment en hoogte van de zijwand. De tentbouwer bevestigt de juiste maat en afwerking van het doek.' });
    } catch (e) { window.alert(`De PDF lukte niet: ${e?.message || e}`); } finally { setDoekPdfBezig(false); }
  };
  const [pdfBezig, setPdfBezig] = useState(false);
  const maakPdf = async () => {
    if (pdfBezig) return; setPdfBezig(true);
    try {
      const [{ bouwerPdf }, { tentGroep }] = await Promise.all([import('./bouwerPdf'), import('./TentDrieGL')]);
      const { prims } = tentTeken({ it, el, tent: t, groep, items, doekMap, vloer });
      const naam = String(it.velden?.naam || it.naam || el?.naam || 'Tent');
      const tp = TENTTYPES.find((x) => x.k === m.type)?.naam || 'Tent';
      await bouwerPdf({ soort: 'tent', titel: naam, sub: [el?.naam, el?.leverancier].filter(Boolean).join(' · '), maakGroep: (T) => tentGroep(T, prims), hoogtes: [m.zijH, m.nok], snede: Math.min(1.2, m.zijH * 0.5),
        namen: { voor: 'Linkerzijde', achter: 'Rechterzijde', links: 'Voorgevel', rechts: 'Achtergevel' },
        kenmerken: [['Type', tp], ['Afmeting', `${getal(m.L)} × ${getal(m.B)} m`], ['Oppervlakte', `${getal(m.L * m.B, 1)} m²`], ['Zijwand', `${getal(m.zijH)} m`], ['Nok', `${getal(m.nok)} m`], ...(m.n > 1 ? [['Traveeën', `${m.n} × ${getal(m.travee)} m`]] : []), ...(el?.leverancier ? [['Leverancier', el.leverancier]] : [])] });
    } catch (e) { window.alert(`De PDF lukte niet: ${e?.message || e}`); } finally { setPdfBezig(false); }
  };
  useEffect(() => {
    const kb = (e) => { if (document.querySelector('[data-concept-ontwerper]')) return; // de doekontwerper ligt erboven
      if (e.target?.tagName === 'INPUT' || e.target?.tagName === 'SELECT') return;
      if (e.key === 'Escape') { e.stopPropagation(); if (gekozen || gekozenDak != null) { setGekozen(null); setGekozenDak(null); } else if (wand) setWand(null); else onSluit(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) opnieuw(); else terug(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && !String(window.getSelection?.() || '')) { if (kopieerOpmaak()) e.preventDefault(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') { if (plakOpmaak()) e.preventDefault(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (['1', '2', '3'].includes(e.key)) { setScherm(['bouwen', 'branding', 'nakijken'][Number(e.key) - 1]); return; }
      if (e.key.toLowerCase() === 'v') { setWand(null); return; }
      // Delete: de gekozen wand terug naar de standaard, het gekozen dakvlak terug naar het hele dak.
      if ((e.key === 'Delete' || e.key === 'Backspace') && schrijven) {
        if (gekozen) { e.preventDefault(); const w = { ...(t.wanden || {}) }; delete w[gekozen]; const pn = { ...(t.panelen || {}) }; delete pn[gekozen]; zet({ ...t, wanden: w, panelen: pn }); }
        else if (gekozenDak != null) { e.preventDefault(); const d = { ...(t.dakPer || {}) }; delete d[gekozenDak]; zet({ ...t, dakPer: d }); }
      }
    };
    window.addEventListener('keydown', kb, true); return () => window.removeEventListener('keydown', kb, true);
  });

  const gw = gekozen ? wandSoort(t.wanden?.[gekozen] || (open.has(gekozen) ? 'open' : gekozen.startsWith('I-') ? 'wit' : standaardWand(m, { zijde: gekozen[0], i: Number(gekozen.split('-')[1]) }))) : null;
  const buren = (groep || []).slice(1);
  useBouwerSchild();
  return createPortal(
    <div className="fm fm-ws" role="dialog" aria-label="Tentbouwer" {...schildProps}>
      <div className="fm-ws-kop">
        <TerugKnop onClick={onSluit} />
        <strong title={el?.naam || ''}>Tentbouwer · {it.naam || el?.naam}</strong>
        <span className="fm-sub">{maat(m.B, eenheid, true)} × {maat(m.L, eenheid)} · {getal(m.L * m.B, 1)} m² · zijwand {maat(m.zijH, eenheid)} · nok {maat(m.nok, eenheid)}</span>
        <div className="fm-segment fm-sb-stappen" role="tablist" aria-label="Stap">
          {[['bouwen', '1 Bouwen'], ['branding', '2 Branding'], ['nakijken', '3 Nakijken']].map(([k, n]) => <button key={k} type="button" role="tab" aria-selected={scherm === k} className={scherm === k ? 'aan' : ''} title={`${n.slice(2)} (toets ${n[0]})`} onClick={() => setScherm(k)}>{n}{k === 'nakijken' && meldingen.length > 0 && <i className="fm-badge">{meldingen.length}</i>}</button>)}
        </div>
        <span style={{ flex: 1 }} />
        {scherm === 'bouwen' && <div className="fm-segment">{[['3d', '3D'], ['boven', 'Boven'], ['vloer', 'Grondplan']].map(([k, n]) => <button key={k} type="button" className={zicht === k ? 'aan' : ''} title={k === 'vloer' ? 'Terras, podium of rijplaten met losse elementen leggen: slepen en plaatsen' : k === 'boven' ? 'Bovenaanzicht: wanden kiezen of er iets op slepen, intergevels plaatsen en verslepen' : undefined} onClick={() => setZicht(k)}>{n}</button>)}</div>}
        {schrijven && <button className="fm-knop klein" disabled={!terugL.current.length} title="Ongedaan (Ctrl + Z)" aria-label="Ongedaan" onClick={terug}><Icoon naam="ongedaan" maat={14} /></button>}
        {schrijven && <button className="fm-knop klein" disabled={!vooruitL.current.length} title="Opnieuw (Ctrl + Shift + Z)" aria-label="Opnieuw" onClick={opnieuw}><Icoon naam="opnieuw" maat={14} /></button>}
        <Documenten documenten={[{ naam: 'Plannen', sub: '3D, grondplan en de vier aanzichten met maten', bezig: pdfBezig, onKlik: maakPdf }, { naam: 'Doeken voor de drukker', sub: 'Zijwanden, geveldoeken en signing frames, maten in mm', bezig: doekPdfBezig, uit: !doekZijden.length && !doekGevels.length && !Object.keys(t.frames || {}).length, onKlik: maakDoekPdf }]} />
        <Meer toetsen={[['1 · 2 · 3', 'Bouwen · Branding · Nakijken'], ['V', 'Kiezen'], ['Ctrl + C / V', 'Opmaak van wand of paneel overnemen'], ['Delete', 'Wand of dakvlak terug naar standaard'], ['Ctrl + Z', 'Ongedaan maken'], ['Ctrl + Shift + Z', 'Opnieuw'], ['Esc', 'Selectie opheffen of sluiten']]}><EenheidKeuze /></Meer>
      </div>
      <div className="fm-ws-lijf">
        <aside className="fm-ws-doeken fm-sb-palet">
          {scherm === 'bouwen' && zicht === 'vloer' && <>
            {onActie && <TentDraai key={`d${Number(it.parameters?.rot) || 0}`} rot={Number(it.parameters?.rot) || 0} schrijven={schrijven} onDraai={(graden) => onActie('tent-draai', { graden })} />}
            <div className="fm-kop">Vloerelementen</div>
            <VloerPalet elementen={elementen} schrijven={schrijven} kies={kiesStuk} setKies={setKiesStuk} hNieuw={hNieuw} setHNieuw={setHNieuw} metTenten={!!onActie} tentKies={tentKies} setTentKies={setTentKies} tentLengte={tentLengte} setTentLengte={setTentLengte} dwars={dwars} setDwars={setDwars} />
            {!onActie && <div className="fm-sub">De stukken staan enkel in de tentbouwer (niet op het plan).</div>}
            {(t.stukken || []).length > 0 && schrijven && <button type="button" className="fm-knop klein" onClick={() => { if (window.confirm('Alle vloerstukken van deze tent weghalen?')) zet({ ...t, stukken: undefined }); }}>Alle stukken weg</button>}
          </>}
          {scherm === 'bouwen' && zicht !== 'vloer' && <>
          {onActie && <TentKeuze el={el} m={m} elementen={elementen} schrijven={schrijven} onWissel={(el2, L2, B2) => { const n = { ...t }; delete n.type; terugL.current.push(t); setT(n); onActie('tent-maat', { x0: 0, y0: 0, L: L2, B: B2, el: el2.id, tent: n }); }}
            onErnaast={(zijde, elId) => onActie('tent-ernaast', { zijde, el: elId })} />}
          {onActie && <TentDraai key={`d${Number(it.parameters?.rot) || 0}`} rot={Number(it.parameters?.rot) || 0} schrijven={schrijven} onDraai={(graden) => onActie('tent-draai', { graden })} />}
          <div className="fm-kop">Wanden</div>
          {!vrij && <div className="fm-segment fm-tb-bereik">{[['paneel', 'Per paneel (1 m)'], ['wand', 'Hele wand'], ['zijde', 'Hele zijde']].map(([k, n]) => <button key={k} type="button" className={bereik === k ? 'aan' : ''} onClick={() => setBereik(k)}>{n}</button>)}</div>}
          {vrij && <label className="fm-vink"><input type="checkbox" checked={heleZijde} onChange={(e) => setBereik(e.target.checked ? 'zijde' : 'wand')} />Over de hele zijde</label>}
          <div className="fm-tb-wanden">
            <button type="button" className={!wand ? 'aan' : ''} title="Klik op een zijde om ze te kiezen" onClick={() => setWand(null)}><span className="fm-tb-staal kies"><Icoon naam="richt" maat={14} /></span><span>Kiezen</span></button>
            {WANDEN.filter((w) => w.k !== 'doek').map((w) => (
              <button key={w.k} type="button" draggable={schrijven} disabled={!schrijven} className={wand === w.k ? 'aan' : ''} title={w.naam} onDragStart={(e) => { e.dataTransfer.setData('text/fm-tent', `wand:${w.k}`); e.dataTransfer.effectAllowed = 'copy'; }} onClick={() => setWand(w.k)}>
                <WandStaal w={w} /><span>{w.naam}</span>
              </button>
            ))}
          </div>
          <div className="fm-kop" style={{ marginTop: 6 }}>Dak</div>
          <div className="fm-tb-daken">
            {DAKEN.filter((d) => !vrij || ['wit', 'zand', 'mokka', 'zwart', 'zeildoek', 'translucent'].includes(d.k)).map((d) => (
              <button key={d.k} type="button" draggable={schrijven} disabled={!schrijven} className={(t.dak || (m.type === 'sail' ? 'zeildoek' : 'wit')) === d.k && !Object.keys(t.dakPer || {}).length ? 'aan' : ''} title={d.naam} onDragStart={(e) => { e.dataTransfer.setData('text/fm-tent', `dak:${d.k}`); e.dataTransfer.effectAllowed = 'copy'; }} onClick={() => zet({ ...t, dak: d.k, dakPer: {} })}>
                <span className="fm-tb-staal" style={{ background: d.streep ? `repeating-linear-gradient(90deg, ${d.kleur} 0 6px, ${d.streep} 6px 12px)` : d.kleur, opacity: Math.max(0.5, d.dekking) }} /><span>{d.naam}</span>
              </button>
            ))}
          </div>
          <div className="fm-kop" style={{ marginTop: 6 }}>Vorm</div>
          {modulair && <div className="fm-segment">{TENTTYPES.filter((x) => x.k === 'kader' || x.k === 'boog').map((x) => <button key={x.k} disabled={!schrijven} title={x.uitleg} className={m.type === x.k ? 'aan' : ''} onClick={() => zet({ ...t, type: x.k })}>{x.naam}</button>)}</div>}
          {!modulair && <div className="fm-sub">{TENTTYPES.find((x) => x.k === m.type)?.naam}: {TENTTYPES.find((x) => x.k === m.type)?.uitleg.toLowerCase()}{m.type === 'pagode' && m.n > 1 ? ` · ${m.n} gekoppeld` : ''}.</div>}
          {m.type === 'stretch' && <div className="fm-sb-inst">
            <div className="fm-sb-rij">Masten <div className="fm-segment">{[1, 2, 3, 4, 5, 6].map((n) => <button key={n} disabled={!schrijven} className={stretchMasten(m, t).length === n ? 'aan' : ''} onClick={() => zet({ ...t, mastN: n, mastHs: [] })}>{n}</button>)}</div></div>
            <label className="fm-veld">Masthoogte (<Eenheid />)<Maatveld step="0.1" min="2.5" max="10" disabled={!schrijven} value={t.mastH ?? m.nok} onChange={(e) => zet({ ...t, mastH: Number(e.target.value) > 0 ? Number(e.target.value) : undefined, mastHs: [] })} /></label>
            {stretchMasten(<Eenheid />, t).length > 1 && <div className="fm-tb-terras">{stretchMasten(<Eenheid />, t).map((ms, k) => <label key={k}>Mast {k + 1}<Maatveld step="0.1" min="2.5" max="10" disabled={!schrijven} value={t.mastHs?.[k] ?? ms.h} onChange={(e) => zetMastH(k, e.target.value)} /></label>)}</div>}
            <div className="fm-sub">Rand per zijde<Info>Rand per zijde: hoogte van de randpalen (<Eenheid />), of het doek tot op de grond.</Info></div>
            <div className="fm-tb-terras">{[['L', 'Links'], ['R', 'Rechts'], ['V', 'Voor'], ['A', 'Achter']].map(([z, n]) => (
              <label key={z}>{n}<Maatveld step="0.1" min="1" max="5" disabled={!schrijven || !!t.grond?.[z]} value={t.rand?.[z] ?? RAND_H} onChange={(e) => zet({ ...t, rand: { ...(t.rand || {}), [z]: Number(e.target.value) > 0 ? Number(e.target.value) : undefined } })} />
                <span className="fm-tb-grond"><input type="checkbox" disabled={!schrijven} checked={!!t.grond?.[z]} onChange={(e) => zet({ ...t, grond: { ...(t.grond || {}), [z]: e.target.checked || undefined } })} />grond</span></label>
            ))}</div>
            <div className="fm-sb-rij">Wandelement <div className="fm-segment">{[2, 3].map((w) => <button key={w} disabled={!schrijven} className={(Number(t.wandMaat) === 2 ? 2 : 3) === w ? 'aan' : ''} onClick={() => zet({ ...t, wandMaat: w })}>{w} m</button>)}</div></div>
            <label className="fm-veld">Wanden vanaf de rand (<Eenheid />, 0 = aan de rand)<Maatveld step="0.25" min="0" max="3" disabled={!schrijven} value={t.wandAfstand ?? 1} onChange={(e) => zet({ ...t, wandAfstand: Math.max(0, Number(e.target.value) || 0) })} /></label>
          </div>}
          {m.type === 'sail' && <div className="fm-sb-inst">
            <div className="fm-sb-rij">Pieken <div className="fm-segment">{[1, 2, 3, 4].map((n) => <button key={n} disabled={!schrijven} className={sailPieken(m, t).length === n ? 'aan' : ''} onClick={() => zet({ ...t, pieken: n })}>{n}</button>)}</div></div>
            <label className="fm-veld">Nokhoogte (<Eenheid />)<Maatveld step="0.1" min="3" max="12" disabled={!schrijven} value={t.nokH ?? m.nok} onChange={(e) => zet({ ...t, nokH: Number(e.target.value) > 0 ? Number(e.target.value) : undefined })} /></label>
          </div>}
          {m.type !== 'stretch' && <label className="fm-veld">Zijwandhoogte (<Eenheid />)<Maatveld step="0.1" min="2" max="8" disabled={!schrijven} value={t.zijH ?? m.zijH} onChange={(e) => zet({ ...t, zijH: Number(e.target.value) > 0 ? Number(e.target.value) : undefined })} /></label>}
          {modulair && <div className="fm-veld">Spitszeil boven de zijwand
            {[['V', 'Voor'], ['A', 'Achter']].map(([z, zn]) => (
              <div key={z} className="fm-sb-rij" style={{ flexWrap: 'wrap' }}><span style={{ width: 46 }}>{zn}</span><div className="fm-segment">{[['dicht', 'Dicht'], ['transparant', 'Transparant'], ['open', 'Open']].map(([k, n]) => <button key={k} disabled={!schrijven} title={k === 'open' ? 'Spitszeil eruit: open tussen zijwand en dak' : undefined} className={(t.gevelZ?.[z] || t.gevel || 'dicht') === k ? 'aan' : ''} onClick={() => { const gz = { V: t.gevelZ?.V || t.gevel || 'dicht', A: t.gevelZ?.A || t.gevel || 'dicht', [z]: k }; zet({ ...t, gevel: undefined, gevelZ: gz }); }}>{n}</button>)}</div>
                <label className="fm-vink" title="Overspanning zonder tussenpalen in de gevel: enkel de hoekstaanders (versterkt gevelspant)"><input type="checkbox" disabled={!schrijven} checked={!!t.gevelVrij?.[z]} onChange={(e) => zet({ ...t, gevelVrij: { ...(t.gevelVrij || {}), [z]: e.target.checked || undefined } })} />Zonder tussenpalen</label>
                <DoekKnop doeken={ontwerpen} waarde={t.gevelDoek?.[z] || null} planId={it.plan_id} schrijven={schrijven} titel={`Doek over de hele ${zn.toLowerCase()}gevel`} geenLabel="Geen doek over de hele gevel" onKies={(id) => zet({ ...t, gevelDoek: { ...(t.gevelDoek || {}), [z]: id || undefined } })} /></div>
            ))}
          </div>}
          {!vrij && <label className="fm-veld">Kleur aluminium<select disabled={!schrijven} value={t.kleur || 'naturel'} onChange={(e) => zet({ ...t, kleur: e.target.value === 'naturel' ? undefined : e.target.value })}><option value="naturel">Naturel</option><option value="wit">Wit</option><option value="zwart">Zwart</option></select></label>}
          <div className="fm-kop" style={{ marginTop: 6 }}>Vloer en terras</div>
          {(() => {
            const vloeren = elementen.filter((e) => e.eigenschappen?.vloer && ['vlonder', 'cassette', 'zwaarlastvloer'].includes(e.eigenschappen?.materiaal));
            const vId = typeof vloer === 'object' ? vloer?.id : null;
            return <>
              {onVloer && <label className="fm-veld">Vloer in de tent<select disabled={!schrijven} value={vId || ''} onChange={(e) => onVloer(e.target.value || null)}><option value="">Geen vloer</option>{vloeren.map((e) => <option key={e.id} value={e.id}>{e.naam}</option>)}</select></label>}
              {onVloer && onActie && schrijven && leden.length > 1 && <button type="button" className="fm-knop klein" title="Dezelfde vloer (of geen) in alle tenten die aan deze tent gekoppeld zijn" onClick={() => { for (const l of leden) if (l.id !== it.id) onActie('tent-vloer', { _it: l.id, vloer: vId }); }}>{vId ? 'Zelfde vloer in de gekoppelde tenten' : 'Ook geen vloer in de gekoppelde tenten'}</button>}
              {onActie && <label className="fm-veld">Vloer van het terras<select disabled={!schrijven} value={t.terrasVloer || ''} onChange={(e) => zet({ ...t, terrasVloer: e.target.value || undefined })}><option value="">Enkel in 3D</option>{vloeren.map((e) => <option key={e.id} value={e.id}>{e.naam}</option>)}</select></label>}
            </>;
          })()}
          <label className="fm-veld">Kleur vloer<select disabled={!schrijven} value={t.vloerKleur || ''} onChange={(e) => zet({ ...t, vloerKleur: e.target.value || undefined })}><option value="">Zoals de vloer zelf</option><option value="donker">Donker (antraciet)</option><option value="grijs">Grijs</option><option value="hout">Licht hout</option></select></label>
          <label className="fm-veld">Verhoogde vloer (<Eenheid />, 0 = op de grond)<Maatveld step="0.05" min="0" max="2" disabled={!schrijven} value={t.vloerH ?? 0} onChange={(e) => zet({ ...t, vloerH: Number(e.target.value) > 0 ? Number(e.target.value) : undefined })} /></label>
          <div className="fm-sub">Terras: diepte per zijde (<Eenheid />). Leuning en trap komen er vanzelf bij.</div>
          <div className="fm-tb-terras">{[['V', 'Voor'], ['A', 'Achter'], ['L', 'Links'], ['R', 'Rechts']].map(([z, n]) => <label key={z}>{n}<Maatveld step="0.5" min="0" max="10" disabled={!schrijven} value={t.terras?.[z] ?? 0} onChange={(e) => zetTerras(z, e.target.value)} /></label>)}</div>
          <label className="fm-veld">Hoogte terras (<Eenheid />)<Maatveld step="0.05" min="0" max="2" disabled={!schrijven} value={t.terrasH ?? (Number(t.vloerH) > 0 ? t.vloerH : TERRAS_H)} onChange={(e) => zet({ ...t, terrasH: Number(e.target.value) >= 0 ? Number(e.target.value) : undefined })} /></label>
          {onActie && schrijven && <button type="button" className="fm-knop klein" disabled={!t.terrasVloer || !Object.values(t.terras || {}).some((d) => Number(d) > 0)} title={t.terrasVloer ? 'Het terras als echte vloer (vlonders …) op het plan: telt mee in de stuklijst' : 'Kies eerst de vloer van het terras'} onClick={() => { for (const [z, d] of Object.entries(t.terras || {})) if (Number(d) > 0) onActie('tent-terras', { zijde: z, diepte: Number(d), el: t.terrasVloer }); }}>Terras op het plan zetten</button>}
          {modulair && <div className="fm-sb-rij">Luifel voor <Maatveld step="0.5" min="0" max="5" disabled={!schrijven} value={t.luifel?.V ?? 0} onChange={(e) => zet({ ...t, luifel: { ...(t.luifel || {}), V: Math.max(0, Number(e.target.value) || 0) } })} style={{ width: 52 }} /> achter <Maatveld step="0.5" min="0" max="5" disabled={!schrijven} value={t.luifel?.A ?? 0} onChange={(e) => zet({ ...t, luifel: { ...(t.luifel || {}), A: Math.max(0, Number(e.target.value) || 0) } })} style={{ width: 52 }} /> <Eenheid /></div>}
          </>}
          {scherm === 'branding' && <>
            <div className="fm-kop">Branding</div>
            <div className="fm-tb-wanden">
              <button type="button" className={wand === 'doek' ? 'aan' : ''} disabled={!schrijven} draggable={schrijven} onDragStart={(e) => { e.dataTransfer.setData('text/fm-tent', 'wand:doek'); e.dataTransfer.effectAllowed = 'copy'; }} onClick={() => setWand('doek')}><WandStaal w={wandSoort('doek')} /><span>Bedrukt doek</span></button>
              <button type="button" className={!wand ? 'aan' : ''} onClick={() => setWand(null)}><span className="fm-tb-staal kies"><Icoon naam="richt" maat={14} /></span><span>Kiezen</span></button>
            </div>
          {!vrij && <button type="button" className={`fm-tb-frame${wand === 'frame' ? ' aan' : ''}`} draggable={schrijven} disabled={!schrijven} title="Buizenkader met banner boven de dakrand (signing frame)" onDragStart={(e) => { e.dataTransfer.setData('text/fm-tent', 'frame'); e.dataTransfer.effectAllowed = 'copy'; }} onClick={() => setWand('frame')}><span className="fm-tb-staal" style={{ background: '#3730A3' }} /><span>Signing frame</span></button>}
          {(wand === 'doek' || wand === 'frame') && (
            <div className="fm-sb-inst">
              <div className="fm-sub">{wand === 'frame' ? 'Klik een zijde voor een frame' : 'Kies een ontwerp, klik een zijde'}<Info>{wand === 'frame' ? 'Klik een zijde = frame plaatsen of weghalen. Sleep een ontwerp op een frame voor de banner. Kies een frame (Kiezen) om het met zijn buur te koppelen: één lange banner.' : 'Kies hieronder een ontwerp en klik in beeld op een zijde: het doek vult de zijwand van dat segment. Slepen op een zijde kan ook.'}</Info></div>
              {ontwerpen.length > 0 && <div className="fm-sb-ontwerpen">{ontwerpen.map((o) => <button key={o.id} type="button" draggable title={`${o.naam}: sleep op een zijde`} className={ontwerp === o.id ? 'aan' : ''} onDragStart={(e) => { e.dataTransfer.setData('text/fm-tent', `doek:${o.id}`); e.dataTransfer.effectAllowed = 'copy'; }} onClick={() => setOntwerp(o.id)}>{o.eigenschappen?.beeld ? <img src={publiekeUrl(o.eigenschappen.beeld)} alt="" /> : <span style={{ background: o.eigenschappen?.kleur || '#0F766E' }} />}<em>{o.naam}</em></button>)}</div>}
              {schrijven && <DoekUpload planId={it.plan_id} drager="hek" klein onNieuw={(d) => setOntwerp(d.id)} />}
            </div>
          )}
            {modulair && <label className="fm-veld" style={{ marginTop: 8 }}>Doek over de hele gevel
              {[['V', 'Voorgevel'], ['A', 'Achtergevel']].map(([z, zn]) => <div key={z} className="fm-veld">{zn}<DoekKnop doeken={ontwerpen} waarde={t.gevelDoek?.[z] || null} planId={it.plan_id} schrijven={schrijven} titel={`Doek over de ${zn.toLowerCase()}`} geenLabel="Geen doek" onKies={(id) => zet({ ...t, gevelDoek: { ...(t.gevelDoek || {}), [z]: id || undefined } })} /></div>)}
            </label>}
          </>}
          {scherm === 'nakijken' && <>
            <div className="fm-kop">Nakijken</div>
            {meldingen.length ? meldingen.map((x, k) => <div key={k} className={`fm-melding ${x.soort === 'fout' ? 'fout' : 'let-op'}`} style={{ marginBottom: 6 }}>{x.tekst}</div>) : <div className="fm-melding ok">Niets op te merken.</div>}
            <div style={{ height: 12 }} />
            <StellingPlannen planId={it.plan_id} itemId={it.id} schrijven={schrijven} soort="tentplan" wie="tentbouwer" compact />
          </>}
        </aside>
        <div className="fm-sb-midden">
            {scherm === 'bouwen' && schrijven && !startWeg && (
              <div className="fm-sb-startscherm">
                <h2>Waar begin je mee?</h2>
                
                <div className="fm-sb-startraster">
                  {START_TENT.map((pr) => <button key={pr.k} type="button" onClick={() => startMet(pr)}><b>{pr.naam}</b><span className="fm-sub">{pr.uitleg}</span></button>)}
                  <button type="button" onClick={() => setStartWeg(true)}><b>Zelf kiezen</b><span className="fm-sub">Standaardwanden van dit type</span></button>
                </div>
              </div>
            )}
          {zicht === 'vloer' && <TentVloerPlan m={m} stukken={t.stukken || []} elementen={elementen} schrijven={schrijven} kiesEl={kiesStuk} hNieuw={hNieuw} buren={(groep || []).slice(1).map((g) => [[0, 0], [g.m.L, 0], [g.m.L, g.m.B], [0, g.m.B]].map(g.T))} tentEl={tentKies} tentLengte={tentLengte} dwars={dwars} onTent={onActie ? (b) => onActie('tent-plaats', b) : null} onBuur={kiesLid ? (k) => kiesLid(groep?.[k + 1]?.it?.id) : null}
            maat={onActie && !vrij ? { travee: modulair ? m.travee : m.L, vastL: !modulair, breedtes: modulair ? [...new Map(elementen.filter((e) => isTentBouw(e) && tentTypeVan(e) === tentTypeVan(el) && (Number(e.breedte_m) || 0) === (Number(el?.breedte_m) || 0)).map((e) => [Number(e.diepte_m), { B: Number(e.diepte_m), el: e.id }])).values()] : [] } : null}
            onMaat={(g) => { const n = { ...t, stukken: (t.stukken || []).map((q) => ({ ...q, x: r3(q.x - g.x0), y: r3(q.y - g.y0) })) }; if (!n.stukken.length) delete n.stukken; terugL.current.push(t); setT(n); onActie('tent-maat', { ...g, tent: n }); }}
            onZet={(l) => zet({ ...t, stukken: l.length ? l : undefined })} />}
          {zicht === 'boven' && <BovenVak>{(maat) => <TentSchema groot={maat} m={m} t={t} gekozen={gekozen} onKies={klik} onDrop={drop} open={open} onInter={schrijven && m.n > 1 && m.type !== 'vouw' ? zetInter : null}
            onSleepInter={schrijven && m.n > 1 && modulair ? verplaatsInter : null} buren={(groep || []).slice(1).map((g) => [[0, 0], [g.m.L, 0], [g.m.L, g.m.B], [0, g.m.B]].map(g.T))} onBuur={kiesLid ? (k) => kiesLid(groep?.[k + 1]?.it?.id, { scherm, wand, bereik, ontwerp, klik: null }) : null} />}</BovenVak>}
          {(zicht === 'vloer' || zicht === 'boven') && <button type="button" className="fm-knop klein fm-tb-drieknop" aria-pressed={!drieWeg} onClick={() => setDrieWeg((x) => !x)}>{drieWeg ? '3D tonen' : '3D verbergen'}</button>}
          <div className={`fm-sb-drie fm-tb-drie${zicht === 'vloer' || zicht === 'boven' ? ' klein' : ''}`} style={(zicht === 'vloer' || zicht === 'boven') && drieWeg ? { display: 'none' } : undefined}>
            <span className="fm-sb-drie-melding">{MELDING_TENT}</span>
            <TentDrie it={it} el={el} tent={t} groep={groep} items={items} doekMap={doekMap} vloer={vloer} gekozen={gekozen} gekozenPan={gekozenPan} kies={klik} dakKies={scherm === 'bouwen' ? (i) => { setGekozen(null); setGekozenPan(null); setGekozenDak(i); } : () => setGekozen(null)} zicht={KIJK_T[kijk]} gekozenDak={gekozenDak} sleepInter={schrijven && m.n > 1 && modulair ? verplaatsInter : null} drop={schrijven ? drop : undefined} kiesLid={kiesLid ? (k, d) => kiesLid(groep?.[k]?.it?.id, { scherm, wand, bereik, ontwerp, klik: d || null }) : null} />
            {melding && <div className="fm-bw-melding" role="status">{melding}</div>}
            {zicht === '3d' && <div className="fm-ws-hoeken" role="group" aria-label="Aanzicht">{[['vrij', '3D'], ['boven', 'Boven'], ['V', 'Voor'], ['A', 'Achter'], ['L', 'Links'], ['R', 'Rechts']].map(([k, n]) => <button key={k} type="button" className={kijk === k ? 'aan' : ''} onClick={() => (k === 'boven' && scherm === 'bouwen' ? setZicht('boven') : setKijk(k))}>{n}</button>)}</div>}
          </div>
        </div>
        <aside className="fm-ws-rechts">
          {leden.length > 1 && <Blok titel="Dit geheel" vast teller={leden.length} info="Gekoppelde tenten zijn één geheel: klik in beeld op een wand of dak van eender welke tent, of kies de tent hier.">
            {leden.map((l) => <KiesRij key={l.id} label={l.naam} aan={actiefLid === l.id} onWissel={() => kiesLid?.(l.id, { scherm, wand, bereik, ontwerp, klik: null })} />)}
          </Blok>}
          {scherm !== 'bouwen' && (() => {
            // Zelfde lijst als in de stellingbouwer: elk ontwerp met zijn zijden; een klik kiest de eerste zijde in beeld.
            const per = new Map();
            for (const [k, id] of Object.entries(t.doeken || {})) if (id && t.wanden?.[k] === 'doek') { if (!per.has(id)) per.set(id, []); per.get(id).push(k); }
            const gevels = Object.entries(t.gevelDoek || {}).filter(([, id]) => id);
            const n = per.size + gevels.length;
            return (
              <Blok titel="Doeken" vast teller={n} info="Elk doek op deze tent. Klik er een aan om de zijde in beeld te kiezen.">
                {n === 0 && <div className="fm-sub">Nog geen doeken</div>}
                {[...per.entries()].map(([id, ks]) => <KiesRij key={id} label={doekMap.get(id)?.naam || 'Doek'} aantal={ks.length} aan={!!gekozen && ks.includes(gekozen)} onWissel={() => { setWand(null); setGekozenPan(null); setGekozen(gekozen && ks.includes(gekozen) ? ks[(ks.indexOf(gekozen) + 1) % ks.length] : ks[0]); }} />)}
                {gevels.map(([z, id]) => <Rij key={`g${z}`} label={doekMap.get(id)?.naam || 'Doek'} waarde={z === 'V' ? 'Voorgevel' : z === 'A' ? 'Achtergevel' : 'Tussengevel'} />)}
              </Blok>
            );
          })()}
          {scherm !== 'nakijken' && zicht !== 'boven' && <Blok titel="Bovenaanzicht" vast info={buren.length > 0 ? `Gekoppeld op het plan aan ${buren.map((b) => b.it.naam || b.el?.naam).join(', ')}.${vrij ? ' De doeken sluiten op elkaar aan en worden samen getoond.' : ' De gedeelde zijden zijn open met een regengoot; zet er een wand op voor een tussenwand.'}` : null}>
          <TentSchema m={m} t={t} gekozen={gekozen} onKies={klik} onDrop={drop} open={open} onInter={m.n > 1 && m.type !== 'vouw' ? zetInter : null} />
          {buren.length > 0 && <span className="fm-sub">Gekoppeld aan {buren.map((b) => b.it.naam || b.el?.naam).join(', ')}</span>}
          </Blok>}
          {scherm === 'bouwen' && m.n > 1 && m.type !== 'vouw' && !vrij && <Blok titel="Intergevels" vast teller={Object.values(t.inter || {}).filter(Boolean).length || null}>
            <Chips label="Intergevels" uit={!schrijven} opties={Array.from({ length: m.n - 1 }, (_, k) => ({ k: k + 1, naam: `Na ${m.type === 'pagode' ? 'pagode' : 'travee'} ${k + 1}`, aan: !!t.inter?.[k + 1] }))} onWissel={(k) => zetInter(k)} />
            {(m.type === 'kader' || m.type === 'boog') && Object.keys(t.inter || {}).filter((sp) => t.inter[sp]).map((sp) => (
              <label key={sp} className="fm-veld">Doek over intergevel na travee {sp} (ook de spits)
                <DoekKnop doeken={ontwerpen} waarde={t.gevelDoek?.[`I-${sp}`] || null} planId={it.plan_id} schrijven={schrijven} titel="Doek over de tussengevel" geenLabel="Geen doek" onKies={(id) => zet({ ...t, gevelDoek: { ...(t.gevelDoek || {}), [`I-${sp}`]: id || undefined } })} />
              </label>
            ))}
          </Blok>}
          {scherm !== 'nakijken' && gekozen && gw && (
            <div className="fm-sb-inst">
              <strong style={{ textTransform: 'capitalize' }}>{segNaam(gekozen, m)}</strong>
              <label className="fm-veld">Hele wand<select disabled={!schrijven} value={gw.k} onChange={(e) => zetWand(gekozen, e.target.value, e.target.value === 'doek' ? t.doeken?.[gekozen] || ontwerp || null : null, true)}>{WANDEN.map((w) => <option key={w.k} value={w.k}>{w.naam}</option>)}</select></label>
              {!vrij && (() => {
                const sg = segs.find((x) => x.key === gekozen); if (!sg) return null;
                const pl = wandPanelen(m, t, sg, sg.zijde === 'I' ? 'wit' : standaardWand(m, sg)); const pk = pl.find((x) => x.i === gekozenPan || (gekozenPan != null && gekozenPan > x.i && gekozenPan < x.i + x.n));
                return (
                  <div className="fm-veld">Panelen van 1 m (klik een paneel)
                    <div className="fm-tb-panelen">{pl.map((p) => <button key={p.i} type="button" style={{ flex: p.n }} className={pk?.i === p.i ? 'aan' : ''} title={`Paneel ${p.i + 1}${p.n > 1 ? `–${p.i + p.n}` : ''}: ${p.w.naam}`} onClick={() => setGekozenPan(p.i)}><WandStaal w={p.w} /></button>)}</div>
                    {pk && <label className="fm-veld">Paneel {pk.i + 1}{pk.n > 1 ? `–${pk.i + pk.n}` : ''}<select disabled={!schrijven} value={pk.soort} onChange={(e) => zetPaneel(gekozen, pk.i, e.target.value)}>{WANDEN.filter((w) => w.k !== 'doek').map((w) => <option key={w.k} value={w.k}>{w.naam}{w.deur === 2 ? ' (2 m)' : ''}</option>)}</select></label>}
                  </div>
                );
              })()}
              {!gekozen.startsWith('I-') && !vrij && <Schakelaar label="Signing frame boven de dakrand" uit={!schrijven} aan={!!t.frames && gekozen in t.frames} onWissel={() => zetFrame(gekozen, null)} />}
              {t.frames && gekozen in t.frames && (() => {
                const r = runVan(runs, gekozen); if (!r) return null; const { links, rechts } = runBuren(runs, r); const bm = bannerMaat(r.len); const nt = new Set(r.delen.map((d) => d.k)).size;
                return <>
                  <div className="fm-veld">Banner<DoekKnop doeken={ontwerpen} waarde={r.doek || null} planId={it.plan_id} schrijven={schrijven} titel="Banner op het frame" geenLabel="Nog geen ontwerp" onKies={(id) => zetBanner(gekozen, id || '')} /></div>
                  <div className="fm-sub">Banner {getal(bm.l)} × {getal(bm.h)} m{r.delen.length > 1 ? ` · één doek over ${r.delen.length} frames${nt > 1 ? ` in ${nt} tenten` : ''}` : ''}.</div>
                  {schrijven && (links || rechts) && <div className="fm-sb-rij fm-tb-koppelrij">Eén banner met <div className="fm-segment">
                    {links && <button type="button" title="Koppel met het frame links ervan (gezien van buiten): één lang kader met één banner" onClick={() => koppelRuns(links, r)}>← Links</button>}
                    {rechts && <button type="button" title="Koppel met het frame rechts ervan (gezien van buiten): één lang kader met één banner" onClick={() => koppelRuns(r, rechts)}>Rechts <Icoon naam="pijlrechts" maat={14} /></button>}
                  </div></div>}
                  {schrijven && r.delen.length > 1 && <button type="button" className="fm-knop klein" title="Weer aparte frames, elk met zijn eigen banner" onClick={() => ontkoppelRun(r)}>Ontkoppelen</button>}
                </>;
              })()}
              {gw.doek && <div className="fm-veld">Ontwerp<DoekKnop doeken={ontwerpen} waarde={t.doeken?.[gekozen] || null} planId={it.plan_id} schrijven={schrijven} titel="Ontwerp op deze zijde" geenLabel="Nog geen ontwerp" onKies={(id) => zet({ ...t, doeken: { ...(t.doeken || {}), [gekozen]: id || undefined } })} /></div>}
            </div>
          )}
          {scherm === 'bouwen' && gekozenDak != null && (
            <div className="fm-sectie fm-tb-dakkaart">
              <div className="fm-kop">Dak{modulair && m.n > 1 ? ` · travee ${gekozenDak + 1}` : ''}<button type="button" className="fm-x" aria-label="Dak loslaten" onClick={() => setGekozenDak(null)}><Icoon naam="sluit" maat={14} /></button></div>
              <div className="fm-tb-daken">
                {DAKEN.map((d) => { const nu = (modulair && m.n > 1 ? t.dakPer?.[gekozenDak] : null) || t.dak || (m.type === 'sail' ? 'zeildoek' : 'wit'); return (
                  <button key={d.k} type="button" disabled={!schrijven} className={nu === d.k ? 'aan' : ''} onClick={() => (modulair && m.n > 1 ? zetDak(gekozenDak, d.k) : zet({ ...t, dak: d.k, dakPer: {} }))}>
                    <span className="fm-tb-staal" style={{ background: d.kleur, opacity: Math.max(0.35, d.dekking ?? 1) }} />{d.naam}
                  </button>); })}
              </div>
              {modulair && m.n > 1 && schrijven && <button type="button" className="fm-knop klein" onClick={() => zet({ ...t, dak: t.dakPer?.[gekozenDak] || t.dak, dakPer: {} })}>Dit dak voor alle traveeën</button>}
            </div>
          )}
          {scherm === 'bouwen' && modulair && m.n > 1 && <Blok titel="Dak per travee" open={false} teller={m.n}>
            {Array.from({ length: m.n }, (_, i) => (
              <div key={i} className="fm-sb-rij fm-tb-travee"><span>Travee {i + 1}</span><select disabled={!schrijven} value={t.dakPer?.[i] || t.dak || 'wit'} onChange={(e) => zetDak(i, e.target.value)}>{DAKEN.map((d) => <option key={d.k} value={d.k}>{d.naam}</option>)}</select></div>
            ))}
          </Blok>}
          {scherm === 'nakijken' && <Blok titel="Materiaalstaat" vast info="Een schatting om mee te plannen. De tentbouwer bepaalt de constructie, de verankering en de ballast.">
          {leden.length > 1 && <div className="fm-segment" role="group" aria-label="Materiaalstaat van">{[[true, 'Het geheel'], [false, 'Deze tent']].map(([k, n]) => <button key={n} type="button" className={staatGeheel === k ? 'aan' : ''} onClick={() => setStaatGeheel(k)}>{n}</button>)}</div>}
          <>{[...(leden.length > 1 && staatGeheel ? tellingGeheel : telling), ...Object.values((t.stukken || []).reduce((acc, x) => { const e = elementen.find((q) => q.id === x.el); const n = e?.naam || 'Vloerstuk'; acc[n] = { naam: n, aantal: (acc[n]?.aantal || 0) + 1 }; return acc; }, {}))].map((x) => <Rij key={x.naam} label={x.naam} waarde={x.aantal} />)}</>
          </Blok>}
        </aside>
      </div>
    </div>,
    document.body,
  );
}

function WandStaal({ w }) {
  if (w.k === 'open') return <span className="fm-tb-staal open" />;
  return (
    <span className="fm-tb-staal" style={{ background: w.kleur, opacity: Math.max(0.45, w.dekking) }}>
      {w.strook && <i className="strook" />}{w.glas && <i className="glas" />}{w.deur && <i className={`deur d${w.deur}${w.hout ? ' hout' : ''}`} />}{w.rits && <i className="rits" />}{w.nood && <i className="nood" />}{w.paneel && <i className="paneel" />}{w.raster && <i className="raster" />}{w.vakken && <i className="vakken" />}
    </span>
  );
}

// Een tweede tent tegen een zijde: kies de zijde en de tent; op het plan koppelen ze vanzelf (en dus ook hier in 3D).
// Gekoppelde tenten: wat je best nakijkt aan de gedeelde zijde (zijhoogte, dakvorm).
function groepMeldingen(m, groep) {
  const uit = [];
  for (const g of (groep || []).slice(1)) {
    const n = g.it?.naam || g.el?.naam || 'de gekoppelde tent'; const m2 = g.m || tentMaten(g.it, g.el);
    if (!m2) continue;
    if (Math.abs((m2.zijH || 0) - m.zijH) > 0.05) uit.push({ soort: 'let-op', tekst: `Zijhoogte ${String(m.zijH).replace('.', ',')} m tegen ${String(m2.zijH).replace('.', ',')} m bij ${n}: de goot sluit niet recht aan. Vraag de leverancier naar een overgangsstuk.` });
    if (m2.type !== m.type && ['boog', 'kader', 'pagode'].includes(m2.type) && ['boog', 'kader', 'pagode'].includes(m.type)) uit.push({ soort: 'let-op', tekst: `${TENTTYPES.find((x) => x.k === m.type)?.naam} tegen ${TENTTYPES.find((x) => x.k === m2.type)?.naam.toLowerCase()} (${n}): andere dakvorm. Koppelen met een goot kan, maar vraag de leverancier hoe het aansluit.` });
  }
  return uit;
}

// Soort, breedte en lengte van de tent, en een tent ertegen: allemaal in de bouwer.
// Dakprofiel van rand (0) naar punt (1): pagode hol en steil, vouwtent licht doorhangend, anders recht.
const dakBol = (type, f) => (type === 'pagode' ? f ** 1.7 : type === 'vouw' ? f ** 1.3 : f);
const VOUW_FRAME = '#2B2F36';
const KORT_T = { kader: 'Kader', boog: 'Booghal', pagode: 'Pagode', vouw: 'Vouwtent', stretch: 'Stretch', sail: 'Sailcloth' };
const tentLabel = (e) => { const ty = tentTypeVan(e); const mod = ty === 'kader' || ty === 'boog'; const tr = Number(e.breedte_m); return `${mod ? `${String(Number(e.diepte_m)).replace('.', ',')} m breed · travee ${String(tr).replace('.', ',')} m` : e.naam}${e.leverancier ? ` · ${e.leverancier}` : ''}`; };
function tentLijst(elementen) { return elementen.filter((e) => e.actief !== false && !e.plan_id && isTentBouw(e)).sort((a, b) => (Number(a.diepte_m) || 0) - (Number(b.diepte_m) || 0) || (Number(a.breedte_m) || 0) - (Number(b.breedte_m) || 0) || String(a.leverancier || '').localeCompare(String(b.leverancier || ''), 'nl')); }
// Nieuwe maat bij een andere tent: kader, booghal en een rij pagodes houden ongeveer hun lengte (per travee of module).
export function maatVoorTent(el2, m) {
  const ty = tentTypeVan(el2); const tr = Number(el2.breedte_m) || 5; const B2 = Number(el2.diepte_m) || tr;
  if (ty === 'kader' || ty === 'boog') return [Math.max(1, Math.round(m.L / tr)) * tr, B2];
  if (ty === 'pagode') return [Math.max(1, Math.min(8, Math.round(m.L / tr))) * tr, B2];
  return [tr, B2];
}
// Tent op het plan draaien rond zijn midden: per kwartslag of op een vaste hoek. Vloerstukken draaien mee.
function TentDraai({ rot, schrijven, onDraai }) {
  const [hoek, setHoek] = useState(String(Math.round(rot)));
  const zet = () => { const h = Number(String(hoek).replace(',', '.')); if (Number.isFinite(h) && Math.round(h) !== Math.round(rot)) onDraai(h - rot); };
  return (
    <>
      <div className="fm-kop">Draaien</div>
      <div className="fm-knoprij">
        <button type="button" className="fm-knop" disabled={!schrijven} onClick={() => onDraai(-90)}>90° links</button>
        <button type="button" className="fm-knop" disabled={!schrijven} onClick={() => onDraai(90)}>90° rechts</button>
      </div>
      <label className="fm-veld">Hoek op het plan (°)<input type="number" step="1" disabled={!schrijven} value={hoek} onChange={(e) => setHoek(e.target.value)} onBlur={zet} onKeyDown={(e) => { if (e.key === 'Enter') zet(); }} /></label>
    </>
  );
}

function TentKeuze({ el, m, elementen, schrijven, onWissel, onErnaast }) {
  const lijst = useMemo(() => tentLijst(elementen), [elementen]);
  const types = TENTTYPES.filter((x) => lijst.some((e) => tentTypeVan(e) === x.k));
  const ty = tentTypeVan(el);
  const vanType = (k) => lijst.filter((e) => tentTypeVan(e) === k);
  const kiesType = (k) => {
    if (k === ty) return; const l = vanType(k); if (!l.length) return;
    // Zo dicht mogelijk bij de huidige breedte, liefst van dezelfde leverancier.
    const best = [...l].sort((a, b) => Math.abs((Number(a.diepte_m) || 0) - m.B) - Math.abs((Number(b.diepte_m) || 0) - m.B) || ((a.leverancier || '') === (el.leverancier || '') ? -1 : 1))[0];
    onWissel(best, ...maatVoorTent(best, m));
  };
  const modul = ty === 'kader' || ty === 'boog' || ty === 'pagode';
  const [zijde, setZijde] = useState('R'); const [erTy, setErTy] = useState(ty); const erLijst = vanType(erTy); const [erId, setErId] = useState(el.id);
  const erEl = erLijst.find((e) => e.id === erId) || erLijst.find((e) => Number(e.diepte_m) === m.B) || erLijst[0];
  const getal2 = (v) => String(Math.round(v * 100) / 100).replace('.', ',');
  return (
    <div className="fm-tb-keuze">
      <div className="fm-kop">Tent</div>
      <div className="fm-tb-soorten" role="group" aria-label="Soort tent" style={{ '--n': Math.min(4, types.length) }}>
        {types.map((x) => <button key={x.k} type="button" disabled={!schrijven} className={ty === x.k ? 'aan' : ''} title={x.uitleg} onClick={() => kiesType(x.k)}><Icoon naam={`tent-${x.k}`} maat={22} /><span>{KORT_T[x.k] || x.naam}</span></button>)}
      </div>
      <label className="fm-veld">{modul && ty !== 'pagode' ? 'Breedte' : 'Maat'}
        <select disabled={!schrijven} value={el.id} onChange={(e) => { const e2 = lijst.find((x) => x.id === e.target.value); if (e2) onWissel(e2, ...maatVoorTent(e2, m)); }}>
          {vanType(ty).map((e) => <option key={e.id} value={e.id}>{tentLabel(e)}</option>)}
        </select>
      </label>
      {modul && (
        <div className="fm-tb-lengte">
          <span>{ty === 'pagode' ? 'Aantal' : 'Lengte'}</span>
          <button type="button" className="fm-knop klein" disabled={!schrijven || m.n <= 1} aria-label="Korter" onClick={() => onWissel(el, (m.n - 1) * m.travee, m.B)}><Icoon naam="min" maat={14} /></button>
          <b>{ty === 'pagode' ? `${m.n} × ${getal2(m.travee)} m` : `${m.n} × ${getal2(m.travee)} m = ${getal2(m.L)} m`}</b>
          <button type="button" className="fm-knop klein" disabled={!schrijven || m.n >= 40} aria-label="Langer" onClick={() => onWissel(el, (m.n + 1) * m.travee, m.B)}><Icoon naam="plus" maat={14} /></button>
        </div>
      )}
      {schrijven && (
        <details className="fm-tb-ertegen">
          <summary>Tent ertegen</summary>
          <div className="fm-segment fm-tb-vol">{[['L', 'Links'], ['R', 'Rechts'], ['V', 'Voor'], ['A', 'Achter']].map(([z, n]) => <button key={z} type="button" className={zijde === z ? 'aan' : ''} onClick={() => setZijde(z)}>{n}</button>)}</div>
          <div className="fm-tb-soorten klein" role="group" aria-label="Soort tent ertegen" style={{ '--n': Math.min(4, types.length) }}>
            {types.map((x) => <button key={x.k} type="button" className={erTy === x.k ? 'aan' : ''} title={x.naam} onClick={() => { setErTy(x.k); setErId(''); }}><Icoon naam={`tent-${x.k}`} maat={18} /><span>{KORT_T[x.k] || x.naam}</span></button>)}
          </div>
          <label className="fm-veld"><select value={erEl?.id || ''} onChange={(e) => setErId(e.target.value)} aria-label="Maat van de tent ertegen">{erLijst.map((e) => <option key={e.id} value={e.id}>{tentLabel(e)}</option>)}</select></label>
          <button type="button" className="fm-knop zwart" disabled={!erEl} onClick={() => onErnaast(zijde, erEl.id)}>Tent ertegen zetten</button>
        </details>
      )}
    </div>
  );
}

