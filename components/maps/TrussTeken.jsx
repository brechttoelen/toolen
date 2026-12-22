'use client';

import { Icoon } from './iconen';
// Trussbouwer met lijnen: je tekent enkel de vorm (poten en liggers op een stramien), de stukken, blokken en
// baseplates volgen eruit. Sleep vanaf een poot, ligger of blok in de richting waar je wil bouwen.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import dynamic from 'next/dynamic';
import TerugKnop from './TerugKnop';
import { Documenten, Meer, EenheidKeuze, useEenheid, maat, Maatveld, Eenheid } from './bouwerkop';
import { zetKlembord, klembord } from './klembord';
import { useBouwerSchild, schildProps } from './bouwerschild';
import { DoekKnop, DoekTegels } from './doekkiezer';
import { ConceptBewerkKnop, isConcept } from './conceptvenster';
import { publiekeUrl } from './db';
import Info from './info';
import Blok from './blok';
import { KiesRij, Schakelaar, Chips } from './paneelstijl';
import { PLAATSINGEN, STARTEN } from './doekbeeld';
import { wandPunten } from './WandStudio';
import { webglKan } from './StellingStudio';
import { StellingPlannen } from './stellingplannen';
import { Zicht, zetTrussType, trussPrims, doekVlak, useLuchtfoto, KaartBalk, draaiAnker } from './TrussStudio';
import { anker, naarTrussOpslag, trussTelling, trussAnalyse, trussTypeVoor, trussTypeVan, TRUSS_TYPES, TRUSS_LENGTES, TRUSS_B, maxOverspanning } from './trussbouw';
import { AS, sleutel, uitSleutel, isRaster, leegRaster, rasterMaten, rasterStukken, rasterDoeken, puntVan, asTussen, asBuiten, voegLijn, ruimOp, haalWeg, zetMaat, vormToren, vormLigger, vormPortaal, vormWand, vormKubus, blokStandaard, BLOK_GEWICHTEN } from './trussraster';
const DrieGL = dynamic(() => import('./TentDrieGL'), { ssr: false, loading: () => <div className="fm-wz fm-sub" style={{ display: 'grid', placeItems: 'center' }}>3D laden…</div> });

const getal = (v) => Number(v).toLocaleString('nl-BE', { maximumFractionDigits: 2 });
const r3 = (v) => Math.round(v * 1000) / 1000;
const nieuwId = () => Math.random().toString(36).slice(2, 9);
const eindVan = (s) => (s.op ? [s.a[0], s.a[1], s.a[2] + s.L] : [s.a[0] + Math.cos(s.r) * s.L, s.a[1] + Math.sin(s.r) * s.L, s.a[2]]);
const RICHT = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
const ASNAAM = { x: 'Breedte', y: 'Diepte', z: 'Hoogte' };

export default function TrussTeken({ it, el, schrijven, onZet, onSluit, doeken: ontwerpen = [], start = null }) {
  const t0 = it.velden?.truss || {}; const TY = trussTypeVoor(el, t0); zetTrussType(TY); const B = TY.B;
  const zwart = /zwart/i.test(el?.naam || '');
  const lengtes = el?.eigenschappen?.kabel_lengtes?.length ? el.eigenschappen.kabel_lengtes.map(Number).sort((a, b) => b - a) : TRUSS_LENGTES;
  const opgeslagen = isRaster(t0);
  const R = opgeslagen ? t0.raster : start?.R || leegRaster();
  const doekLijst = opgeslagen ? t0.doeken || [] : start?.doeken || [];
  const pts0 = wandPunten(it); const pts = pts0.length >= 2 ? pts0 : [[0, 0], [1, 0]]; const A = anker(pts);
  const M = rasterMaten(R, B);
  const naarW = (p, Rx = R) => { const w = A.naarWereld([Rx.o[0] + p[0], Rx.o[1] + p[1]]); return [w[0], w[1], p[2]]; };
  const richtW = (a) => (a === 'x' ? [Math.cos(A.a0), Math.sin(A.a0), 0] : a === 'y' ? [-Math.sin(A.a0), Math.cos(A.a0), 0] : [0, 0, 1]);
  const wereld = (Rx, Bx = B) => rasterStukken(Rx, Bx, lengtes).map((s, i) => ({ ...s, i, a: naarW(s.a, Rx), r: A.a0 + s.r, geenVoet: !!(s.op && (Rx.geenVoet || []).includes(s.lijn)) }));
  const stukken = useMemo(() => wereld(R), [it, start]); // eslint-disable-line react-hooks/exhaustive-deps
  const doekenNu = useMemo(() => rasterDoeken(R, doekLijst, B, lengtes), [it, start]); // eslint-disable-line react-hooks/exhaustive-deps
  const { foto, setFoto, fotoBeeld, fotoStaat, kaartO } = useLuchtfoto(it, stukken);

  const [hoek, setHoek] = useState(35); const [kantel, setKantel] = useState(22); const [zoom, setZoom] = useState(1); const [passTik, setPassTik] = useState(0);
  const [sel, setSel] = useState([]); const [selDoek, setSelDoek] = useState(null); const [doekKant, setDoekKant] = useState('voor');
  const [spook, setSpook] = useState(null); const [tip, setTip] = useState('');
  const [maatP, setMaatP] = useState({ W: 4, H: 3, D: 3, n: 3, onder: false });
  const [scherm, setScherm] = useState('bouwen'); const [ontw, setOntw] = useState(''); // stap en het gekozen ontwerp (Branding)
  const [beeld, setBeeld] = useState(false); const [gl, setGl] = useState(false); useEffect(() => { setGl(webglKan()); }, []);
  const [pdfBezig, setPdfBezig] = useState(false);
  const terugL = useRef([]); const vooruitL = useRef([]); const [, setTik] = useState(0);

  // De ankerlijn op de kaart ligt altijd onder de truss.
  const ankerVoor = (lijst) => {
    if (!lijst.length) return pts; const u = richtW('x'); const n = richtW('y'); const o = pts[0]; let s0 = Infinity; let s1 = -Infinity;
    for (const x of lijst) for (const q of [x.a, eindVan(x)]) { const sv = (q[0] - o[0]) * u[0] + (q[1] - o[1]) * u[1]; s0 = Math.min(s0, sv); s1 = Math.max(s1, sv); }
    const f = lijst.find((x) => !x.op) || lijst[0]; const w = (f.a[0] - o[0]) * n[0] + (f.a[1] - o[1]) * n[1]; if (s1 - s0 < 0.5) s1 = s0 + 0.5;
    const P = (sv) => [r3(o[0] + u[0] * sv + n[0] * w), r3(o[1] + u[1] * sv + n[1] * w)];
    return [P(s0), P(s1)];
  };
  const zetT = (nt, np) => { terugL.current = [...terugL.current.slice(-60), { t: t0, pts }]; vooruitL.current = []; setTik((x) => x + 1); onZet(nt, np); };
  const bewaar = (R2, dl = doekLijst, type = null) => {
    const Bx = type ? trussTypeVan(type).B : B; const W = wereld(R2, Bx); const np = ankerVoor(W); const o2 = anker(np).naarLokaal(A.naarWereld(R2.o));
    zetT({ ...t0, vorm: null, ...(type ? { type } : {}), raster: { ...R2, o: [r3(o2[0]), r3(o2[1])] }, stukken: naarTrussOpslag(np, W), doeken: rasterDoeken(R2, dl, Bx, lengtes) }, np);
  };
  const terug = () => { const v = terugL.current.pop(); if (!v) return; vooruitL.current.push({ t: t0, pts }); setTik((x) => x + 1); setSel([]); setSelDoek(null); onZet(v.t, v.pts); };
  const opnieuw = () => { const v = vooruitL.current.pop(); if (!v) return; terugL.current.push({ t: t0, pts }); setTik((x) => x + 1); setSel([]); setSelDoek(null); onZet(v.t, v.pts); };

  // ---------- Tekenen: slepen vanaf een punt ----------
  const sleep = useRef(null);
  const beginVan = (i, muis, hulp) => {
    const st = stukken[i]; if (!st) return null; const e = uitSleutel(st.lijn); const c = AS[e.a]; const L = R[e.a][e.q[c]]; const P = puntVan(M, e.q); const d = RICHT[e.a];
    const o0 = e.a === 'z' && e.q[2] === 0 && !M.vloer ? 0 : M.H; const q2 = [...e.q]; q2[c] += 1;
    const afst = (p) => { const s = hulp.S(naarW(p)); return Math.hypot(s[0] - muis[0], s[1] - muis[1]); };
    let best = null; for (const q of [e.q, q2]) { const p = puntVan(M, q); const dd = afst(p); if (!best || dd < best.dd) best = { q, dd, p }; }
    let mid = null; for (let t = 0.5; t < L - 0.25; t += 0.5) { const p = P.map((v, k) => v + d[k] * (o0 + t + M.H)); const dd = afst(p); if (!mid || dd < mid.dd) mid = { q: e.q, dd, p, tussen: { a: e.a, n: e.q[c], s1: t } }; }
    return mid && mid.dd + 12 < best.dd ? mid : best;
  };
  const doelLangs = (a, n0, sg, t) => {
    const pos = a === 'x' ? M.X : a === 'y' ? M.Y : M.Z; let best = null;
    for (let m = n0 + sg; m >= 0 && m < pos.length; m += sg) { const d = Math.abs(pos[m] - pos[n0]); if (!best || Math.abs(d - t) < Math.abs(best.d - t)) best = { soort: 'as', m, d, L: Math.abs(m - n0) === 1 ? R[a][Math.min(m, n0)] : null }; }
    if (a === 'z' && sg < 0) return best;
    const rand = sg > 0 ? pos.length - 1 : 0; const dr = Math.abs(pos[rand] - pos[n0]); const eerste = a === 'z' && pos.length === 1 && !M.vloer ? M.H : B;
    const L = Math.max(0.5, Math.round((t - dr - eerste) * 2) / 2); const d = dr + L + eerste;
    if (t > dr + 0.3 && (!best || Math.abs(d - t) < Math.abs(best.d - t))) best = { soort: 'nieuw', L, d, kant: sg > 0 ? 'na' : 'voor', over: dr > 0.01 };
    return best;
  };
  const kies = (g, muis, hulp) => {
    const dx = muis[0] - g.m0[0]; const dy = muis[1] - g.m0[1]; const W0 = naarW(g.p); let keuze = null; const kand = [];
    for (const a of ['x', 'y', 'z']) for (const sg of [1, -1]) {
      if (g.tussen && g.tussen.a === a) continue;
      const dW = richtW(a).map((v) => v * sg); const s1 = hulp.S([W0[0] + dW[0], W0[1] + dW[1], W0[2] + dW[2]]); const vx = s1[0] - g.m0[0]; const vy = s1[1] - g.m0[1]; const l2 = vx * vx + vy * vy;
      const t = (dx * vx + dy * vy) / (l2 || 1); kand.push({ a, sg, t, l2, err: Math.hypot(dx - vx * t, dy - vy * t), dW, W0 });
    }
    // Een as die bijna recht naar je toe wijst (kort op het scherm) doet niet mee: daar is niet op te mikken.
    const lmax = Math.max(...kand.map((x) => x.l2));
    for (const x of kand) { if (x.l2 < lmax * 0.2 || x.t < 0.25) continue; if (!keuze || x.err < keuze.err - 6 || (Math.abs(x.err - keuze.err) <= 6 && x.l2 > keuze.l2)) keuze = x; }
    if (!keuze) return null; const doel = doelLangs(keuze.a, g.q[AS[keuze.a]], keuze.sg, keuze.t); return doel ? { ...keuze, doel } : null;
  };
  const onSleep = (fase, i, muis, hulp) => {
    if (fase === 'zweef' || !schrijven || scherm !== 'bouwen') return; // tekenen kan enkel in stap Bouwen
    if (!sleep.current) { const b = beginVan(i, muis, hulp); if (!b) return; sleep.current = { ...b, m0: hulp.S(naarW(b.p)) }; }
    const g = sleep.current; const k = kies(g, muis, hulp);
    if (fase === 'sleep') {
      if (!k) { setSpook(null); setTip('Sleep langs een as: opzij, naar voor of achter, omhoog of omlaag'); return; }
      const lang = Math.max(0.5, k.doel.d - (k.doel.soort === 'as' ? B : M.H * 2)); const st0 = k.sg > 0 ? M.H : M.H + lang;
      setSpook([{ id: '__sp', L: lang, a: [k.W0[0] + k.dW[0] * st0, k.W0[1] + k.dW[1] * st0, k.W0[2] + k.dW[2] * st0], r: k.a === 'y' ? A.a0 + Math.PI / 2 : A.a0, op: k.a === 'z' }]);
      const wat = k.a === 'z' ? (k.sg > 0 ? 'Poot omhoog' : 'Poot omlaag') : 'Ligger';
      const hoe = k.doel.soort === 'nieuw' ? `nieuw stuk van ${getal(k.doel.L)} m` : `${k.doel.L ? `${getal(k.doel.L)} m, ` : ''}tot ${k.a === 'z' ? (k.doel.m === 0 ? 'de vloer' : 'het niveau daar') : 'de as daar'}`;
      setTip(`${wat}: ${hoe}${g.tussen ? ` · er komt een blok op ${getal(g.tussen.s1)} m, het geheel wordt ${Math.round(B * 100)} cm ${g.tussen.a === 'z' ? 'hoger' : 'langer'}` : ''}`);
      return;
    }
    sleep.current = null; setSpook(null); setTip(''); if (!k) return;
    let R2 = R; let dl = doekLijst; const q = [...g.q]; const c = AS[k.a]; let m;
    if (g.tussen) { ({ R: R2, doeken: dl } = asTussen(R2, g.tussen.a, g.tussen.n, g.tussen.s1, dl)); q[AS[g.tussen.a]] = g.tussen.n + 1; }
    if (k.doel.soort === 'nieuw') { ({ R: R2, doeken: dl } = asBuiten(R2, k.a, k.doel.kant, k.doel.L, dl, B)); if (k.doel.kant === 'voor') { q[c] += 1; m = 0; } else m = R2[k.a].length; } else m = k.doel.m;
    R2 = voegLijn(R2, k.a, q, m); ({ R: R2, doeken: dl } = ruimOp(R2, dl, B));
    setSel([]); setSelDoek(null); bewaar(R2, dl);
  };
  const onKlik = (i, _muis, _hulp, meer) => {
    sleep.current = null; setSpook(null); setSelDoek(null);
    if (i == null) { if (!meer) setSel([]); return; }
    const k = stukken[i]?.lijn; if (!k) return;
    if (scherm === 'branding') {
      // Zoals de stellingbouwer: ontwerp gekozen, klik een ligger = doek eronder. Shift = één doek over de hele lijn.
      setSel([]);
      const e = uitSleutel(k); if (e.a === 'z') { setTip('Klik een ligger: het doek komt eronder. Poten dragen geen doek.'); return; }
      const c = AS[e.a]; let i0 = e.q[c]; let i1 = e.q[c] + 1;
      if (meer) { const set = new Set(R.lijnen); const heeft = (n) => { const q = [...e.q]; q[c] = n; return set.has(sleutel(e.a, q)); }; while (heeft(i0 - 1)) i0--; while (heeft(i1)) i1++; }
      const vr = rijVan(Array.from({ length: i1 - i0 }, (_, n) => { const q = [...e.q]; q[c] = i0 + n; return sleutel(e.a, q); }));
      if (!vr) { setTip('Op de vloer kan geen doek: klik een ligger die boven de grond hangt.'); return; }
      const al = doekLijst.find((d) => d.vak && d.vak.as === vr.as && d.vak.vast === vr.vast && d.vak.k === vr.k && d.vak.i0 < vr.i1 && d.vak.i1 > vr.i0);
      if (al) { if (schrijven && ontw && al.voor !== ontw) zetDoeken(doekLijst.map((d) => (d.id === al.id ? { ...d, voor: ontw } : d))); setSelDoek(al.id); setDoekKant('voor'); return; }
      if (!schrijven) return;
      const d = { ...nieuwDoek(vr), voor: ontw || null }; zetDoeken([...doekLijst, d]); setSelDoek(d.id); setDoekKant('voor'); setTip('');
      return;
    }
    setSel((s0) => (meer ? (s0.includes(k) ? s0.filter((x) => x !== k) : [...s0, k]) : [k]));
  };
  const weg = () => { if (!sel.length) return; const r = haalWeg(R, sel, doekLijst, B); setSel([]); bewaar(r.R, r.doeken); };
  const heleLijn = () => {
    const set = new Set(R.lijnen); const uit = new Set(sel);
    for (const k of sel) { const e = uitSleutel(k); const c = AS[e.a]; for (const sg of [1, -1]) for (let n = e.q[c] + sg; ; n += sg) { const q = [...e.q]; q[c] = n; const s = sleutel(e.a, q); if (!set.has(s)) break; uit.add(s); } }
    setSel([...uit]);
  };
  const begin = (V) => { if (R.lijnen.length && !window.confirm('De huidige truss vervangen door deze vorm?')) return; setSel([]); setSelDoek(null); bewaar({ ...V, o: R.lijnen.length ? R.o : [0, 0] }, []); setPassTik((x) => x + 1); };
  const zetDoeken = (l) => bewaar(R, l);

  useEffect(() => {
    const h = (e) => { if (document.querySelector('[data-concept-ontwerper]')) return; // de doekontwerper ligt erboven
      if (/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName || '')) return;
      if (e.key === 'Escape' || e.key === 'Enter') { e.stopPropagation(); e.preventDefault(); if (selDoek) setSelDoek(null); else if (sel.length) setSel([]); else if (e.key === 'Escape') onSluit(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); setSel([...R.lijnen]); return; }
      if (!schrijven) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) opnieuw(); else terug(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); opnieuw(); return; }
      // Opmaak van een doek kopiëren en plakken: ontwerp voor en achter, ophanging en plaatsing (niet de plek).
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && selDoek && !String(window.getSelection?.() || '')) { const d = doekLijst.find((x) => x.id === selDoek); if (d) { const { id: _i, vak: _v, ...opmaak } = d; zetKlembord({ soort: 'truss-doek', opmaak }); setTip('Opmaak van het doek gekopieerd · kies een ander doek en druk Ctrl + V'); e.preventDefault(); } return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v' && selDoek && klembord('truss-doek')) { e.preventDefault(); const k = klembord('truss-doek'); const d0 = doekLijst.find((d) => d.id === selDoek); if ((d0?.voor || d0?.achter) && (d0.voor !== k.opmaak.voor || d0.achter !== k.opmaak.achter) && !window.confirm(`Dit doek heeft al een ontwerp (${ontwNaam(d0.voor || d0.achter)}). Vervangen door de gekopieerde opmaak (${ontwNaam(k.opmaak.voor || k.opmaak.achter)})?`)) return; zetDoeken(doekLijst.map((d) => (d.id === selDoek ? { ...d, ...k.opmaak } : d))); setTip('Opmaak geplakt · Ctrl + Z = ongedaan'); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selDoek) { e.preventDefault(); zetDoeken(doekLijst.filter((d) => d.id !== selDoek)); setSelDoek(null); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel.length) { e.preventDefault(); weg(); }
    };
    window.addEventListener('keydown', h, true); return () => window.removeEventListener('keydown', h, true);
  });

  const metE = stukken.map((x) => ({ ...x, e: eindVan(x) }));
  const telling = trussTelling(metE, TY);
  const analyse = useMemo(() => trussAnalyse(metE, TY), [it, start, TY]); // eslint-disable-line react-hooks/exhaustive-deps
  const meldingen = analyse.meldingen.filter((m) => m.fix?.soort !== 'blok');
  const doekMap = useMemo(() => new Map(ontwerpen.map((d) => [d.id, d])), [ontwerpen]);
  const drieP = useMemo(() => (gl && beeld ? trussPrims(stukken, doekenNu, doekMap, zwart) : null), [gl, beeld, it, start, doekMap, zwart]); // eslint-disable-line react-hooks/exhaustive-deps
  const totH = Math.max(0, ...stukken.map((x) => eindVan(x)[2] + M.H)); const metr = stukken.reduce((a, x) => a + x.L, 0);
  // Kijkhoek ten opzichte van de truss zelf: Voor = recht op de breedte, hoe de lijn ook op de kaart ligt.
  const kw = Math.PI / 2; const hoekBij = ((stukken.some((x) => !x.op) ? ((A.a0 % kw) + kw) % kw : 0) - A.a0) * (180 / Math.PI);
  const selSet = new Set(sel); const selI = stukken.filter((x) => selSet.has(x.lijn)).map((x) => x.i);
  const dk = selDoek ? doekLijst.find((d) => d.id === selDoek) : null; const dkNu = selDoek ? doekenNu.find((d) => d.id === selDoek) : null;
  const dkAfm = dkNu ? `${Math.round((dkNu.s1 - dkNu.s0) * 100)} × ${Math.round((dkNu.z1 - dkNu.z0) * 100)} cm` : null; // maat van het gekozen doek, voor een concept
  // Doek onder de gekozen liggers: ze moeten op één rij liggen.
  const rijVan = (lijst) => {
    if (!lijst.length) return null; const es = lijst.map(uitSleutel); const a = es[0].a; if (a === 'z' || !es.every((e) => e.a === a && e.q[2] === es[0].q[2] && e.q[a === 'x' ? 1 : 0] === es[0].q[a === 'x' ? 1 : 0])) return null;
    const is = es.map((e) => e.q[AS[a]]).sort((p, q) => p - q); if (is.some((v, n) => n && v !== is[n - 1] + 1)) return null;
    if (es[0].q[2] === 0) return null;
    return { as: a, vast: es[0].q[a === 'x' ? 1 : 0], i0: is[0], i1: is[is.length - 1] + 1, k: es[0].q[2] };
  };
  const rij = rijVan(sel);
  const naarStap = (k) => { setScherm(k); setSel([]); setTip(''); setBeeld(k === 'nakijken' && gl); if (k !== 'branding') setSelDoek(null); };
  const ontwNaam = (id) => (id ? ontwerpen.find((o) => o.id === id)?.naam || 'Ontwerp' : 'Wit canvas');
  const nieuwDoek = (vak) => ({ id: nieuwId(), vak, wijze: 'in', voor: null, achter: null });
  const eenheid = useEenheid();
  const [doekPdfBezig, setDoekPdfBezig] = useState(false);
  const maakDoekPdf = async () => {
    if (doekPdfBezig) return; setDoekPdfBezig(true);
    try {
      const [{ doekenPdfVlak }, { tentGroep }] = await Promise.all([import('./doekenPdf'), import('./TentDrieGL')]);
      const prims = trussPrims(stukken, doekenNu, doekMap, zwart);
      const lijst = doekenNu.map((d) => { const v = doekVlak(d, stukken); if (!v) return null; const sm = (v.s0 + v.s1) / 2; const af = v.off || 0;
        return { L: v.s1 - v.s0, H: v.z1 - v.z0, soort: d.wijze === 'op' ? 'Doek op de truss' : 'Doek in de truss', kant: d.voor && d.achter ? 'tweezijdig' : d.achter ? 'achterkant' : 'voorkant', ontwerp: [d.voor, d.achter].filter(Boolean).map((id) => doekMap.get(id)?.naam).filter(Boolean).join(' / '),
          midden: [v.o[0] + v.u[0] * sm + v.n[0] * af, v.o[1] + v.u[1] * sm + v.n[1] * af, (v.z0 + v.z1) / 2], n: v.n }; }).filter(Boolean);
      await doekenPdfVlak({ doeken: lijst, titel: String(it.velden?.naam || it.naam || el?.naam || 'Truss'), sub: [el?.naam, el?.leverancier].filter(Boolean).join(' · '), maakGroep: (T) => tentGroep(T, prims) });
    } catch (e) { window.alert(`De PDF lukte niet: ${e?.message || e}`); } finally { setDoekPdfBezig(false); }
  };
  const maakPdf = async (metDoek = true) => {
    if (pdfBezig) return; setPdfBezig(true);
    try {
      const [{ bouwerPdf }, { tentGroep }] = await Promise.all([import('./bouwerPdf'), import('./TentDrieGL')]);
      const prims = trussPrims(stukken, metDoek ? doekenNu : [], doekMap, zwart); const lig = stukken.filter((x) => !x.op).map((x) => x.a[2] + TRUSS_B);
      const titelT = String(it.velden?.naam || it.naam || el?.naam || 'Truss');
      await bouwerPdf({ soort: 'truss', titel: titelT, sub: [el?.naam, el?.leverancier, !metDoek && doekenNu.length ? 'Zonder doek' : null].filter(Boolean).join(' · '), bestand: metDoek ? undefined : `${titelT.replace(/[^\w\- ]+/g, '').trim() || 'Truss'} zonder doek.pdf`, maakGroep: (T) => tentGroep(T, prims),
        hoogtes: [...new Set(lig.map((z) => Math.round(z * 100) / 100))],
        kenmerken: [['Soort', TY.naam], ['Gewicht', `± ${telling.kg} kg`], ['Stukken', stukken.length], ['Truss', `${getal(metr)} m`], ['Hoogte', `${getal(totH)} m`], ['Hoekstukken', telling.hoek], ['Baseplates', telling.voet], ...Object.entries(telling.blokken).map(([kg, n]) => [`Betonblok ${getal(Number(kg))} kg`, n]), ...(metDoek ? [['Doeken', doekenNu.length]] : []), ...(el?.leverancier ? [['Leverancier', el.leverancier]] : [])] });
    } catch (e) { window.alert(`De PDF lukte niet: ${e?.message || e}`); } finally { setPdfBezig(false); }
  };
  // Maatvelden volgen de keuze meter of millimeter (menu Meer); het aantal vakken blijft een aantal.
  const veld = (label, k, min = 0.5, stap = 0.5) => { const f = stap !== 1 && eenheid === 'mm' ? 1000 : 1; return <label>{label} <input type="number" min={min * f} step={stap * f} value={Math.round(maatP[k] * f * 1000) / 1000} onChange={(e) => setMaatP((m) => ({ ...m, [k]: Math.max(min, (Number(e.target.value) || min * f) / f) }))} />{stap === 1 ? '' : ` ${eenheid}`}</label>; };
  const buiten = [M.X[M.X.length - 1] + B, M.Y[M.Y.length - 1] + B];

  useBouwerSchild();
  return createPortal(
    <div className="fm fm-ws" role="dialog" aria-label="Trussbouwer" {...schildProps}>
      <div className="fm-ws-kop">
        <TerugKnop onClick={onSluit} />
        <strong title={el.naam}>Trussbouwer · {it?.naam || el.naam}</strong>
        <span className="fm-sub">{stukken.length ? `${maat(buiten[0], eenheid, true)} × ${maat(Math.max(B, buiten[1]), eenheid, true)} × ${maat(totH, eenheid)} · ${getal(metr)} m truss` : 'Nog leeg'}</span>
        <div className="fm-segment fm-sb-stappen" role="tablist" aria-label="Stap">
          {[['bouwen', '1 Bouwen'], ['branding', '2 Branding'], ['nakijken', '3 Nakijken']].map(([k, n]) => <button key={k} type="button" role="tab" aria-selected={scherm === k} className={scherm === k ? 'aan' : ''} onClick={() => naarStap(k)}>{n}{k === 'nakijken' && meldingen.length > 0 && <i className="fm-badge">{meldingen.length}</i>}</button>)}
        </div>
        <span style={{ flex: 1 }} />
        {schrijven && <button className="fm-knop klein" disabled={!terugL.current.length} title="Ongedaan (Ctrl + Z)" aria-label="Ongedaan" onClick={terug}><Icoon naam="ongedaan" maat={14} /></button>}
        {schrijven && <button className="fm-knop klein" disabled={!vooruitL.current.length} title="Opnieuw (Ctrl + Shift + Z)" aria-label="Opnieuw" onClick={opnieuw}><Icoon naam="opnieuw" maat={14} /></button>}
        <Documenten documenten={[{ naam: 'Plannen', sub: '3D, grondplan en de vier aanzichten met maten', bezig: pdfBezig, uit: !stukken.length, onKlik: () => maakPdf(true) }, ...(doekenNu.length ? [{ naam: 'Plannen zonder doek', sub: 'Dezelfde plannen, enkel de truss', bezig: pdfBezig, uit: !stukken.length, onKlik: () => maakPdf(false) }] : []), { naam: 'Doeken voor de drukker', sub: 'Genummerde doeken met maten in mm', bezig: doekPdfBezig, uit: !doekenNu.length, onKlik: maakDoekPdf }]} />
        <Meer toetsen={[['Ctrl + A', 'Alles kiezen'], ['Shift + klik', 'Doek over de hele lijn'], ['Ctrl + C / V', 'Opmaak van een doek overnemen'], ['Delete', 'Doek of stuk weghalen'], ['Ctrl + Z', 'Ongedaan maken'], ['Ctrl + Shift + Z', 'Opnieuw'], ['Esc', 'Selectie opheffen of sluiten']]}><EenheidKeuze /></Meer>
      </div>
      <div className="fm-ws-lijf">
        <aside className="fm-ws-doeken">
          {scherm === 'bouwen' && <>
          <div className="fm-kop">Begin met een vorm</div>
          <div className="fm-ws-maat">{veld('Breedte', 'W')}{veld('Hoogte', 'H')}</div>
          <div className="fm-ws-maat">{veld('Diepte', 'D')}{veld('Vakken', 'n', 1, 1)}</div>
          <label className="fm-vink"><input type="checkbox" checked={maatP.onder} onChange={(e) => setMaatP((m) => ({ ...m, onder: e.target.checked }))} />Wand met ligger op de vloer</label>
          <div className="fm-ws-acties">
            <button className="fm-knop klein" disabled={!schrijven} title="Twee poten met een ligger erover" onClick={() => begin(vormPortaal(maatP.W, maatP.H))}>Portaal</button>
            <button className="fm-knop klein" disabled={!schrijven} title={`${maatP.n} vakken van ${getal(maatP.W)} m naast elkaar`} onClick={() => begin(vormWand(Math.max(1, Math.round(maatP.n)), maatP.W, maatP.H, maatP.onder))}>Wand</button>
            <button className="fm-knop klein" disabled={!schrijven} title="Vier poten, liggers boven en onder" onClick={() => begin(vormKubus(maatP.W, maatP.D, maatP.H))}>Kubus</button>
            <button className="fm-knop klein" disabled={!schrijven} title="Eén poot" onClick={() => begin(vormToren(maatP.H))}>Toren</button>
            <button className="fm-knop klein" disabled={!schrijven} title="Eén ligger op de vloer" onClick={() => begin(vormLigger(maatP.W))}>Ligger</button>
          </div>
          <div className="fm-sub">Verder tekenen<Info>Maten = lengte truss per vak; de blokken ({Math.round(B * 100)} cm) komen erbij. Sleep vanaf een poot, ligger of blok in de richting waar je wil bouwen: opzij, naar voor of achter, omhoog of omlaag. Je komt vanzelf uit op de volgende as of op de vloer; verder slepen maakt een nieuw vak per 0,5 m. Halverwege een poot of ligger beginnen kan ook: daar komt dan een blok, in alle evenwijdige stukken tegelijk. Klik = kiezen, Shift + klik = meer, Delete = weg. Stukken, blokken en baseplates rekent de bouwer zelf uit.</Info></div>
          </>}
          {scherm === 'branding' && <>
            <div className="fm-kop">Ontwerpen</div>
            <div className="fm-sub">Kies een ontwerp en klik een ligger<Info>Kies een ontwerp (of Wit canvas om enkel de maat te reserveren) en klik in beeld op een ligger: het doek komt eronder, tot de ligger eronder of de vloer. Shift + klik = één doek over de hele lijn. Klik een doek in beeld of in de lijst rechts om het bij te stellen.</Info></div>
            <DoekTegels strook rijen doeken={ontwerpen} drager="truss" afmeting={dkAfm} waarde={ontw || null} planId={it.plan_id} schrijven={schrijven} geenLabel="Wit canvas" onKies={(id) => setOntw(id || '')} />
          </>}
          {scherm === 'nakijken' && <>
            <div className="fm-kop">Nakijken</div>
            {meldingen.length === 0 && <div className="fm-sub">Geen meldingen.</div>}
            {meldingen.map((m, k) => <button key={k} type="button" className={`fm-melding ${m.soort === 'fout' ? 'fout' : ''}`} style={{ textAlign: 'left', border: 0, cursor: 'pointer', width: '100%' }} onClick={() => { naarStap('bouwen'); setSel([...new Set(stukken.filter((x) => m.ids.includes(x.id)).map((x) => x.lijn))]); }}>{m.tekst}</button>)}
            {doekLijst.filter((d) => !d.voor && !d.achter).length > 0 && <div className="fm-melding">{doekLijst.filter((d) => !d.voor && !d.achter).length} {doekLijst.filter((d) => !d.voor && !d.achter).length === 1 ? 'doek heeft' : 'doeken hebben'} nog geen ontwerp.</div>}
            <button className="fm-knop" disabled={pdfBezig || !stukken.length} onClick={() => maakPdf(true)}>{pdfBezig ? 'PDF maken…' : 'PDF met 3D, grondplan en aanzichten'}</button>
            {doekenNu.length > 0 && <button className="fm-knop" disabled={pdfBezig || !stukken.length} onClick={() => maakPdf(false)}>PDF zonder doek</button>}
          </>}
          {start?.omgezet && !opgeslagen && <div className="fm-melding" style={{ marginTop: 8 }}>Deze truss komt uit de oude bouwer en is omgezet naar lijnen. Kijk na of alles klopt; pas bij je eerste wijziging wordt hij zo bewaard.</div>}
        </aside>
        <div className="fm-ws-zicht">
          {beeld && drieP && <div style={{ position: 'absolute', inset: 0, zIndex: 5, background: '#EEF1F4' }}><DrieGL prims={drieP} kaart={kaartO ? { o: kaartO } : null} fotoAan={foto} /></div>}
          {kaartO && <KaartBalk foto={foto} setFoto={setFoto} staat={fotoStaat} onDraai={schrijven && stukken.length ? (g) => zetT(t0, draaiAnker(pts, stukken, g)) : null} />}
          <Zicht stukken={stukken} doeken={doekenNu} doekMap={doekMap} selDoek={selDoek} onDoekKlik={(id, k) => { if (scherm === 'bouwen') naarStap('branding'); setSel([]); setSelDoek(id); setDoekKant(k || 'voor'); if (scherm === 'branding' && schrijven && ontw) { const d0 = doekLijst.find((d) => d.id === id); const kant = k || 'voor'; if (d0 && !d0[kant]) zetDoeken(doekLijst.map((d) => (d.id === id ? { ...d, [kant]: ontw } : d))); else if (d0 && d0[kant] !== ontw) setTip('Dit doek heeft al een ontwerp: Vervangen staat in het kaartje onderaan'); } }} zwart={zwart} hoek={hoek + hoekBij} kantel={kantel} sel={selI} spook={spook} zoom={zoom} vast={!!spook} blokGrijp={schrijven && scherm === 'bouwen'}
            onKlik={onKlik} onSleep={onSleep} onDraai={(a, b) => { setHoek(a - hoekBij); setKantel(b); }} onZoom={(k) => setZoom((z) => Math.max(0.2, Math.min(8, z * k)))} passTik={passTik} kaartBeeld={fotoBeeld} />
          {dk && !beeld && (() => {
            // Kaartje bij het gekozen doek: meteen bewerken, zonder het in de lijst te zoeken.
            const id = dk[doekKant] || null; const o = id ? ontwerpen.find((x) => x.id === id) : null; const n = doekLijst.findIndex((d) => d.id === dk.id) + 1;
            const zet1 = (v) => zetDoeken(doekLijst.map((d) => (d.id === dk.id ? { ...d, [doekKant]: v } : d)));
            return (
              <div className="fm" onPointerDown={(e) => e.stopPropagation()} style={{ position: 'absolute', left: '50%', bottom: 44, transform: 'translateX(-50%)', zIndex: 6, background: '#fff', border: '1px solid #D0D5DD', boxShadow: '0 6px 20px rgba(16,24,40,.18)', padding: 10, display: 'flex', alignItems: 'center', gap: 10, maxWidth: 'calc(100% - 24px)' }}>
                <span style={{ width: 72, height: 40, flex: 'none', background: o?.eigenschappen?.beeld ? `center / contain no-repeat url("${publiekeUrl(o.eigenschappen.beeld)}") #F2F4F7` : (o?.eigenschappen?.kleur || '#F2F4F7'), border: '1px solid #E4E7EC' }} />
                <span style={{ minWidth: 0, maxWidth: 240 }}>
                  <b style={{ display: 'block', fontSize: 14 }}>Doek {n}{dkNu ? ` · ${getal(dkNu.s1 - dkNu.s0)} × ${getal(dkNu.z1 - dkNu.z0)} m` : ''}</b>
                  <small style={{ display: 'block', color: '#475467', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{doekKant === 'achter' ? 'Achterkant' : 'Voorkant'}: {ontwNaam(id)}</small>
                </span>
                <span className="fm-segment" style={{ width: 'auto' }}>{[['voor', 'Voor'], ['achter', 'Achter']].map(([k, t]) => <button key={k} type="button" className={doekKant === k ? 'aan' : ''} onClick={() => setDoekKant(k)}>{t}</button>)}</span>
                {o && isConcept(o) && <ConceptBewerkKnop d={o} schrijven={schrijven} afmeting={dkAfm} tekst="Ontwerp bewerken" />}
                {schrijven && ontw && ontw !== id && <button type="button" className="fm-knop klein zwart" title="Het ontwerp dat links gekozen is" onClick={() => { if (id && !window.confirm(`${ontwNaam(id)} vervangen door ${ontwNaam(ontw)}?`)) return; zet1(ontw); }}>{id ? 'Vervangen door gekozen' : 'Gekozen ontwerp erop'}</button>}
                {schrijven && <DoekKnop doeken={ontwerpen} waarde={id} drager="truss" afmeting={dkAfm} planId={it.plan_id} schrijven={schrijven} titel="Ander ontwerp" geenLabel="Geen ontwerp" onKies={(v) => { if (id && v !== id && !window.confirm(`${ontwNaam(id)} vervangen door ${ontwNaam(v)}?`)) return; zet1(v || null); }} />}
                <button type="button" className="fm-sluit" aria-label="Doek loslaten" onClick={() => setSelDoek(null)}><Icoon naam="sluit" maat={14} /></button>
              </div>
            );
          })()}
          <div className="fm-ws-hoeken" role="group" aria-label="Kijkhoek">
            <button onClick={() => { setHoek(35); setKantel(22); }}>3D</button>
            <button onClick={() => { setHoek(0); setKantel(80); }}>Boven</button>
            <button onClick={() => { setHoek(0); setKantel(8); }}>Voor</button>
            <button onClick={() => { setHoek(90); setKantel(8); }}>Zij</button>
            <button onClick={() => { setZoom(1); setPassTik((x) => x + 1); }} title="Alles in beeld">Passend</button>
          </div>
          <div className="fm-ws-tip fm-sub">{tip || (scherm === 'branding' ? 'Klik een ligger = doek eronder · Shift + klik = over de hele lijn · klik een doek = bijstellen · Ctrl + C / V = opmaak van een doek overnemen' : stukken.length ? 'Sleep vanaf de truss = tekenen · naast de truss slepen = draaien · rechts slepen = verschuiven · scrollen = zoomen' : 'Kies links een vorm om te beginnen')}</div>
        </div>
        <aside className="fm-ws-rechts">
          {stukken.length > 0 && scherm === 'bouwen' && (
            <div className="fm-tr-maat">
              <div className="fm-kop">Maten</div>
              {['x', 'y', 'z'].flatMap((a) => R[a].map((L, n) => (
                <div key={`${a}${n}`} className="fm-tr-maatrij"><span>{ASNAAM[a]}{R[a].length > 1 ? ` ${n + 1}` : ''}</span>
                  <button type="button" className="fm-knop klein" disabled={!schrijven || L <= 0.5} onClick={() => bewaar(zetMaat(R, a, n, L - 0.5))} aria-label="0,5 m minder"><Icoon naam="min" maat={14} /></button>
                  <Maatveld key={`${a}${n}${L}`} step="0.5" min="0.5" disabled={!schrijven} defaultValue={L} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} onBlur={(e) => { const v = Number(String(e.target.value).replace(',', '.')); if (v >= 0.5 && Math.abs(v - L) > 0.01) bewaar(zetMaat(R, a, n, v)); }} />
                  <button type="button" className="fm-knop klein" disabled={!schrijven} onClick={() => bewaar(zetMaat(R, a, n, L + 0.5))} aria-label="0,5 m meer"><Icoon naam="plus" maat={14} /></button><span className="fm-sub">m</span>
                </div>
              )))}
              <div className="fm-sub">Lengte truss per vak (per 0,5 m). Alles wat op die as staat past zich mee aan.</div>
            </div>
          )}
          {(scherm === 'branding' || doekLijst.length > 0) && scherm !== 'nakijken' && (
            <Blok titel="Doeken" vast teller={doekLijst.length || null}>
              {doekLijst.length === 0 && <span className="fm-sub">Nog geen doeken.</span>}
              {doekLijst.map((d, n) => { const nu = doekenNu.find((x) => x.id === d.id); const aan = selDoek === d.id; const duim = (id) => { const o = id ? ontwerpen.find((x) => x.id === id) : null; return <span title={ontwNaam(id)} style={{ width: 46, height: 26, flex: 'none', border: id ? '1px solid #E4E7EC' : '1px dashed #98A2B3', background: o?.eigenschappen?.beeld ? `center / contain no-repeat url("${publiekeUrl(o.eigenschappen.beeld)}") #F2F4F7` : (o?.eigenschappen?.kleur || '#fff') }} />; }; return (
                <button key={d.id} type="button" aria-pressed={aan} onClick={() => { if (scherm !== 'branding') naarStap('branding'); setSel([]); setSelDoek(aan ? null : d.id); setDoekKant('voor'); }}
                  style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: 8, marginBottom: 4, border: aan ? '2px solid #175CD3' : '1px solid #E4E7EC', background: aan ? '#EFF8FF' : '#fff', textAlign: 'left', font: 'inherit', cursor: 'pointer' }}>
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>{duim(d.voor)}{(d.achter || d.wijze !== 'op') && duim(d.achter)}</span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <b style={{ display: 'block', fontSize: 13 }}>Doek {n + 1}{nu ? ` · ${getal(nu.s1 - nu.s0)} × ${getal(nu.z1 - nu.z0)} m` : ''}</b>
                    <small style={{ display: 'block', fontSize: 12, color: '#475467', lineHeight: 1.35 }}>Voor: {ontwNaam(d.voor)}</small>
                    {(d.achter || d.wijze !== 'op') && <small style={{ display: 'block', fontSize: 12, color: '#475467', lineHeight: 1.35 }}>Achter: {d.achter ? ontwNaam(d.achter) : 'niets'}</small>}
                  </span>
                </button>
              ); })}
            </Blok>
          )}
          {sel.length > 0 && (
            <>
              <div className="fm-ws-rkop"><strong>{sel.length === 1 ? `${uitSleutel(sel[0]).a === 'z' ? 'Poot' : 'Ligger'} ${getal(R[uitSleutel(sel[0]).a][uitSleutel(sel[0]).q[AS[uitSleutel(sel[0]).a]]])} m` : `${sel.length} lijnen`}</strong><button className="fm-sluit" aria-label="Selectie opheffen" onClick={() => setSel([])}><Icoon naam="sluit" maat={14} /></button></div>
              {schrijven && (
                <div className="fm-ws-acties">
                  <button className="fm-knop klein" title="Alle stukken in het verlengde erbij kiezen" onClick={heleLijn}>Hele lijn</button>
                  {rij && <button className="fm-knop klein" title="Eén doek onder de gekozen ligger(s), tot de ligger eronder of de vloer" onClick={() => { const d = nieuwDoek(rij); zetDoeken([...doekLijst, d]); naarStap('branding'); setSelDoek(d.id); }}>Doek eronder</button>}
                  {rij && rij.i1 - rij.i0 > 1 && <button className="fm-knop klein" title="Een doek per vak" onClick={() => { const l = []; for (let i = rij.i0; i < rij.i1; i++) l.push(nieuwDoek({ ...rij, i0: i, i1: i + 1 })); zetDoeken([...doekLijst, ...l]); setSel([]); setSelDoek(l[0].id); }}>Doek per vak ({rij.i1 - rij.i0})</button>}
                  <button className="fm-knop klein" style={{ color: '#B4123A' }} title="Wissen (Delete)" onClick={weg}>Weg</button>
                </div>
              )}
              {(() => {
                // Voet onder de gekozen poot(en) op de vloer: baseplate, betonblok (ballast) of geen (T-voet van liggende truss).
                const poten = sel.filter((k) => { const e = uitSleutel(k); return e.a === 'z' && e.q[2] === 0; });
                if (!poten.length || poten.length !== sel.length) return null;
                return <VoetKeuze R={R} poten={poten} schrijven={schrijven} onZet={(R2) => bewaar(R2)} />;
              })()}
              {!rij && sel.some((k) => uitSleutel(k).a !== 'z') && <span className="fm-sub">Voor een doek: kies één of meer liggers op één rij (niet op de vloer).</span>}
            </>
          )}
          {dk && (() => {
            const zet = (patch) => zetDoeken(doekLijst.map((d) => (d.id === dk.id ? { ...d, ...patch } : d)));
            return (
              <>
                <div className="fm-ws-rkop"><strong>Doek{dkNu ? ` ${getal(dkNu.s1 - dkNu.s0)} × ${getal(dkNu.z1 - dkNu.z0)} m` : ''}</strong><button className="fm-sluit" aria-label="Sluiten" onClick={() => setSelDoek(null)}><Icoon naam="sluit" maat={14} /></button></div>
                <div className="fm-segment fm-ws-tabs" role="group" aria-label="Ophanging">
                  {[['in', 'In de truss'], ['op', 'Op de truss']].map(([k, n]) => <button key={k} disabled={!schrijven} className={(dk.wijze || 'in') === k ? 'aan' : ''} title={k === 'op' ? 'Voor de truss gehangen, tot op de buitenkant' : 'In het vak, tussen de poten en de liggers'} onClick={() => zet({ wijze: k })}>{n}</button>)}
                </div>
                {dk.wijze === 'op' && (
                  <div className="fm-segment fm-ws-tabs" role="group" aria-label="Aan welke kant">
                    {[['voor', 'Aan de voorkant'], ['achter', 'Aan de achterkant']].map(([k, n]) => <button key={k} disabled={!schrijven} className={(dk.zijde || 'voor') === k ? 'aan' : ''} onClick={() => zet({ zijde: k })}>{n}</button>)}
                  </div>
                )}
                <label className="fm-vink"><input type="checkbox" checked={!dk.h} disabled={!schrijven} onChange={(e) => zet({ h: e.target.checked ? null : Math.round((dkNu ? dkNu.z1 - dkNu.z0 : 1) * 100) / 100 })} />Tot de ligger eronder of de vloer</label>
                {!!dk.h && <label className="fm-ws-maat"><span>Hoogte</span> <Maatveld key={dk.h} min="0.2" step="0.1" defaultValue={dk.h} disabled={!schrijven} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} onBlur={(e) => { const v = Number(String(e.target.value).replace(',', '.')); if (v >= 0.2) zet({ h: Math.round(v * 100) / 100 }); }} /> <Eenheid /></label>}
                <div className="fm-segment fm-ws-tabs" role="group" aria-label="Kant">
                  {[['voor', 'Voorkant'], ['achter', 'Achterkant']].map(([k, n]) => <button key={k} className={doekKant === k ? 'aan' : ''} onClick={() => setDoekKant(k)}>{n}</button>)}
                </div>
                <DoekKnop doeken={ontwerpen} waarde={dk[doekKant] || null} drager="truss" afmeting={dkAfm} planId={it.plan_id} schrijven={schrijven} titel={`Ontwerp voor de ${doekKant === 'achter' ? 'achterkant' : 'voorkant'}`} geenLabel="Geen ontwerp" onKies={(id) => zet({ [doekKant]: id || null })} />
                <div className="fm-segment fm-ws-tabs" role="group" aria-label="Plaatsing van het ontwerp">
                  {PLAATSINGEN.map(([k, n, tp]) => <button key={k} disabled={!schrijven} title={tp} className={(dk.plaatsing || 'vullen') === k ? 'aan' : ''} onClick={() => zet({ plaatsing: k === 'vullen' ? null : k })}>{n}</button>)}
                </div>
                {dk.plaatsing === 'herhalen' && (
                  <div className="fm-segment fm-ws-tabs" role="group" aria-label="Herhaling begint">
                    {STARTEN.map(([k, n]) => <button key={k} disabled={!schrijven} title={`Herhaling begint ${n.toLowerCase()}`} className={(dk.start || 'rechts') === k ? 'aan' : ''} onClick={() => zet({ start: k })}>{n}</button>)}
                  </div>
                )}
                {schrijven && <div className="fm-ws-acties"><button className="fm-knop klein" onClick={() => zet({ voor: dk[doekKant], achter: dk[doekKant] })} disabled={!dk[doekKant]}>Op beide kanten</button><button className="fm-knop klein" style={{ color: '#B4123A' }} onClick={() => { zetDoeken(doekLijst.filter((d) => d.id !== dk.id)); setSelDoek(null); }}>Doek weg</button></div>}
              </>
            );
          })()}
          {scherm !== 'branding' && <div className="fm-tr-tech">
            <label className="fm-veld">Soort truss
              <select disabled={!schrijven} value={TY.k} onChange={(e) => bewaar(R, doekLijst, e.target.value)}>{TRUSS_TYPES.map((x) => <option key={x.k} value={x.k}>{x.naam}</option>)}</select>
            </label>
            <div className="fm-tr-feit"><span>Gewicht</span><b>{getal(TY.kgm)} kg/m</b></div>
            <div className="fm-tr-feit"><span>Max. overspanning</span><b>± {maxOverspanning(TY)} m</b></div>
            {Object.values(analyse.overspanningen.reduce((m, o) => { const k = `${getal(o.L)}|${o.bel?.udl}|${o.bel?.cpl}`; (m[k] ||= { ...o, n: 0 }).n++; return m; }, {})).map((o, k) => <div key={k} className={`fm-tr-span${o.L > analyse.max ? ' fout' : ''}`}><b>{o.n > 1 ? `${o.n}× ` : ''}{getal(o.L)} m</b><span>{o.bel ? `max ${o.bel.udl} kg/m verdeeld of ${o.bel.cpl} kg in het midden` : 'buiten de tabel'}</span></div>)}
            {meldingen.map((m, k) => <button key={k} type="button" className={`fm-melding ${m.soort === 'fout' ? 'fout' : ''}`} style={{ textAlign: 'left', border: 0, cursor: 'pointer', width: '100%', marginTop: 6 }} onClick={() => setSel([...new Set(stukken.filter((x) => m.ids.includes(x.id)).map((x) => x.lijn))])}>{m.tekst}</button>)}
            <div className="fm-sub" style={{ marginTop: 6 }}>Belasting volgens {TY.bron}, indicatief: de leverancier of een rigger rekent na.</div>
          </div>}
          <span style={{ flex: 1 }} />
          <div className="fm-kop">Plannen van de leverancier</div>
          <StellingPlannen planId={it.plan_id} itemId={it.id} schrijven={schrijven} soort="trussplan" wie="trussleverancier" compact />
          <div className="fm-kop">Stuklijst</div>
          <div className="fm-ws-lijst">
            {Object.entries(telling.stukken).sort((a, b) => Number(b[0]) - Number(a[0])).map(([L, n]) => <div key={L}><span>Truss {getal(L)} m</span><b>{n}</b></div>)}
            {Object.entries(telling.hoeken).sort().map(([n, k]) => <div key={n}><span>{n} ({Math.round(B * 100)} cm)</span><b>{k}</b></div>)}
            {telling.voet > 0 && <div><span>Baseplate</span><b>{telling.voet}</b></div>}
            {Object.entries(telling.blokken).map(([kg, n]) => <div key={`b${kg}`}><span>Betonblok {getal(Number(kg))} kg</span><b>{n}</b></div>)}
            {doekenNu.length > 0 && <div><span>Doeken</span><b>{doekenNu.length}</b></div>}
            {!stukken.length && <span className="fm-sub">Nog niets gebouwd.</span>}
            {stukken.length > 0 && <div><span>Gewicht (± incl. blokken en baseplates)</span><b>{telling.kg} kg</b></div>}
            {telling.ballast > 0 && <div><span>Gewicht met ballast</span><b>{(telling.kg + telling.ballast).toLocaleString('nl-BE')} kg</b></div>}
          </div>
        </aside>
      </div>
    </div>,
    document.body,
  );
}


// Voet van de gekozen poten: Baseplate, Betonblok (ballast; de truss komt op het blok te staan) of Geen (T-voet).
function VoetKeuze({ R, poten, schrijven, onZet }) {
  const gv = R.geenVoet || []; const bal = R.ballast || {};
  const soort = poten.every((k) => bal[k]) ? 'blok' : poten.every((k) => gv.includes(k) && !bal[k]) ? 'geen' : poten.every((k) => !bal[k] && !gv.includes(k)) ? 'plaat' : null;
  const blok = bal[poten.find((k) => bal[k])] || null;
  const zet = (s, b = null) => {
    const nb = { ...bal }; let ng = gv.filter((k) => !poten.includes(k));
    if (s === 'blok') { const v = b || blok || blokStandaard(450); for (const k of poten) nb[k] = { kg: v.kg, l: v.l, b: v.b, h: v.h }; ng = [...ng, ...poten]; }
    else { for (const k of poten) delete nb[k]; if (s === 'geen') ng = [...ng, ...poten]; }
    onZet({ ...R, ballast: nb, geenVoet: [...new Set(ng)] });
  };
  const alle = R.lijnen.filter((k) => { const e = uitSleutel(k); return e.a === 'z' && e.q[2] === 0; });
  const veld = (label, sleutelV) => (
    <label className="fm-veld">{label} (m)
      <input className="fm-in" inputMode="decimal" disabled={!schrijven} defaultValue={String(blok[sleutelV]).replace('.', ',')} key={`${sleutelV}${blok[sleutelV]}`}
        onBlur={(e) => { const v = Number(String(e.target.value).replace(',', '.')); if (Number.isFinite(v) && v >= 0.1 && v !== blok[sleutelV]) zet('blok', { ...blok, [sleutelV]: Math.round(v * 100) / 100 }); }} />
    </label>
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="fm-sub">Voet</div>
      <div className="fm-segment fm-ws-tabs" role="group" aria-label="Voet">
        {[['plaat', 'Baseplate'], ['blok', 'Betonblok'], ['geen', 'Geen']].map(([k, n]) => <button key={k} type="button" disabled={!schrijven} className={soort === k ? 'aan' : ''} title={k === 'geen' ? 'De poot staat op liggende truss (T-voet)' : undefined} onClick={() => zet(k)}>{n}</button>)}
      </div>
      {soort === 'blok' && blok && <>
        <Chips label="Gewicht" uit={!schrijven} onWissel={(k) => { if (k === 'ander') { const v = Number(String(window.prompt('Gewicht van het betonblok in kg', String(blok.kg)) || '').replace(',', '.')); if (v > 0) zet('blok', blokStandaard(v)); return; } zet('blok', blokStandaard(Number(k))); }}
          opties={[...BLOK_GEWICHTEN.map((g) => ({ k: String(g), naam: `${g.toLocaleString('nl-BE')} kg`, aan: blok.kg === g })), { k: 'ander', naam: BLOK_GEWICHTEN.includes(blok.kg) ? 'Ander' : `${blok.kg.toLocaleString('nl-BE')} kg`, aan: !BLOK_GEWICHTEN.includes(blok.kg) }]} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>{veld('Lengte', 'l')}{veld('Breedte', 'b')}{veld('Hoogte', 'h')}</div>
        <span className="fm-sub">De truss komt {String(blok.h).replace('.', ',')} m hoger te staan. De maat volgt uit het gewicht (beton ± 2.400 kg/m³); pas ze aan naar de blokken van je leverancier.</span>
        {alle.some((k) => !bal[k]) && <button type="button" className="fm-knop" disabled={!schrijven} onClick={() => { const nb = { ...bal }; for (const k of alle) nb[k] = { ...blok }; onZet({ ...R, ballast: nb, geenVoet: [...new Set([...gv, ...alle])] }); }}>Op alle poten van deze truss</button>}
      </>}
    </div>
  );
}
