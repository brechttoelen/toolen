'use client';

// Doekontwerper: een concept voor de grafische dienst tekenen op de echte maat van een doek.
// Vlakken, tekst, pijlen en picto's in de kleuren van het event, met maatlijnen (Meten).
// Opslag en tekenen: conceptdoek.js. Openen: Nieuw doek › Concept tekenen, of Concept bewerken op een doek.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Info from './info';
import { Chips } from './paneelstijl';
import { zetKlembord, klembord } from './klembord';
import { schaalConcept, primitieven, kaderVan, LETTERS, letterOp, PICTOS, nieuwId, cm, afmetingTekst, leesAfstand, maatLengte, STATUSSEN, CONCEPT_FONT, lettergrootte } from './conceptdoek';

const r4 = (v) => Math.round(v * 10000) / 10000;
const opCm = (v) => Math.round(v * 100) / 100; // naar de cm afronden
const getal = (s) => { const v = Number(String(s).replace(',', '.')); return Number.isFinite(v) ? v : null; };
const RICHTINGEN = [[180, '←'], [270, '↑'], [0, '→'], [90, '↓'], [225, '↖'], [315, '↗'], [135, '↙'], [45, '↘']];
const GEREEDSCHAP = [
  ['selecteer', 'Selecteren (V)', <svg key="s" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M4 2 L4 15 L7.5 11.5 L10 16 L12 15 L9.5 10.5 L14 10.5 Z" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>],
  ['vlak', 'Vlak (R)', <svg key="v" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><rect x="3" y="4" width="12" height="10" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>],
  ['tekst', 'Tekst (T)', <span key="t" style={{ fontWeight: 700, fontSize: 17 }}>T</span>],
  ['pijl', 'Pijl (P)', <svg key="p" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 9 H14 M9 4 L14 9 L9 14" fill="none" stroke="currentColor" strokeWidth="2" /></svg>],
  ['picto', "Picto (I)", <svg key="i" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="5" r="2" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M9 7 V12 M6 9 H12 M9 12 L6 16 M9 12 L12 16" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>],
  ['meten', 'Meten (M)', <svg key="m" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 12 L12 2 L16 6 L6 16 Z M5 9 L7 11 M7.5 6.5 L9.5 8.5 M10 4 L12 6" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>],
];
const TOETS = { v: 'selecteer', r: 'vlak', t: 'tekst', p: 'pijl', i: 'picto', m: 'meten' };


// Sjablonen: een beginopzet op maat van het doek, in de kleuren van het event.
function sjabloon(k, c, kl) {
  const { W, H } = c; const a = kl[0] || '#1B3A8C'; const b2 = kl[1] || '#FFC21A';
  if (k === 'richting') {
    const vw = Math.min(H, W * 0.36); const m = Math.min(vw, H) * 0.16;
    return { achtergrond: a, items: [
      { id: nieuwId(), soort: 'vlak', x: 0, y: 0, w: opCm(vw), h: H, kleur: b2 },
      { id: nieuwId(), soort: 'pijl', x: opCm(m), y: opCm((H - (vw - 2 * m)) / 2), w: opCm(vw - 2 * m), h: opCm(vw - 2 * m), kleur: a, richting: 0 },
      { id: nieuwId(), soort: 'tekst', x: opCm(vw + W * 0.05), y: opCm(H * 0.2), tekst: 'P1', kleur: '#FFFFFF', letter: 'titel', ch: opCm(H * 0.3), uitlijn: 'links' },
      { id: nieuwId(), soort: 'tekst', x: opCm(vw + W * 0.05), y: opCm(H * 0.62), tekst: 'Bestemming', kleur: '#FFFFFF', letter: 'sub', ch: opCm(H * 0.1), uitlijn: 'links' },
    ] };
  }
  if (k === 'zone') return { achtergrond: a, items: [
    { id: nieuwId(), soort: 'tekst', x: opCm(W / 2), y: opCm(H * 0.12), tekst: 'A', kleur: '#FFFFFF', letter: 'titel', ch: opCm(H * 0.5), uitlijn: 'midden' },
    { id: nieuwId(), soort: 'tekst', x: opCm(W / 2), y: opCm(H * 0.74), tekst: 'Zone A', kleur: b2, letter: 'sub', ch: opCm(H * 0.1), uitlijn: 'midden' },
  ] };
  const s = Math.min(H * 0.7, W * 0.3);
  return { achtergrond: '#FFFFFF', items: [
    { id: nieuwId(), soort: 'picto', naam: 'verboden', x: opCm(W * 0.05), y: opCm((H - s) / 2), w: opCm(s), h: opCm(s), kleur: '#D92D20' },
    { id: nieuwId(), soort: 'tekst', x: opCm(W * 0.1 + s), y: opCm(H * 0.28), tekst: 'Verboden toegang', kleur: '#101828', letter: 'sub', ch: opCm(H * 0.14), uitlijn: 'links' },
    { id: nieuwId(), soort: 'tekst', x: opCm(W * 0.1 + s), y: opCm(H * 0.56), tekst: 'Enkel personeel', kleur: '#475467', letter: 'tekst', ch: opCm(H * 0.07), uitlijn: 'links' },
  ] };
}

function PrimSvg({ p }) {
  if (p.t === 'rect') return <rect x={p.x} y={p.y} width={p.w} height={p.h} fill={p.kleur} />;
  if (p.t === 'poly') return <polygon points={p.p.map((q) => q.join(',')).join(' ')} fill={p.kleur} />;
  if (p.t === 'cirkel') return p.lijn ? <circle cx={p.c[0]} cy={p.c[1]} r={p.r - p.lijn / 2} fill="none" stroke={p.kleur} strokeWidth={p.lijn} /> : <circle cx={p.c[0]} cy={p.c[1]} r={p.r} fill={p.kleur} />;
  if (p.t === 'lijn') return <polyline points={p.p.map((q) => q.join(',')).join(' ')} fill="none" stroke={p.kleur} strokeWidth={p.w} />;
  if (p.t === 'tekst') return <text x={p.x} y={p.y} fontSize={p.size} fontWeight={p.vet ? 700 : 400} fontFamily={CONCEPT_FONT} textAnchor={p.uitlijn === 'midden' ? 'middle' : p.uitlijn === 'rechts' ? 'end' : 'start'} fill={p.kleur} style={{ whiteSpace: 'pre' }}>{p.s}</text>;
  return null;
}

export default function ConceptOntwerper({ onKopie = null, startGewijzigd = false, onAutoBewaar = null, kladSleutel = null, doelMaat = null, titel = 'Concept', concept: c0, naam: naam0 = '', status: status0 = 'concept', kleuren: kleuren0 = [], onKleuren = null, onBewaar, onSluit, bezig = '', fout = '', metNaam = true }) {
  const [c, setC] = useState(c0);
  const [naam, setNaam] = useState(naam0);
  const [status, setStatus] = useState(status0);
  const [kleuren, setKleuren] = useState(kleuren0);
  useEffect(() => { setKleuren(kleuren0); }, [kleuren0.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const [tool, setTool] = useState('selecteer');
  const [picto, setPicto] = useState('ehbo');
  const [sel, setSel0] = useState(null); // id van een item of `m:<id>` voor een maatlijn
  const [mee, setMee] = useState([]); // meer gekozen items naast sel (Shift + klik of een kader slepen)
  const setSel = (id) => { setSel0(id); setMee([]); };
  const [toonMaten, setToonMaten] = useState(true);
  const [meeSchalen, setMeeSchalen] = useState(true);
  const [sleep, setSleep] = useState(null); // tijdelijk: nieuw kader of maatlijn
  const [gewijzigd, setGewijzigd] = useState(startGewijzigd);
  // Automatisch bewaren: een paar seconden na de laatste wijziging (enkel als het concept al bestaat).
  // Kladversie in de browser bij elke wijziging, tot het bewaren gelukt is.
  const [auto, setAuto] = useState(''); // '' | 'bezig' | 'ok' | 'fout'
  const versie = useRef(0); const bewaardV = useRef(0);
  useEffect(() => {
    if (!gewijzigd) return undefined;
    versie.current += 1; const v = versie.current;
    if (kladSleutel) { try { localStorage.setItem(kladSleutel, JSON.stringify({ concept: c, naam, status, t: Date.now() })); } catch {} }
    if (!onAutoBewaar) return undefined;
    const tm = setTimeout(async () => {
      setAuto('bezig');
      try { await onAutoBewaar({ concept: c, naam: naam.trim(), status }); bewaardV.current = v; if (versie.current === v) { setAuto('ok'); if (kladSleutel) try { localStorage.removeItem(kladSleutel); } catch {} } }
      catch { setAuto('fout'); }
    }, 2500);
    return () => clearTimeout(tm);
  }, [c, naam, status]); // eslint-disable-line react-hooks/exhaustive-deps
  const nogTeBewaren = gewijzigd && bewaardV.current !== versie.current;
  const terugL = useRef([]); const vooruitL = useRef([]);
  const svgRef = useRef(null); const act = useRef(null);
  // Zoom: z = 1 is het hele doek; cx, cy = midden van het beeld (m). Ctrl/⌘ + scrollen of knijpen = zoomen rond de muis,
  // scrollen = schuiven, spatie of middelste knop + slepen = schuiven, toetsen + − 0.
  const [zicht, setZicht] = useState({ z: 1, cx: null, cy: null });
  const spatie = useRef(false);
  // Lijndiktes en labels hangen af van de zoom: na het tekenen en bij een ander venster opnieuw.
  const [, setTik] = useState(0);
  useEffect(() => { setTik((x) => x + 1); const f = () => setTik((x) => x + 1); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  const marge = Math.max(c.W, c.H) * 0.09 + (c.bleed || 0);

  const zet = (n, metHist = true) => { if (metHist) { terugL.current = [...terugL.current.slice(-80), c]; vooruitL.current = []; } setC(n); setGewijzigd(true); };
  const zetItem = (id, patch, metHist = true) => zet({ ...c, items: c.items.map((x) => (x.id === id ? { ...x, ...patch } : x)) }, metHist);
  const terug = () => { const v = terugL.current.pop(); if (!v) return; vooruitL.current.push(c); setC(v); };
  const opnieuw = () => { const v = vooruitL.current.pop(); if (!v) return; terugL.current.push(c); setC(v); };
  const item = c.items.find((x) => x.id === sel) || null;
  const maat = sel?.startsWith('m:') ? (c.maten || []).find((m) => `m:${m.id}` === sel) : null;
  const groep = item ? [item, ...c.items.filter((x) => x.id !== item.id && mee.includes(x.id))] : [];
  const veel = groep.length > 1; const inGroep = new Set(groep.map((x) => x.id));
  const kiesVeel = (ids) => { const l = ids.filter((id) => c.items.some((x) => x.id === id)); setSel0(l[0] || null); setMee(l.slice(1)); };
  const schuifGroep = (dx, dy) => zet({ ...c, items: c.items.map((x) => (inGroep.has(x.id) ? { ...x, x: opCm(x.x + dx), y: opCm(x.y + dy) } : x)) });
  const kaderGroep = () => { const ks = groep.map(kaderVan); const x0 = Math.min(...ks.map((q) => q.x)); const y0 = Math.min(...ks.map((q) => q.y)); return { x: x0, y: y0, w: Math.max(...ks.map((q) => q.x + q.w)) - x0, h: Math.max(...ks.map((q) => q.y + q.h)) - y0 }; };
  // Uitlijnen binnen de groep (zonder groep: op het doek).
  const lijnUit = (as, waar) => {
    const G = kaderGroep();
    zet({ ...c, items: c.items.map((x) => { if (!inGroep.has(x.id)) return x; const q = kaderVan(x);
      if (as === 'x') { const doel = waar === 0 ? G.x : waar === 1 ? G.x + G.w / 2 - q.w / 2 : G.x + G.w - q.w; return { ...x, x: opCm(x.x + doel - q.x) }; }
      const doel = waar === 0 ? G.y : waar === 1 ? G.y + G.h / 2 - q.h / 2 : G.y + G.h - q.h; return { ...x, y: opCm(x.y + doel - q.y) }; }) });
  };
  const weg = () => { if (veel) { zet({ ...c, items: c.items.filter((x) => !inGroep.has(x.id)) }); setSel(null); } else if (item) { zet({ ...c, items: c.items.filter((x) => x.id !== item.id) }); setSel(null); } else if (maat) { zet({ ...c, maten: c.maten.filter((m) => m.id !== maat.id) }); setSel(null); } };
  const dupliceer = () => { if (!item) return; const ns = groep.map((g) => ({ ...g, id: nieuwId(), x: opCm(g.x + 0.1), y: opCm(g.y + 0.1) })); zet({ ...c, items: [...c.items, ...ns] }); kiesVeel(ns.map((x) => x.id)); };
  // Kopiëren en plakken, ook naar een ander concept (het klembord van de bouwers). Plakken op dezelfde plek
  // in een ander concept, anders 5 cm verschoven; wat buiten het doek valt, schuift erin.
  const kopieer = (knip = false) => { if (!item) return; zetKlembord({ soort: 'conceptitem', item, items: groep, van: c }); if (knip) weg(); };
  const plak = () => {
    const kb = klembord('conceptitem'); if (!kb) return;
    const bron = kb.items?.length ? kb.items : [kb.item];
    const zelfde = kb.van === c || bron.some((b2) => c.items.some((x) => x.id === b2.id));
    let ns = bron.map((b2) => ({ ...b2, id: nieuwId(), ...(zelfde ? { x: opCm(b2.x + 0.05), y: opCm(b2.y + 0.05) } : {}) }));
    // Wat buiten het doek valt, schuift er samen in.
    const ks = ns.map(kaderVan); const x0 = Math.min(...ks.map((q) => q.x)); const y0 = Math.min(...ks.map((q) => q.y)); const x1 = Math.max(...ks.map((q) => q.x + q.w)); const y1 = Math.max(...ks.map((q) => q.y + q.h));
    const dx = Math.min(0, c.W - x1) - Math.min(0, x0); const dy = Math.min(0, c.H - y1) - Math.min(0, y0);
    ns = ns.map((n) => ({ ...n, x: opCm(n.x + dx), y: opCm(n.y + dy) }));
    zet({ ...c, items: [...c.items, ...ns] }); kiesVeel(ns.map((x) => x.id)); setTool('selecteer');
    zetKlembord({ ...kb, item: ns[0], items: ns, van: c }); // nog eens plakken = weer 5 cm verder
  };
  const volgorde = (naarVoor) => { if (!item) return; const rest = c.items.filter((x) => !inGroep.has(x.id)); const g = c.items.filter((x) => inGroep.has(x.id)); zet({ ...c, items: naarVoor ? [...rest, ...g] : [...g, ...rest] }); };

  // Toetsen
  useEffect(() => {
    const t = (e) => {
      e.stopPropagation(); // de kaart en de bouwers eronder krijgen geen toetsen zolang de ontwerper open is
      const inVeld = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '');
      if (e.key === 'Escape') { e.stopPropagation(); if (sleep) setSleep(null); else if (sel) setSel(null); else if (tool !== 'selecteer') setTool('selecteer'); return; }
      if (inVeld) return;
      const mod = e.metaKey || e.ctrlKey;
      if (e.key === ' ') { e.preventDefault(); spatie.current = true; return; }
      if (!mod && (e.key === '+' || e.key === '=')) { zoomRond(1.4); return; }
      if (!mod && (e.key === '-' || e.key === '_')) { zoomRond(1 / 1.4); return; }
      if (!mod && e.key === '0') { setZicht({ z: 1, cx: null, cy: null }); return; }
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) opnieuw(); else terug(); return; }
      if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); dupliceer(); return; }
      if (mod && e.key.toLowerCase() === 'c') { if (item) { e.preventDefault(); kopieer(); } return; }
      if (mod && e.key.toLowerCase() === 'x') { if (item) { e.preventDefault(); kopieer(true); } return; }
      if (mod && e.key.toLowerCase() === 'v') { if (klembord('conceptitem')) { e.preventDefault(); plak(); } return; }
      if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); setTool('selecteer'); kiesVeel(c.items.map((x) => x.id)); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { e.preventDefault(); weg(); return; }
      if (item && e.key.startsWith('Arrow')) { e.preventDefault(); const s = e.shiftKey ? 0.1 : 0.01; const d = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key]; schuifGroep(d[0], d[1]); return; }
      if (!mod && TOETS[e.key.toLowerCase()]) { setTool(TOETS[e.key.toLowerCase()]); }
    };
    const los = (e) => { if (e.key === ' ') spatie.current = false; };
    window.addEventListener('keydown', t, true); window.addEventListener('keyup', los, true);
    return () => { window.removeEventListener('keydown', t, true); window.removeEventListener('keyup', los, true); };
  });

  // ---------- Muis ----------
  const punt = (e) => { const s = svgRef.current; const pt = s.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const q = pt.matrixTransform(s.getScreenCTM().inverse()); return [q.x, q.y]; };
  const perPx = () => { const s = svgRef.current; const m = s?.getScreenCTM(); return m ? 1 / m.a : 0.01; };
  // Kleven aan randen en middens van het doek en van de andere items.
  const kleef = (p, zonder = null) => {
    const tol = 8 * perPx(); const xs = [0, c.W / 2, c.W]; const ys = [0, c.H / 2, c.H];
    for (const it of c.items) { if (it.id === zonder) continue; const k = kaderVan(it); xs.push(k.x, k.x + k.w / 2, k.x + k.w); ys.push(k.y, k.y + k.h / 2, k.y + k.h); }
    const best = (v, l) => { let b = null; for (const w of l) if (Math.abs(w - v) <= tol && (b == null || Math.abs(w - v) < Math.abs(b - v))) b = w; return b; };
    const bx = best(p[0], xs); const by = best(p[1], ys);
    return [bx ?? opCm(p[0]), by ?? opCm(p[1]), bx != null, by != null];
  };
  const omlaag = (e, it = null, hendel = false) => {
    if (e.button === 1 || (e.button === 0 && spatie.current)) { e.preventDefault(); e.stopPropagation(); svgRef.current.setPointerCapture(e.pointerId); act.current = { soort: 'pan', x: e.clientX, y: e.clientY, cx: zicht.cx ?? c.W / 2, cy: zicht.cy ?? c.H / 2, m: perPx() }; return; }
    if (e.button !== 0) return; e.stopPropagation(); const p = punt(e);
    svgRef.current.setPointerCapture(e.pointerId);
    if (tool === 'meten') { const [x, y] = kleef(p); act.current = { soort: 'maat', a: [x, y] }; setSleep({ t: 'maat', a: [x, y], b: [x, y] }); return; }
    if (tool === 'selecteer' && it) {
      // Shift + klik: erbij of eraf.
      if (e.shiftKey && !hendel) { const ids = groep.map((x) => x.id); kiesVeel(ids.includes(it.id) ? ids.filter((x) => x !== it.id) : [...ids, it.id]); return; }
      const ids = !hendel && inGroep.has(it.id) && veel ? [it.id, ...groep.map((x) => x.id).filter((x) => x !== it.id)] : [it.id];
      if (ids.length > 1) kiesVeel(ids); else setSel(it.id);
      act.current = { soort: hendel ? 'hendel' : 'schuif', id: it.id, ids, p0: p, o: { ...it }, k: kaderVan(it), basis: c };
      return;
    }
    if (tool === 'selecteer') { act.current = { soort: 'lasso', a: p, bij: e.shiftKey ? groep.map((x) => x.id) : [] }; setSleep({ t: 'lasso', a: p, b: p }); return; }
    if (tool === 'tekst') { const n = { id: nieuwId(), soort: 'tekst', x: opCm(p[0]), y: opCm(p[1]), tekst: 'Tekst', kleur: kleuren.find((k) => k !== (c.achtergrond || '').toUpperCase()) || '#101828', letter: 'sub', ch: opCm(Math.max(0.05, c.H * 0.1)), uitlijn: 'links' }; zet({ ...c, items: [...c.items, n] }); setSel(n.id); setTool('selecteer'); return; }
    if (tool === 'vlak' || tool === 'pijl' || tool === 'picto') { const [x, y] = kleef(p); act.current = { soort: 'nieuw', a: [x, y] }; setSleep({ t: 'kader', a: [x, y], b: [x, y] }); return; }
    setSel(null);
  };
  const beweeg = (e) => {
    const a = act.current; if (!a) return;
    if (a.soort === 'pan') { setZicht((v) => ({ z: Math.max(v.z, 1.0001), cx: a.cx - (e.clientX - a.x) * a.m, cy: a.cy - (e.clientY - a.y) * a.m })); return; }
    const p = punt(e);
    if (a.soort === 'maat') { let [x, y] = kleef(p); if (e.shiftKey) { if (Math.abs(x - a.a[0]) > Math.abs(y - a.a[1])) y = a.a[1]; else x = a.a[0]; } setSleep({ t: 'maat', a: a.a, b: [x, y] }); return; }
    if (a.soort === 'nieuw') { const [x, y] = kleef(p); setSleep({ t: 'kader', a: a.a, b: [x, y] }); return; }
    if (a.soort === 'lasso') { setSleep({ t: 'lasso', a: a.a, b: p }); return; }
    const dx = p[0] - a.p0[0]; const dy = p[1] - a.p0[1];
    if (a.soort === 'schuif') {
      // Kleef met de linker-, midden- of rechterkant van het kader.
      const k = a.k; let nx = k.x + dx; let ny = k.y + dy; const tol = 8 * perPx();
      const xs = [0, c.W / 2, c.W]; const ys = [0, c.H / 2, c.H];
      for (const it2 of c.items) { if (a.ids.includes(it2.id)) continue; const k2 = kaderVan(it2); xs.push(k2.x, k2.x + k2.w / 2, k2.x + k2.w); ys.push(k2.y, k2.y + k2.h / 2, k2.y + k2.h); }
      const pas = (v, w, l) => { for (const off of [0, w / 2, w]) for (const t of l) if (Math.abs(v + off - t) <= tol) return t - off; return opCm(v); };
      nx = pas(nx, k.w, xs); ny = pas(ny, k.h, ys);
      const sx = nx - k.x; const sy = ny - k.y;
      setC({ ...a.basis, items: a.basis.items.map((x) => (a.ids.includes(x.id) ? { ...x, x: opCm(x.x + sx), y: opCm(x.y + sy) } : x)) });
      return;
    }
    if (a.soort === 'hendel') {
      if (a.o.soort === 'tekst') { const f = Math.max(0.1, (a.k.h + dy) / a.k.h); setC({ ...a.basis, items: a.basis.items.map((x) => (x.id === a.id ? { ...x, ch: opCm(Math.max(0.01, a.o.ch * f)) } : x)) }); return; }
      let w = Math.max(0.02, a.o.w + dx); let h = Math.max(0.02, a.o.h + dy);
      if (a.o.soort === 'picto' || e.shiftKey) { const s = Math.max(w, h); w = s; h = s; }
      const [ex, ey] = kleef([a.o.x + w, a.o.y + h], a.id);
      setC({ ...a.basis, items: a.basis.items.map((x) => (x.id === a.id ? { ...x, w: opCm(Math.max(0.02, (a.o.soort === 'picto' || e.shiftKey) ? w : ex - a.o.x)), h: opCm(Math.max(0.02, (a.o.soort === 'picto' || e.shiftKey) ? h : ey - a.o.y)) } : x)) });
    }
  };
  const omhoog = () => {
    const a = act.current; act.current = null; if (!a || a.soort === 'pan') return;
    if (a.soort === 'lasso') {
      const s = sleep; setSleep(null); if (!s) return;
      const x0 = Math.min(s.a[0], s.b[0]); const x1 = Math.max(s.a[0], s.b[0]); const y0 = Math.min(s.a[1], s.b[1]); const y1 = Math.max(s.a[1], s.b[1]);
      if (x1 - x0 < 2 * perPx() && y1 - y0 < 2 * perPx()) { if (!a.bij.length) setSel(null); return; }
      const raak = c.items.filter((it) => { const q = kaderVan(it); return q.x < x1 && q.x + q.w > x0 && q.y < y1 && q.y + q.h > y0; }).map((x) => x.id);
      kiesVeel([...new Set([...a.bij, ...raak])]); return;
    }
    if (a.soort === 'maat') { const s = sleep; setSleep(null); if (s && maatLengte(s) > 0.005) { const m = { id: nieuwId(), a: s.a, b: s.b }; zet({ ...c, maten: [...(c.maten || []), m] }); setSel(`m:${m.id}`); setToonMaten(true); } return; }
    if (a.soort === 'nieuw') {
      const s = sleep; setSleep(null); if (!s) return;
      let x = Math.min(s.a[0], s.b[0]); let y = Math.min(s.a[1], s.b[1]); let w = Math.abs(s.b[0] - s.a[0]); let h = Math.abs(s.b[1] - s.a[1]);
      if (w < 0.03 || h < 0.03) { const d = Math.min(c.W, c.H) * 0.35; w = tool === 'vlak' ? d * 1.6 : d; h = d; x = s.a[0]; y = s.a[1]; }
      if (tool === 'picto') { const z = Math.max(w, h); w = z; h = z; }
      const kleur = kleuren.find((k) => k !== (c.achtergrond || '').toUpperCase()) || '#101828';
      const n = { id: nieuwId(), soort: tool, x: opCm(x), y: opCm(y), w: opCm(w), h: opCm(h), kleur, ...(tool === 'pijl' ? { richting: 0 } : {}), ...(tool === 'picto' ? { naam: picto } : {}) };
      zet({ ...c, items: [...c.items, n] }); setSel(n.id); setTool('selecteer'); return;
    }
    if (a.basis !== c) { terugL.current = [...terugL.current.slice(-80), a.basis]; vooruitL.current = []; setGewijzigd(true); }
  };

  const zoomRond = (f, p = null) => setZicht((v) => {
    const z = Math.max(1, Math.min(40, v.z * f)); if (z === 1) return { z: 1, cx: null, cy: null };
    const cx0 = v.cx ?? c.W / 2; const cy0 = v.cy ?? c.H / 2; const q = p || [cx0, cy0];
    return { z, cx: q[0] + (cx0 - q[0]) * (v.z / z), cy: q[1] + (cy0 - q[1]) * (v.z / z) };
  });
  useEffect(() => {
    const s = svgRef.current; if (!s) return undefined;
    const w = (e) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) { zoomRond(Math.exp(-e.deltaY * 0.0025), punt(e)); return; }
      const m = perPx(); setZicht((v) => (v.z === 1 ? v : { ...v, cx: (v.cx ?? c.W / 2) + e.deltaX * m, cy: (v.cy ?? c.H / 2) + e.deltaY * m }));
    };
    s.addEventListener('wheel', w, { passive: false }); return () => s.removeEventListener('wheel', w);
  });
  const prims = useMemo(() => primitieven(c), [c]);
  const pp = perPx(); const lijnW = Math.max(0.002, 1.5 * pp); const fs = 12 * pp;
  const b = c.bleed || 0;
  const k = item ? kaderVan(item) : null;
  const vb0 = [-b - marge, -b - marge, c.W + 2 * (b + marge), c.H + 2 * (b + marge)];
  const vbW = vb0[2] / zicht.z; const vbH = vb0[3] / zicht.z;
  const vcx = zicht.cx ?? c.W / 2; const vcy = zicht.cy ?? c.H / 2;
  const vb = zicht.z === 1 && zicht.cx == null ? vb0 : [vcx - vbW / 2, vcy - vbH / 2, vbW, vbH];
  const label = (x, y, s, kleur = '#DB2777') => <text x={x} y={y} fontSize={fs} fontFamily="IBM Plex Sans, sans-serif" fontWeight={600} fill={kleur} textAnchor="middle" stroke="#fff" strokeWidth={fs * 0.25} paintOrder="stroke">{s}</text>;
  const maatSvg = (m, aan, sleepNu = false) => {
    const d = maatLengte(m) || 1; const nx = -(m.b[1] - m.a[1]) / d; const ny = (m.b[0] - m.a[0]) / d; const t = 5 * pp;
    return (
      <g key={m.id || 'sleep'} onPointerDown={sleepNu || tool !== 'selecteer' ? undefined : (e) => { e.stopPropagation(); setSel(`m:${m.id}`); }} style={{ cursor: sleepNu ? undefined : 'pointer' }}>
        <line x1={m.a[0]} y1={m.a[1]} x2={m.b[0]} y2={m.b[1]} stroke="transparent" strokeWidth={10 * pp} />
        <line x1={m.a[0]} y1={m.a[1]} x2={m.b[0]} y2={m.b[1]} stroke={aan ? '#0B1220' : '#DB2777'} strokeWidth={lijnW} />
        <line x1={m.a[0] - nx * t} y1={m.a[1] - ny * t} x2={m.a[0] + nx * t} y2={m.a[1] + ny * t} stroke={aan ? '#0B1220' : '#DB2777'} strokeWidth={lijnW} />
        <line x1={m.b[0] - nx * t} y1={m.b[1] - ny * t} x2={m.b[0] + nx * t} y2={m.b[1] + ny * t} stroke={aan ? '#0B1220' : '#DB2777'} strokeWidth={lijnW} />
        {label((m.a[0] + m.b[0]) / 2 + nx * fs, (m.a[1] + m.b[1]) / 2 + ny * fs + fs * 0.35, `${cm(maatLengte(m))} cm`, aan ? '#0B1220' : '#DB2777')}
      </g>
    );
  };

  // ---------- Paneel ----------
  const kleurKnoppen = (waarde, onKies) => (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      {kleuren.map((kl) => <button key={kl} type="button" aria-label={kl} title={kl} aria-pressed={String(waarde || '').toUpperCase() === kl} onClick={() => onKies(kl)} style={{ width: 32, height: 32, background: kl, border: String(waarde || '').toUpperCase() === kl ? '3px solid #0B1220' : '1px solid #D0D5DD', cursor: 'pointer' }} />)}
      <label title="Andere kleur" style={{ width: 32, height: 32, border: '1px dashed #98A2B3', display: 'grid', placeItems: 'center', cursor: 'pointer', fontSize: 16, position: 'relative' }}>+<input type="color" value={/^#[0-9a-f]{6}$/i.test(waarde || '') ? waarde : '#000000'} onChange={(e) => onKies(e.target.value.toUpperCase())} style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} /></label>
    </div>
  );
  const veld = (lbl, v, onZet, key2) => (
    <label className="fm-veld" key={key2 || lbl}>{lbl} (cm)
      <input className="fm-in" inputMode="decimal" defaultValue={cm(v)} key={`${sel}${lbl}${v}`} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
        onBlur={(e) => { const g = getal(e.target.value); if (g != null && Math.abs(g / 100 - v) > 0.0004) onZet(r4(g / 100)); }} />
    </label>
  );
  const rasterVelden = { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 };
  const sectie = { padding: '14px 18px', borderBottom: '1px solid #E4E7EC', display: 'flex', flexDirection: 'column', gap: 10 };
  const kopje = { fontSize: 12, fontWeight: 600, color: '#475467' };
  const zetKleuren = (l) => { setKleuren(l); onKleuren?.(l); };

  const paneel = () => {
    if (maat) return (
      <div style={sectie}>
        <b>Maatlijn · {cm(maatLengte(maat))} cm</b>
        <span className="fm-sub">Komt mee in de PDF, op een aparte pagina met maten (niet om te drukken).</span>
        <button type="button" className="fm-knop" onClick={weg}>Maatlijn weg</button>
      </div>
    );
    if (veel) return (<>
      <div style={sectie}>
        <b style={{ fontSize: 15 }}>{groep.length} gekozen</b>
        <span className="fm-sub">Shift + klik = erbij of eraf · sleep een kader over het doek · Ctrl A = alles</span>
        <div style={kopje}>Uitlijnen</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
          {[['x', 0, 'Links'], ['x', 1, 'Midden'], ['x', 2, 'Rechts'], ['y', 0, 'Boven'], ['y', 1, 'Midden'], ['y', 2, 'Onder']].map(([as, w, n]) => <button key={`${as}${w}`} type="button" className="fm-knop klein" title={as === 'x' ? `Horizontaal: ${n.toLowerCase()}` : `Verticaal: ${n.toLowerCase()}`} onClick={() => lijnUit(as, w)}>{n}</button>)}
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" className="fm-knop klein" onClick={() => { const G = kaderGroep(); schuifGroep(c.W / 2 - (G.x + G.w / 2), 0); }}>Samen horizontaal centreren</button>
          <button type="button" className="fm-knop klein" onClick={() => { const G = kaderGroep(); schuifGroep(0, c.H / 2 - (G.y + G.h / 2)); }}>Samen verticaal centreren</button>
        </div>
        <div style={kopje}>Kleur</div>
        {kleurKnoppen(groep.every((g) => g.kleur === item.kleur) ? item.kleur : null, (kl) => zet({ ...c, items: c.items.map((x) => (inGroep.has(x.id) ? { ...x, kleur: kl } : x)) }))}
      </div>
      <div style={{ ...sectie, flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <button type="button" className="fm-knop klein" onClick={() => kopieer()} title="Ctrl C">Kopiëren</button>
        <button type="button" className="fm-knop klein" onClick={dupliceer} title="Ctrl D">Dupliceren</button>
        <button type="button" className="fm-knop klein" onClick={() => volgorde(true)}>Vooraan</button>
        <button type="button" className="fm-knop klein" onClick={() => volgorde(false)}>Achteraan</button>
        <button type="button" className="fm-knop klein" style={{ color: '#B4123A' }} onClick={weg}>Weg</button>
      </div>
    </>);
    if (item) {
      const t = item.soort;
      const afst = { links: k.x, boven: k.y, rechts: c.W - (k.x + k.w), onder: c.H - (k.y + k.h) };
      const schuifNaar = (dx, dy) => zetItem(item.id, { x: opCm(item.x + dx), y: opCm(item.y + dy) });
      return (<>
        <div style={sectie}>
          <b style={{ fontSize: 15 }}>{{ vlak: 'Vlak', tekst: 'Tekst', pijl: 'Pijl', picto: `Picto · ${PICTOS.find((p) => p.k === item.naam)?.naam || ''}` }[t]}</b>
          {t === 'tekst' && <>
            <label className="fm-veld">Inhoud<textarea className="fm-in" rows={2} value={item.tekst} onChange={(e) => zetItem(item.id, { tekst: e.target.value }, false)} onBlur={() => setGewijzigd(true)} style={{ fontFamily: 'inherit', resize: 'vertical' }} /></label>
            <div style={kopje}>Letter</div>
            <Chips label="Letter" onWissel={(kk) => zetItem(item.id, { letter: kk })} opties={LETTERS.map((l) => ({ k: l.k, naam: l.naam, aan: (item.letter || 'titel') === l.k }))} />
            <div className="fm-segment" role="group" aria-label="Uitlijnen">
              {[['links', 'Links'], ['midden', 'Midden'], ['rechts', 'Rechts']].map(([kk, n]) => <button key={kk} type="button" className={(item.uitlijn || 'links') === kk ? 'aan' : ''} onClick={() => { const nk = { ...item, uitlijn: kk }; const k0 = kaderVan(item); const k1 = kaderVan(nk); zetItem(item.id, { uitlijn: kk, x: opCm(item.x + (k0.x - k1.x)) }); }}>{n}</button>)}
            </div>
            {veld('Hoogte hoofdletter', item.ch || letterOp(item.letter).ch, (v) => zetItem(item.id, { ch: Math.max(0.005, v) }))}
            <span className="fm-sub">Leesbaar tot ± {leesAfstand(item.ch || letterOp(item.letter).ch)} m</span>
          </>}
          {t === 'pijl' && <>
            <div style={kopje}>Vorm</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
              {[['recht', 'Recht', 'M2 9 H14 M9 4 L14 9 L9 14'], ['knikL', 'Bocht van links', 'M2 14 H12 V4 M9 7 L12 3 L15 7'], ['knikR', 'Bocht van rechts', 'M16 14 H6 V4 M3 7 L6 3 L9 7']].map(([k, n, d]) => { const aan = (item.vorm || 'recht') === k; return <button key={k} type="button" title={n} aria-label={n} className={`fm-chipknop${aan ? ' aan' : ''}`} aria-pressed={aan} onClick={() => { const knik = k !== 'recht'; const was = (item.vorm || 'recht') !== 'recht'; zetItem(item.id, { vorm: k === 'recht' ? undefined : k, ...(knik && !was ? { richting: 270 } : !knik && was ? { richting: 0 } : {}) }); }}><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="2" /></svg></button>; })}
            </div>
            <div style={kopje}>Richting</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6 }}>
              {RICHTINGEN.map(([g, s]) => <button key={g} type="button" className={`fm-chipknop${(Number(item.richting) || 0) === g ? ' aan' : ''}`} aria-pressed={(Number(item.richting) || 0) === g} onClick={() => zetItem(item.id, { richting: g })} style={{ fontSize: 18 }}>{s}</button>)}
            </div>
          </>}
          {t === 'picto' && <>
            <div style={kopje}>Picto</div>
            <Chips label="Picto" onWissel={(kk) => zetItem(item.id, { naam: kk })} opties={PICTOS.map((p) => ({ k: p.k, naam: p.naam, aan: item.naam === p.k }))} />
          </>}
          <div style={kopje}>Kleur</div>
          {kleurKnoppen(item.kleur, (kl) => zetItem(item.id, { kleur: kl }))}
        </div>
        <div style={sectie}>
          <div style={kopje}>Plaats en maat<Info>Afstand tot de rand van het netto doek (zonder bleed). Typ een maat om het element te verplaatsen. Pijltjestoetsen: 1 cm, met Shift 10 cm.</Info></div>
          <div style={rasterVelden}>
            {veld('Links', afst.links, (v) => schuifNaar(v - afst.links, 0))}
            {veld('Rechts', afst.rechts, (v) => schuifNaar(afst.rechts - v, 0))}
            {veld('Boven', afst.boven, (v) => schuifNaar(0, v - afst.boven))}
            {veld('Onder', afst.onder, (v) => schuifNaar(0, afst.onder - v))}
            {t !== 'tekst' && veld('Breedte', item.w, (v) => zetItem(item.id, t === 'picto' ? { w: v, h: v } : { w: Math.max(0.01, v) }))}
            {t !== 'tekst' && veld('Hoogte', item.h, (v) => zetItem(item.id, t === 'picto' ? { w: v, h: v } : { h: Math.max(0.01, v) }))}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="fm-knop klein" onClick={() => schuifNaar(c.W / 2 - (k.x + k.w / 2), 0)}>Horizontaal centreren</button>
            <button type="button" className="fm-knop klein" onClick={() => schuifNaar(0, c.H / 2 - (k.y + k.h / 2))}>Verticaal centreren</button>
          </div>
        </div>
        <div style={{ ...sectie, flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <button type="button" className="fm-knop klein" onClick={() => kopieer()} title="Ctrl C">Kopiëren</button>
          <button type="button" className="fm-knop klein" onClick={dupliceer} title="Ctrl D">Dupliceren</button>
          <button type="button" className="fm-knop klein" onClick={() => volgorde(true)}>Vooraan</button>
          <button type="button" className="fm-knop klein" onClick={() => volgorde(false)}>Achteraan</button>
          <button type="button" className="fm-knop klein" style={{ color: '#B4123A' }} onClick={weg}>Weg</button>
        </div>
      </>);
    }
    return (<>
      <div style={sectie}>
        <b style={{ fontSize: 15 }}>Doek · {afmetingTekst(c.W, c.H)}</b>
        <div style={kopje}>Achtergrond</div>
        {kleurKnoppen(c.achtergrond, (kl) => zet({ ...c, achtergrond: kl }))}
        <div style={rasterVelden}>
          {veld('Breedte', c.W, (v) => zet(schaalConcept(c, Math.max(0.1, v), c.H, meeSchalen)))}
          {veld('Hoogte', c.H, (v) => zet(schaalConcept(c, c.W, Math.max(0.1, v), meeSchalen)))}
          {veld('Bleed', c.bleed || 0, (v) => zet({ ...c, bleed: Math.max(0, Math.min(0.2, v)) }))}
        </div>
        <button type="button" role="switch" aria-checked={meeSchalen} className="fm-schakel" onClick={() => setMeeSchalen(!meeSchalen)}><span className="tekst">Inhoud mee schalen<small>Bij een andere maat schuift en schaalt alles mee</small></span><span className="pil" aria-hidden="true"><span className="bol" /></span></button>
        {doelMaat && (Math.abs(doelMaat.W - c.W) > 0.005 || Math.abs(doelMaat.H - c.H) > 0.005) && (
          <button type="button" className="fm-knop" onClick={() => zet(schaalConcept(c, doelMaat.W, doelMaat.H, meeSchalen))}>Maat van het gekozen doek overnemen · {afmetingTekst(doelMaat.W, doelMaat.H)}</button>
        )}
      </div>
      {klembord('conceptitem') && <div style={sectie}><button type="button" className="fm-knop" onClick={plak} title="Ctrl V">Plakken</button></div>}
      {tool === 'picto' && <div style={sectie}><div style={kopje}>Welke picto</div><Chips label="Picto" onWissel={(kk) => setPicto(kk)} opties={PICTOS.map((p) => ({ k: p.k, naam: p.naam, aan: picto === p.k }))} /><span className="fm-sub">Sleep op het doek, of klik voor een standaardmaat.</span></div>}
      <div style={sectie}>
        <div style={kopje}>Sjablonen<Info>Een beginopzet in de kleuren van het event. Wat er al op het doek staat, wordt vervangen.</Info></div>
        {[['richting', 'Richting · pijl + bestemming'], ['zone', 'Zone · kleurvlak + letter'], ['verboden', 'Verboden toegang · picto + tekst']].map(([kk, n]) => (
          <button key={kk} type="button" className="fm-knop" style={{ justifyContent: 'flex-start' }} onClick={() => { if (c.items.length && !window.confirm('Wat er op het doek staat, vervangen door dit sjabloon?')) return; zet({ ...c, ...sjabloon(kk, c, kleuren) }); setSel(null); }}>{n}</button>
        ))}
      </div>
      <div style={sectie}>
        <div style={kopje}>Kleuren van het event<Info>Deze kleuren gelden voor alle concepten van dit event. Klik op een kleur om ze weg te halen.</Info></div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {kleuren.map((kl) => <button key={kl} type="button" title={`${kl} weghalen`} aria-label={`${kl} weghalen`} onClick={() => zetKleuren(kleuren.filter((x) => x !== kl))} style={{ width: 32, height: 32, background: kl, border: '1px solid #D0D5DD', cursor: 'pointer' }} />)}
          <label title="Kleur toevoegen" style={{ width: 32, height: 32, border: '1px dashed #98A2B3', display: 'grid', placeItems: 'center', cursor: 'pointer', fontSize: 16, position: 'relative' }}>+<input type="color" onChange={(e) => { const kl = e.target.value.toUpperCase(); if (!kleuren.includes(kl)) zetKleuren([...kleuren, kl]); }} style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} /></label>
        </div>
      </div>
      <div style={sectie}>
        <div style={kopje}>Maten · {(c.maten || []).length}</div>
        <button type="button" role="switch" aria-checked={toonMaten} className="fm-schakel" onClick={() => setToonMaten(!toonMaten)}><span className="tekst">Maatlijnen tonen</span><span className="pil" aria-hidden="true"><span className="bol" /></span></button>
        <span className="fm-sub">Meten (M): sleep van punt tot punt; de lijn kleeft aan randen en middens. Shift houdt ze recht.</span>
      </div>
    </>);
  };

  const kopKnop = { height: 34, padding: '0 14px', border: '1px solid #475467', background: '#1D2939', color: '#fff', font: 'inherit', fontSize: 13, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', boxSizing: 'border-box' };
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="fm" data-concept-ontwerper="" style={{ position: 'fixed', inset: 0, zIndex: 3000, background: '#F4F5F7', display: 'flex', flexDirection: 'column', color: '#101828' }}>
      <div style={{ height: 56, background: '#0B1220', color: '#fff', display: 'flex', alignItems: 'center', gap: 8, padding: '0 16px', flexShrink: 0 }}>
        <b style={{ fontSize: 15 }}>{titel}</b>
        {metNaam && <input aria-label="Naam" value={naam} onChange={(e) => { setNaam(e.target.value); setGewijzigd(true); }} placeholder="Naam van het concept" style={{ height: 34, boxSizing: 'border-box', minWidth: 260, border: '1px solid #475467', background: '#1D2939', color: '#fff', padding: '0 10px', font: 'inherit', fontSize: 14 }} />}
        <span style={{ fontSize: 13, color: '#C7CDD6' }}>{afmetingTekst(c.W, c.H)} · bleed {cm(c.bleed || 0)} cm</span>
        <span style={{ flex: 1 }} />
        {onAutoBewaar && gewijzigd && <span aria-live="polite" style={{ fontSize: 12, color: auto === 'fout' ? '#FDA29B' : '#C7CDD6' }}>{auto === 'bezig' ? 'Bewaren…' : auto === 'fout' ? 'Niet bewaard' : auto === 'ok' && !nogTeBewaren ? 'Bewaard' : ''}</span>}
        <select aria-label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setGewijzigd(true); }} style={{ ...kopKnop, padding: '0 8px', minWidth: 170 }}>
          {STATUSSEN.map(([kk, n]) => <option key={kk} value={kk}>{n}</option>)}
        </select>
        {onKopie && <button type="button" style={kopKnop} title="Bewaar wat je ziet als een nieuw doek en werk verder in die kopie; het origineel blijft zoals het bewaard was" onClick={async () => { setAuto('bezig'); try { const n = await onKopie({ concept: c, naam: naam.trim() }); if (n) { setNaam(n); setGewijzigd(false); setAuto('ok'); } } catch { setAuto('fout'); } }}>Als kopie verder</button>}
        <button type="button" style={{ ...kopKnop, opacity: terugL.current.length ? 1 : 0.45 }} onClick={terug} disabled={!terugL.current.length} title="Ongedaan maken (Ctrl Z)">Ongedaan maken</button>
        <button type="button" style={kopKnop} onClick={() => {
          if (onAutoBewaar) { if (gewijzigd) onBewaar({ concept: c, naam: naam.trim(), status }); else onSluit(); return; } // bestaand concept: sluiten = bewaren met een nieuw voorbeeldbeeld
          if (gewijzigd && !window.confirm('Sluiten zonder te bewaren?')) return; if (kladSleutel) try { localStorage.removeItem(kladSleutel); } catch {} onSluit();
        }}>{onAutoBewaar ? 'Sluiten' : 'Annuleren'}</button>
        <button type="button" style={{ ...kopKnop, background: '#fff', color: '#0B1220', borderColor: '#fff', opacity: bezig || (metNaam && !naam.trim()) ? 0.5 : 1 }} disabled={!!bezig || (metNaam && !naam.trim())} onClick={() => onBewaar({ concept: c, naam: naam.trim(), status })}>{bezig || 'Bewaren'}</button>
      </div>
      {fout && <div className="fm-melding fout" style={{ margin: 8 }}>{fout}</div>}
      <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
        <div role="toolbar" aria-label="Gereedschap" style={{ width: 60, background: '#0B1220', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, paddingTop: 10, flexShrink: 0 }}>
          {GEREEDSCHAP.map(([kk, n, ic]) => <button key={kk} type="button" title={n} aria-label={n} aria-pressed={tool === kk} onClick={() => setTool(kk)} style={{ width: 44, height: 44, border: 0, background: tool === kk ? '#fff' : 'transparent', color: tool === kk ? '#0B1220' : '#C7CDD6', display: 'grid', placeItems: 'center', cursor: 'pointer' }}>{ic}</button>)}
        </div>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', padding: 16, position: 'relative' }}>
          <div role="group" aria-label="Zoom" style={{ position: 'absolute', right: 16, bottom: 16, display: 'flex', background: '#fff', border: '1px solid #D0D5DD', zIndex: 2 }}>
            <button type="button" aria-label="Uitzoomen (−)" title="Uitzoomen (−)" onClick={() => zoomRond(1 / 1.4)} style={{ width: 36, height: 34, border: 0, background: '#fff', fontSize: 18, cursor: 'pointer' }}>−</button>
            <button type="button" title="Passend (0)" onClick={() => setZicht({ z: 1, cx: null, cy: null })} style={{ minWidth: 64, height: 34, border: 0, borderLeft: '1px solid #E4E7EC', borderRight: '1px solid #E4E7EC', background: '#fff', font: 'inherit', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>{zicht.z === 1 ? 'Passend' : `${Math.round(zicht.z * 100)}%`}</button>
            <button type="button" aria-label="Inzoomen (+)" title="Inzoomen (+)" onClick={() => zoomRond(1.4)} style={{ width: 36, height: 34, border: 0, background: '#fff', fontSize: 18, cursor: 'pointer' }}>+</button>
          </div>
          <svg ref={svgRef} viewBox={vb.join(' ')} preserveAspectRatio="xMidYMid meet" style={{ width: '100%', height: '100%', touchAction: 'none', cursor: act.current?.soort === 'pan' ? 'grabbing' : tool === 'selecteer' ? 'default' : 'crosshair', userSelect: 'none', overflow: 'hidden' }}
            onPointerDown={(e) => omlaag(e)} onPointerMove={beweeg} onPointerUp={omhoog} onPointerCancel={omhoog}>
            <rect x={-b} y={-b} width={c.W + 2 * b} height={c.H + 2 * b} fill="#fff" />
            {prims.map((p, i) => <PrimSvg key={i} p={p} />)}
            {/* bleed (gestreept) en netto rand */}
            {b > 0 && <path d={`M${-b},${-b} H${c.W + b} V${c.H + b} H${-b} Z M0,0 V${c.H} H${c.W} V0 Z`} fill="#ffffff" fillOpacity={0.45} fillRule="evenodd" pointerEvents="none" />}
            <rect x={0} y={0} width={c.W} height={c.H} fill="none" stroke="#475467" strokeWidth={lijnW} strokeDasharray={`${4 * pp} ${3 * pp}`} pointerEvents="none" />
            {label(c.W / 2, -b - fs * 0.9, `${cm(c.W)} cm`, '#475467')}
            {/* klikvlakken */}
            {tool === 'selecteer' && c.items.map((it) => { const kk = kaderVan(it); return <rect key={`h${it.id}`} x={kk.x} y={kk.y} width={kk.w} height={kk.h} fill="transparent" style={{ cursor: 'move' }} onPointerDown={(e) => omlaag(e, it)} />; })}
            {veel && groep.map((g) => { const q = kaderVan(g); return <rect key={`g${g.id}`} x={q.x} y={q.y} width={q.w} height={q.h} fill="none" stroke="#2E90FA" strokeWidth={lijnW * 1.3} pointerEvents="none" />; })}
            {veel && (() => { const G = kaderGroep(); return <rect x={G.x} y={G.y} width={G.w} height={G.h} fill="none" stroke="#2E90FA" strokeWidth={lijnW} strokeDasharray={`${4 * pp} ${3 * pp}`} pointerEvents="none" />; })()}
            {sleep?.t === 'lasso' && <rect x={Math.min(sleep.a[0], sleep.b[0])} y={Math.min(sleep.a[1], sleep.b[1])} width={Math.abs(sleep.b[0] - sleep.a[0])} height={Math.abs(sleep.b[1] - sleep.a[1])} fill="#2E90FA" fillOpacity={0.08} stroke="#2E90FA" strokeWidth={lijnW} strokeDasharray={`${3 * pp} ${2 * pp}`} pointerEvents="none" />}
            {k && !veel && <>
              <rect x={k.x} y={k.y} width={k.w} height={k.h} fill="none" stroke="#2E90FA" strokeWidth={lijnW * 1.3} pointerEvents="none" />
              {/* afstand tot de randen */}
              {[[k.x, k.y + k.h / 2, 0, k.y + k.h / 2, k.x], [k.x + k.w, k.y + k.h / 2, c.W, k.y + k.h / 2, c.W - k.x - k.w], [k.x + k.w / 2, k.y, k.x + k.w / 2, 0, k.y], [k.x + k.w / 2, k.y + k.h, k.x + k.w / 2, c.H, c.H - k.y - k.h]].map(([x1, y1, x2, y2, d], i) => (Math.abs(d) > 0.004 ? <g key={i} pointerEvents="none"><line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#2E90FA" strokeWidth={lijnW} strokeDasharray={`${3 * pp} ${2 * pp}`} />{label((x1 + x2) / 2, (y1 + y2) / 2 - fs * 0.3, cm(d), '#175CD3')}</g> : null))}
              {tool === 'selecteer' && <rect x={k.x + k.w - 5 * pp} y={k.y + k.h - 5 * pp} width={10 * pp} height={10 * pp} fill="#fff" stroke="#2E90FA" strokeWidth={lijnW} style={{ cursor: 'nwse-resize' }} onPointerDown={(e) => omlaag(e, item, true)} />}
            </>}
            {toonMaten && (c.maten || []).map((m) => maatSvg(m, sel === `m:${m.id}`))}
            {sleep?.t === 'maat' && maatSvg(sleep, false, true)}
            {sleep?.t === 'kader' && <rect x={Math.min(sleep.a[0], sleep.b[0])} y={Math.min(sleep.a[1], sleep.b[1])} width={Math.abs(sleep.b[0] - sleep.a[0])} height={Math.abs(sleep.b[1] - sleep.a[1])} fill="#2E90FA" fillOpacity={0.12} stroke="#2E90FA" strokeWidth={lijnW} pointerEvents="none" />}
          </svg>
        </div>
        <div style={{ width: 340, background: '#fff', borderLeft: '1px solid #E4E7EC', overflowY: 'auto', flexShrink: 0 }}>{paneel()}</div>
      </div>
    </div>,
    document.body,
  );
}

// Lettergrootte helper voor anderen (bv. lijsten).
export { lettergrootte };
