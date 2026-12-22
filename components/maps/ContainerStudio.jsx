'use client';

import { Icoon } from './iconen';
// Containerbouwer: units naast, achter en op elkaar, schakelunits en buitentrappen. Elke unit blijft een item op het plan.
import Blok from './blok';
import { Rij, Schakelaar, DraaiVeld } from './paneelstijl';
import Info from './info';
import { DoekTegels } from './doekkiezer';
import { Documenten, Meer, EenheidKeuze, useEenheid, maat } from './bouwerkop';
import { zetKlembord, klembord } from './klembord';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import dynamic from 'next/dynamic';
import TerugKnop from './TerugKnop';
import { useBouwerSchild, schildProps } from './bouwerschild';
import { webglKan } from './StellingStudio';
import { StellingPlannen } from './stellingplannen';
import GevelBeheer from './GevelBeheer';
import { schakelGedraaid, veelhoekAfstand, veelhoekenOverlap } from './containerbouw';
import ContainerPlan2D from './ContainerPlan2D';
import { publiekeUrl } from './db';
import { gevelVan, gevelBotst, gevelZijdeLengte, gevelBreedte, GEVEL_SOORTEN } from './containerbouw';
import { unitGroep, unitAssen, isUnitEl, isTrapEl, isAutoEl, schakelPlan, schakelElement, containerMeldingen, plekNaast, plekTrap, containerTelling, containerPrims, dakDekking, stapelMax, plekBijSlepen, unitStijl, openZijden, schakelVan, gevelLijn } from './containerbouw';

const DrieGL = dynamic(() => import('./TentDrieGL'), { ssr: false, loading: () => <div className="fm-wz fm-sub" style={{ display: 'grid', placeItems: 'center' }}>3D laden…</div> });
const getal = (v) => Number(v).toLocaleString('nl-BE', { maximumFractionDigits: 2 });
const ZIJDEN = [['L', 'Links'], ['R', 'Rechts'], ['V', 'Voor'], ['A', 'Achter'], ['O', 'Erop']];

// Bovenaanzicht van een unit voor de lijst: kader in de kleur van de leverancier, open zijden gestippeld, deuren en ramen.
export function UnitDuim({ el, w = 76, h = 52 }) {
  const L = Number(el?.breedte_m) || 3; const B = Number(el?.diepte_m) || 6; const st = unitStijl(el);
  const s = Math.min((w - 8) / L, (h - 8) / B); const ox = (w - L * s) / 2; const oy = (h - B * s) / 2;
  const X = (x) => ox + x * s; const Y = (y) => oy + (B - y) * s;
  if (isTrapEl(el)) {
    const n = 9; return (
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
        <rect x={X(0)} y={Y(B)} width={L * s} height={B * s} fill="#E5E7EB" stroke="#9CA3AF" />
        {Array.from({ length: n }, (_, k) => <line key={k} x1={X((L * 0.75 * (k + 1)) / (n + 1))} y1={Y(B)} x2={X((L * 0.75 * (k + 1)) / (n + 1))} y2={Y(0)} stroke="#9CA3AF" />)}
        <rect x={X(L * 0.75)} y={Y(B)} width={L * 0.25 * s} height={B * s} fill="#D1D5DB" stroke="#9CA3AF" />
      </svg>
    );
  }
  const open = new Set(openZijden(schakelVan(el)?.rol));
  const zij = { V: [[0, 0], [L, 0]], R: [[L, 0], [L, B]], A: [[L, B], [0, B]], L: [[0, B], [0, 0]] };
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <rect x={X(0)} y={Y(B)} width={L * s} height={B * s} fill={st.paneel} />
      {Object.entries(zij).map(([z, [p, q]]) => <line key={z} x1={X(p[0])} y1={Y(p[1])} x2={X(q[0])} y2={Y(q[1])} stroke={st.kader} strokeWidth={open.has(z) ? 1.2 : 2.6} strokeDasharray={open.has(z) ? '3 2' : undefined} />)}
      {(el?.eigenschappen?.gevel || []).map((o, k) => { const { a, e } = gevelLijn(o, L, B); const raam = o.soort === 'raam'; return <line key={k} x1={X(a[0])} y1={Y(a[1])} x2={X(e[0])} y2={Y(e[1])} stroke={raam ? '#60A5FA' : '#B45309'} strokeWidth={raam ? 3 : 4} />; })}
    </svg>
  );
}
const kortNaam = (e) => { const c = /\(([^)]*\d[^)]*)\)\s*$/.exec(e?.naam || ''); return c ? c[1].replace(/^Warsco /, '') : e?.naam; };
const maatTekst = (e, eenheid = 'm') => `${maat(Number(e.breedte_m) < Number(e.diepte_m) ? e.diepte_m : e.breedte_m, eenheid, true)} × ${maat(Math.min(Number(e.breedte_m), Number(e.diepte_m)), eenheid)}`;

const KIJK_C = { vrij: [32, 24], voor: [0, 6], achter: [180, 6], links: [-90, 6], rechts: [90, 6] };
export default function ContainerStudio({ it, el, items = [], elementen = [], elementenMap = new Map(), schrijven, onActie, onSluit }) {
  useBouwerSchild();
  const [gl, setGl] = useState(false); useEffect(() => { setGl(webglKan()); }, []);
  // Vast assenstelsel vanaf het openen: draai je de unit waarop de bouwer opende, dan draait de rest niet mee.
  const [kader0] = useState(() => (it.parameters?.midden ? { midden: it.parameters.midden, rot: Number(it.parameters.rot) || 0, breedte: it.parameters.breedte, diepte: it.parameters.diepte } : null));
  const [extra, setExtra] = useState([]); // units die in de bouwer geplaatst zijn
  const groep = useMemo(() => unitGroep(it, el, items, elementenMap, kader0, extra), [it, el, items, elementenMap, kader0, extra]);
  const [sel, setSel] = useState(it.id);
  const [gevelSel, setGevelSel] = useState(null); // gekozen deur of raam van de gekozen unit
  useEffect(() => { setGevelSel(null); }, [sel]);
  const [zicht, setZicht] = useState('plan'); // plan (2D, bouwen) of 3d (bekijken)
  const eenheid = useEenheid();
  const [ontw, setOntw] = useState(''); // Branding zoals de stelling: ontwerp kiezen, daarna een wand klikken in 3D
  const [kijk, setKijk] = useState('vrij'); // kijkhoek in 3D, zelfde knoppen als de andere bouwers
  const [stap, setStap0] = useState('bouwen'); // Bouwen, Branding, Nakijken: zoals de andere bouwers
  const [verd, setVerd] = useState(0);
  const [okMeld, setOkMeld] = useState(''); useEffect(() => { if (!okMeld) return undefined; const t = setTimeout(() => setOkMeld(''), 2600); return () => clearTimeout(t); }, [okMeld]);
  const [melding, setMelding] = useState(''); useEffect(() => { if (!melding) return undefined; const t = setTimeout(() => setMelding(''), 4000); return () => clearTimeout(t); }, [melding]);
  const g = groep.find((x) => x.it.id === sel) || groep[0];
  const units = useMemo(() => elementen.filter((e) => e.actief !== false && !e.plan_id && (isUnitEl(e) || isTrapEl(e) || isAutoEl(e))).sort((a, b) => String(a.leverancier || '').localeCompare(String(b.leverancier || ''), 'nl') || Number(isTrapEl(a)) - Number(isTrapEl(b)) || a.naam.localeCompare(b.naam, 'nl')), [elementen]);
  const [nieuw, setNieuw] = useState(el?.id || ''); const [zoekU, setZoekU] = useState('');
  const elNieuw = units.find((e) => e.id === nieuw) || null;
  const A = kader0 ? unitAssen({ parameters: kader0 }) : unitAssen(it);

  // Schakelunits: het juiste type (eind of midden) volgt uit de buren.
  const plan = useMemo(() => schakelPlan(groep), [groep]);
  useEffect(() => {
    if (!schrijven || !onActie) return;
    for (const p of plan) {
      const e2 = schakelElement(elementen, p.fam, p.rol); if (e2) { onActie('unit-wijzig', { _it: p.id, el: e2.id }); continue; }
      // Geen eigen type voor die kant: dezelfde eindunit, een halve draai.
      const e3 = schakelGedraaid(elementen, p.fam, p.rol); const o = groep.find((x) => x.it.id === p.id);
      if (e3 && o) onActie('unit-wijzig', { _it: p.id, el: e3.id, rot: ((Number(o.it.parameters?.rot) || 0) + 180) % 360 });
    }
  }, [JSON.stringify(plan)]); // eslint-disable-line react-hooks/exhaustive-deps

  // Na het plaatsen: de nieuwe unit kiezen, zodat je meteen verder bouwt.
  const [wacht, setWacht] = useState(null);
  useEffect(() => {
    if (!wacht) return;
    // Op midden (en verdieping): eerst in de opstelling, anders in alle items (los geplaatst in het plan).
    const zelfde = (m) => wacht.midden && m && Math.abs(m[0] - wacht.midden[0]) < 2e-7 && Math.abs(m[1] - wacht.midden[1]) < 2e-7;
    const n = groep.find((o) => o.v === wacht.v && (wacht.midden ? zelfde(o.it.parameters?.midden) : Math.abs(o.x0 - wacht.x0) < 0.05 && Math.abs(o.y0 - wacht.y0) < 0.05));
    if (n) { setSel(n.it.id); setWacht(null); return; }
    const x = wacht.midden && items.find((y) => zelfde(y.parameters?.midden));
    if (x) { setExtra((l) => (l.includes(x.id) ? l : [...l, x.id])); }
  }, [groep, wacht, items]);
  const midden = (p) => A.naarGeo([p.x0 + p.L / 2, p.y0 + p.B / 2]);
  const plaats = (e2, p, q = 0, mee = null) => {
    if (p?.schuin) { setWacht({ midden: p.schuin.midden, v: p.v }); onActie('unit-plaats', { el: e2.id, midden: p.schuin.midden, breedte: Number(e2.breedte_m), diepte: Number(e2.diepte_m), rot: p.schuin.rot, verdieping: p.v, mee }); return; }
    if (!A || !e2 || !p) return; if (!isTrapEl(e2)) setWacht(p);
    onActie('unit-plaats', { el: e2.id, midden: midden(p), breedte: Number(e2.breedte_m), diepte: Number(e2.diepte_m), rot: (A.rot + q) % 360, verdieping: p.v, mee });
  };
  const vrij = (p) => {
    // Naast een schuine unit: de echte omtrek (iets kleiner) mag geen andere unit overlappen.
    if (p?.ring) return !groep.some((o) => o.v === p.v && o.hk && o.it.id !== p.naast && veelhoekAfstand(p.ring, o.hk) === 0);
    return !groep.some((o) => o.v === p.v && Math.min(o.x1, p.x0 + p.L) - Math.max(o.x0, p.x0) > 0.1 && Math.min(o.y1, p.y0 + p.B) - Math.max(o.y0, p.y0) > 0.1);
  };
  // Naast of op een schuine unit: in het eigen kader van die unit, met dezelfde hoek.
  // Een unit uit de lijst in het 3D-beeld slepen: ze kleeft tegen een unit of komt op een dak (zelfde regels als de knoppen Links, Rechts, Erop).
  const sleepIn3D = (fase, grond, hit) => {
    const e2 = lijstSleep.current; if (!e2) return;
    if (fase === 'weg' || !grond) { setSleep(null); return; }
    const s1 = met({ el: e2, q: sleepRef.current?.el === e2 ? sleepRef.current.q || 0 : 0 }, grond, hit);
    if (fase === 'over') { setSleep(s1); return; }
    setSleep(null);
    if (s1.p?.ok && vrij(s1.p)) plaats(e2, s1.p, s1.q); else setOkMeld(groep.length ? 'Sleep de unit tegen een andere unit of op een dak' : 'Zet de eerste unit in Boven');
  };
  // Een bestaande unit in het 3D-beeld verslepen: tegen een unit of op een dak, zelfde regels als slepen uit de lijst.
  // Niet voor trappen en wagens, niet voor schuin gedraaide units en niet als er nog iets op de unit staat (dat doe je in Boven).
  const versleepIn3D = (fase, data, grond, hit) => {
    if (!data?.unit) return; const gk = groep.find((x) => x.it.id === data.unit); if (!gk || gk.trap || gk.auto) return;
    const rel = ((((Number(gk.it.parameters?.rot) || 0) - A.rot) % 360) + 360) % 360; const q0 = (Math.round(rel / 90) * 90) % 360;
    const schuin = Math.abs(rel - Math.round(rel / 90) * 90) > 0.5;
    const erop = groep.some((o) => o.it.id !== gk.it.id && o.v === gk.v + 1 && Math.min(o.x1, gk.x1) - Math.max(o.x0, gk.x0) > 0.1 && Math.min(o.y1, gk.y1) - Math.max(o.y0, gk.y0) > 0.1);
    if (schuin || erop) { if (fase === 'los') { setSleep(null); setOkMeld(erop ? 'Er staat nog iets op deze unit: verplaats ze in Boven' : 'Schuin gedraaide unit: verplaats ze in Boven'); } return; }
    if (!grond) { if (fase === 'los') setSleep(null); return; }
    const s1 = met({ el: gk.el, id: gk.it.id, q: sleepRef.current?.id === gk.it.id ? sleepRef.current.q ?? q0 : q0 }, grond, hit);
    if (fase !== 'los') { setSleep(s1); setSel(gk.it.id); return; }
    setSleep(null); const pl = s1.p;
    const botst = !pl || groep.some((o) => o.it.id !== gk.it.id && o.v === pl.v && Math.min(o.x1, pl.x0 + pl.L) - Math.max(o.x0, pl.x0) > 0.1 && Math.min(o.y1, pl.y0 + pl.B) - Math.max(o.y0, pl.y0) > 0.1);
    if (!pl?.ok || pl.schuin || botst) { setOkMeld('Sleep de unit tegen een andere unit of op een dak'); return; }
    onActie('unit-wijzig', { _it: gk.it.id, midden: midden(pl), rot: (A.rot + (s1.q || 0)) % 360, verdieping: pl.v });
  };
  const plekNaastG = (g2, e2, z) => {
    if (!g2.vrij) return plekNaast(g2, e2, z);
    const p = plekNaast({ x0: 0, y0: 0, x1: g2.Lu, y1: g2.Bu, v: g2.v }, e2, z); if (!p) return null;
    const m = 0.08; const ring = [[p.x0 + m, p.y0 + m], [p.x0 + p.L - m, p.y0 + m], [p.x0 + p.L - m, p.y0 + p.B - m], [p.x0 + m, p.y0 + p.B - m]].map((q) => g2.T(q));
    return { ...p, ring, naast: z === 'O' ? g2.it.id : null, schuin: { midden: A.naarGeo(g2.T([p.x0 + p.L / 2, p.y0 + p.B / 2])), rot: Number(g2.it.parameters?.rot) || 0 } };
  };

  // Slepen in 3D: een unit verplaatsen, of een unit uit de lijst erin slepen. R = draaien tijdens het slepen.
  const [sleep, setSleep] = useState(null); // { id?, el, q, p }
  const sleepRef = useRef(null); sleepRef.current = sleep;
  const lijstSleep = useRef(null); // element dat uit de lijst gesleept wordt
  const alleen = groep.filter((x) => !x.trap && !x.auto).length <= 1;
  const met = (s0, grond, hit) => { const p = plekBijSlepen(groep, s0.el, s0.q, grond, hit, s0.id); if (p && p.soort === 'vrij' && !(alleen && s0.id)) p.ok = false; return { ...s0, q: p?.q ?? s0.q, p, grond, hit }; };
  // Weghalen, ook de unit waarop de bouwer geopend werd: de bouwer verhuist dan naar een andere unit; de laatste unit sluit de bouwer.
  const weg = (o) => {
    if (o.it.id !== it.id) { onActie('unit-weg', { _it: o.it.id }); setSel(it.id); return; }
    const ander = groep.find((x) => x.it.id !== it.id && !x.trap && !x.auto) || groep.find((x) => x.it.id !== it.id);
    if (!ander) { onSluit(); setTimeout(() => onActie('unit-weg', { _it: o.it.id }), 0); return; }
    onActie('unit-weg', { _it: o.it.id, anker: ander.it.id });
  };
  useEffect(() => {
    const h = (e) => { if (document.querySelector('[data-concept-ontwerper]')) return; // de doekontwerper ligt erboven
      if (/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName || '')) return;
      // Deuren en ramen van de gekozen unit kopiëren en op een andere unit plakken (Ctrl + C / Ctrl + V).
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && !String(window.getSelection?.() || '')) { const gk = groep.find((x) => x.it.id === sel); if (gk && !gk.trap && !gk.auto) { e.preventDefault(); zetKlembord({ soort: 'unit-gevel', gevel: gevelVan(gk).map((x) => ({ ...x })) }); setOkMeld('Deuren en ramen gekopieerd'); } return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') { const gk = groep.find((x) => x.it.id === sel); const k = klembord('unit-gevel'); if (k && schrijven && gk && !gk.trap && !gk.auto) { e.preventDefault(); onActie('unit-gevel', { _it: gk.it.id, gevel: k.gevel.map((x) => ({ ...x })) }); setGevelSel(null); setOkMeld('Geplakt'); } return; }
      // Ctrl + D: een kopie van de gekozen unit ernaast (eerste vrije kant: rechts, links, achter, voor), met dezelfde deuren, ramen en branding.
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        const gk = groep.find((x) => x.it.id === sel); if (!gk || gk.trap || gk.auto || !schrijven) return; e.preventDefault();
        const kant = ['R', 'L', 'A', 'V'].map((z) => plekNaastG(gk, gk.el, z)).find((p) => p && vrij(p));
        if (!kant) { setOkMeld('Geen vrije kant naast deze unit'); return; }
        const mee = {}; if (gk.it.velden?.gevel) mee.gevel = gk.it.velden.gevel; if (gk.it.velden?.branding) mee.branding = gk.it.velden.branding;
        plaats(gk.el, kant, 0, Object.keys(mee).length ? mee : null); setOkMeld('Kopie ernaast gezet'); return;
      }
      if ((e.key === 'r' || e.key === 'R') && schrijven) {
        e.preventDefault();
        const s0 = sleepRef.current; if (s0) { setSleep(met({ ...s0, q: (s0.q + 90) % 360 }, s0.grond, s0.hit)); return; }
        if (g) onActie('unit-wijzig', { _it: g.it.id, rot: ((Number(g.it.parameters?.rot) || 0) + 90) % 360 });
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && schrijven && g) {
        e.preventDefault();
        // Een gekozen deur of raam gaat eerst weg, niet de hele unit.
        if (gevelSel != null && !g.trap && !g.auto) { onActie('unit-gevel', { _it: g.it.id, gevel: gevelVan(g).filter((_, j) => j !== gevelSel) }); setGevelSel(null); return; }
        weg(g);
      }
      if (e.key === 'Escape' && gevelSel != null) setGevelSel(null);
    };
    // In de capture-fase: het schild van de bouwer houdt toetsen tegen zodra de focus op een knop in de bouwer staat.
    window.addEventListener('keydown', h, true); return () => window.removeEventListener('keydown', h, true);
  });

  // De opstelling als één geheel op het plan: alle aaneengesloten units in dezelfde groep.
  const groepSleutel = groep.map((x) => `${x.it.id}:${x.it.groep_id || ''}`).sort().join('|');
  useEffect(() => {
    if (!schrijven || groep.length < 2) return;
    const g0 = groep[0].it.groep_id;
    if (g0 && groep.every((x) => x.it.groep_id === g0)) return;
    onActie('unit-groep', { _it: it.id, ids: groep.map((x) => x.it.id) });
  }, [groepSleutel]); // eslint-disable-line react-hooks/exhaustive-deps
  const doeken = useMemo(() => [...elementenMap.values()].filter((x) => x.tekenwijze === 'doek' && x.actief !== false).sort((a, b) => a.naam.localeCompare(b.naam, 'nl')), [elementenMap]);
  const doekMap = useMemo(() => new Map(doeken.map((d) => [d.id, d])), [doeken]);
  const meldingen = useMemo(() => containerMeldingen(groep), [groep]);
  const telling = useMemo(() => containerTelling(groep), [groep]);
  const prims = useMemo(() => (gl ? containerPrims(groep, g?.it.id, { ...(sleep?.p ? { weg: sleep.id || null, spook: sleep.p } : {}), doekMap, url: publiekeUrl }) : null), [gl, groep, g?.it.id, sleep, doekMap]);
  const kw = telling.reduce((a, r) => a + r.kw, 0);
  const hoog = Math.max(0, ...groep.map((x) => x.v)) + 1;
  const trap = units.find(isTrapEl);
  const terras = !!g?.it?.velden?.dakterras;
  const bovenste = g && !g.trap && !g.auto && (g.v > 0 || terras);
  // Dakterras kan zolang het dak niet volledig bebouwd is (bv. een glascontainer op de helft van een 40 ft).
  const vrijBoven = g && !g.trap && !g.auto && dakDekking(g, groep) < 0.9;
  const [trapZijde, setTrapZijde] = useState('V');

  const maakPdf = async () => {
    const [{ bouwerPdf }, { tentGroep }] = await Promise.all([import('./bouwerPdf'), import('./TentDrieGL')]);
    const pr = containerPrims(groep, null, { doekMap, url: publiekeUrl });
    await bouwerPdf({ soort: 'container', titel: String(it.naam || el?.naam || 'Units'), sub: [...new Set(groep.map((x) => x.el?.leverancier).filter(Boolean))].join(' · '), maakGroep: (T) => tentGroep(T, pr),
      hoogtes: [...new Set(groep.filter((x) => !x.trap && !x.auto).map((x) => Math.round((x.z0 + x.H) * 100) / 100))],
      kenmerken: [['Units', groep.filter((x) => !x.trap && !x.auto).length], ['Trappen', groep.filter((x) => x.trap).length], ['Hoog', hoog], ['Stroom', `± ${getal(kw)} kW`]] });
  };

  return createPortal(
    <div className="fm fm-ws" role="dialog" aria-label="Containerbouwer" {...schildProps}>
      <div className="fm-ws-kop">
        <TerugKnop onClick={onSluit} />
        <strong>Containerbouwer{it?.naam ? ` · ${it.naam}` : ''}</strong>
        <span className="fm-sub">{groep.filter((x) => !x.trap && !x.auto).length === 1 ? '1 unit' : `${groep.filter((x) => !x.trap && !x.auto).length} units`} · {hoog} hoog · ± {getal(kw)} kW</span>
        <div className="fm-segment fm-sb-stappen" role="tablist" aria-label="Stap">
          {[['bouwen', '1 Bouwen'], ['branding', '2 Branding'], ['nakijken', '3 Nakijken']].map(([k, n]) => <button key={k} type="button" role="tab" aria-selected={stap === k} className={stap === k ? 'aan' : ''} onClick={() => { setStap0(k); setZicht(k !== 'bouwen' && gl ? '3d' : 'plan'); }}>{n}{k === 'nakijken' && meldingen.length > 0 && <i className="fm-badge">{meldingen.length}</i>}</button>)}
        </div>
        <div className="fm-segment" role="group" aria-label="Weergave"><button type="button" className={zicht === '3d' ? 'aan' : ''} disabled={!gl} title="3D: bekijken en units uit de lijst erin slepen" onClick={() => setZicht('3d')}>3D</button><button type="button" className={zicht === 'plan' ? 'aan' : ''} onClick={() => setZicht('plan')}>Boven</button></div>
        <span style={{ flex: 1 }} />
        <Documenten documenten={[{ naam: 'Plannen', sub: '3D, grondplan en aanzichten', uit: !gl, onKlik: maakPdf }]} />
        <Meer toetsen={[['R', 'Kwartslag draaien'], ['Alt + slepen', 'Vrij verschuiven'], ['Ctrl + slepen', 'Kopie verslepen'], ['Ctrl + C / V', 'Deuren en ramen overnemen'], ['Ctrl + D', 'Kopie van de unit ernaast'], ['Delete', 'Deur, raam of unit weghalen'], ['Esc', 'Selectie opheffen of sluiten']]}><EenheidKeuze /></Meer>
      </div>
      <div className="fm-ws-lijf">
        <aside className="fm-ws-doeken fm-cb-links">
          {stap === 'branding' && schrijven && <>
            <div className="fm-kop">Branding <Info>Kies een ontwerp en klik in het 3D-beeld op een wand: het doek komt op die zijde. Weghalen doe je rechts bij de zijde (Geen doek).</Info></div>
            <DoekTegels strook doeken={doeken} waarde={ontw || null} planId={it.plan_id} schrijven={schrijven} metGeen={false} onKies={(id) => setOntw(id || '')} />
          </>}
          {stap !== 'branding' && schrijven && <>
            <input className="fm-in" placeholder="Zoeken…" aria-label="Units zoeken" value={zoekU} onChange={(e) => setZoekU(e.target.value)} style={{ width: '100%', marginBottom: 8 }} />
            {/* Per soort (niet per leverancier): containers en units op lengte, dan trappen en wagens. De leverancier staat bij elke rij. */}
            {[['Containers en units', (e) => isUnitEl(e)], ['Trappen', (e) => isTrapEl(e)], ['Wagens', (e) => isAutoEl(e)]].map(([kop, past]) => {
              const z = zoekU.trim().toLowerCase();
              const l = units.filter((e) => past(e) && (!z || `${e.naam} ${e.leverancier || ''}`.toLowerCase().includes(z))).sort((a, b) => (Number(a.breedte_m) || 0) - (Number(b.breedte_m) || 0) || a.naam.localeCompare(b.naam, 'nl'));
              if (!l.length) return null;
              return (
                <div key={kop}>
                  <div className="fm-kop">{kop}</div>
                  <div className="fm-cb-lijst">
                    {l.map((e) => (
                      <button key={e.id} type="button" draggable className={`fm-cb-kaart${nieuw === e.id ? ' aan' : ''}`} title={`${e.naam} · sleep op het plan`}
                        onClick={() => setNieuw(e.id)} onDragStart={(ev) => { lijstSleep.current = e; setNieuw(e.id); ev.dataTransfer.setData('text/fm-unit', e.id); ev.dataTransfer.effectAllowed = 'copy'; }} onDragEnd={() => { lijstSleep.current = null; setSleep(null); }}>
                        <span className="ic" aria-hidden="true"><UnitDuim el={e} w={48} h={36} /></span>
                        <span className="tekst"><b>{e.naam}</b><small>{[isTrapEl(e) ? 'Trap' : maatTekst(e, eenheid), e.leverancier].filter(Boolean).join(' · ')}</small></span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </>}
        </aside>
        <div className="fm-ws-zicht">
          {zicht === 'plan' ? (
            <>
              <ContainerPlan2D groep={groep} A={A} sel={sel} onKies={setSel} verd={verd} schrijven={schrijven} lijstEl={() => lijstSleep.current}
                onWijzig={(id, w) => onActie('unit-wijzig', { _it: id, ...w })}
                onPlaats={(e2, w) => { setWacht({ midden: w.midden, v: w.verdieping }); const bron = w.van ? groep.find((x) => x.it.id === w.van) : null; const mee = {}; if (bron?.it.velden?.gevel) mee.gevel = bron.it.velden.gevel; if (bron?.it.velden?.branding) mee.branding = bron.it.velden.branding; onActie('unit-plaats', { el: e2.id, midden: w.midden, breedte: Number(e2.breedte_m), diepte: Number(e2.diepte_m), rot: w.rot, verdieping: w.verdieping, mee: Object.keys(mee).length ? mee : null }); if (bron) setOkMeld('Kopie gezet'); }}
                onMelding={setMelding} onGevel={(id, gevel) => onActie('unit-gevel', { _it: id, gevel })} gevelSel={gevelSel} onGevelKies={setGevelSel} />
              <div className="fm-cb-verd" role="group" aria-label="Verdieping">
                {Array.from({ length: Math.min(4, hoog + 1) }, (_, v) => <button key={v} type="button" className={verd === v ? 'aan' : ''} onClick={() => setVerd(v)}>{v === 0 ? 'Grond' : `Verdieping ${v}`}</button>)}
              </div>
              {verd > 0 && <div className="fm-cb-legende fm-sub"><span className="ja" /> hier kan je stapelen <span className="nee" /> niet stapelbaar (of al te hoog)</div>}
              {melding && <div className="fm-melding fout fm-cb-plan-melding">{melding}</div>}
              {okMeld && <div className="fm-bw-melding" role="status" style={{ bottom: 44 }}>{okMeld}</div>}
              {schrijven && <div className="fm-ws-tip fm-sub" style={{ top: 'auto', bottom: 12 }}>Sleep een unit uit de lijst op het plan · slepen = verschuiven (Alt = vrij, Ctrl = kopie) · bolletje = draaien · Ctrl + C / V = deuren en ramen overnemen · scrollen = zoomen</div>}
            </>
          ) : (
            prims ? <>
              <DrieGL prims={prims} gekozen={sel ? { unit: sel } : null} bevries={!!sleep} dropVrij={schrijven && stap === 'bouwen' ? sleepIn3D : null} sleepVrij={schrijven && stap === 'bouwen' ? versleepIn3D : null} tip={schrijven && stap === 'bouwen' ? 'unit slepen (uit de lijst of in beeld) = tegen een unit of op een dak zetten' : stap === 'branding' ? 'ontwerp kiezen, wand klikken = doek' : ''} kies={(d) => { if (!d?.unit) return; setSel(d.unit); if (stap === 'branding' && schrijven && d.zijde) { const gk = groep.find((x) => x.it.id === d.unit); if (gk && !gk.trap && !gk.auto) { const br0 = gk.it.velden?.branding || {}; if (ontw && br0[d.zijde] !== ontw) { onActie('unit-branding', { _it: d.unit, branding: { ...br0, [d.zijde]: ontw } }); setOkMeld('Doek gezet'); } } } }} hoek={KIJK_C[kijk][0]} kantel={KIJK_C[kijk][1]} />
              {okMeld && <div className="fm-bw-melding" role="status">{okMeld}</div>}
              <div className="fm-ws-hoeken" role="group" aria-label="Aanzicht">{[['vrij', '3D'], ['boven', 'Boven'], ['voor', 'Voor'], ['achter', 'Achter'], ['links', 'Links'], ['rechts', 'Rechts']].map(([k, n]) => <button key={k} type="button" className={kijk === k ? 'aan' : ''} onClick={() => (k === 'boven' ? setZicht('plan') : setKijk(k))}>{n}</button>)}</div>
            </> : <div className="fm-sub" style={{ padding: 20 }}>3D is niet beschikbaar in deze browser.</div>
          )}
        </div>
        <aside className="fm-ws-rechts">
          {g && <div className="fm-cb-gekozen"><UnitDuim el={g.el} w={64} h={44} /><div><b>{kortNaam(g.el)}</b><span className="fm-sub">{g.trap ? 'Trap' : `Verdieping ${g.v}`}{g.el?.leverancier ? ` · ${g.el.leverancier}` : ''}</span></div></div>}
          {schrijven && g && <>
            {!g.trap && elNieuw && !isTrapEl(elNieuw) && <div className="fm-cb-zijden">
              {ZIJDEN.map(([z, n]) => { const p = plekNaastG(g, elNieuw, z); const te = z === 'O' && g.v + 2 > stapelMax(g.el); return <button key={z} type="button" className="fm-knop klein" title={`${kortNaam(elNieuw)} ${n.toLowerCase()}`} disabled={!p || !vrij(p) || te} onClick={() => plaats(elNieuw, p)}>{n}</button>; })}
            </div>}
            {vrijBoven && <Schakelaar label="Dakterras met balustrade" aan={terras} onWissel={(aan) => onActie('unit-terras', { _it: g.it.id, aan })} />}
            {!g.trap && stap !== 'nakijken' && (() => {
              // Kleur van de hele unit (wanden, kader, hoekstijlen, dak) of van de wagen.
              const br = g.it.velden?.branding || {}; const zet = (w) => onActie('unit-branding', { _it: g.it.id, branding: { ...br, ...w } });
              const std = g.auto ? (g.el?.eigenschappen?.kleur_3d || g.el?.eigenschappen?.kleur || '#E4E6E8') : (unitStijl(g.el).paneel || '#E4E3DD');
              return (
                <Blok titel="Kleur" open={!!br.kleur} key={`kl-${g.it.id}`}>
                  <label className="fm-veld">{g.auto ? 'Lak' : 'Kleur unit'}
                    <input type="color" className="fm-cb-kleur" value={br.kleur || std} onChange={(e) => zet({ kleur: e.target.value })} />
                  </label>
                  {br.kleur && <button type="button" className="fm-knop vol" onClick={() => zet({ kleur: null })}>Standaardkleur</button>}
                </Blok>
              );
            })()}
            {bovenste && trap && <div className="fm-cb-zijden">
              {[['V', 'Voor'], ['A', 'Achter'], ['L', 'Kop links'], ['R', 'Kop rechts']].map(([z, n]) => <button key={z} type="button" className={`fm-knop klein${trapZijde === z ? ' zwart' : ''}`} onClick={() => setTrapZijde(z)}>Trap {n.toLowerCase()}</button>)}
              {(trapZijde === 'L' || trapZijde === 'R' ? [['V', 'bordes voor'], ['A', 'bordes achter']] : [['L', 'links'], ['R', 'rechts']]).map(([k, n]) => { const p = plekTrap(g, trap, trapZijde, k); return <button key={k} type="button" className="fm-knop klein" disabled={!vrij(p)} onClick={() => plaats(trap, p, p.q || 0)}>{trapZijde === 'L' || trapZijde === 'R' ? `Plaatsen, ${n}` : `Trap ${n}`}</button>; })}
            </div>}
            {!g.trap && !g.auto && (() => {
              const br = g.it.velden?.branding || {}; const zet = (w) => onActie('unit-branding', { _it: g.it.id, branding: { ...br, ...w } });
              return (
                stap === 'nakijken' ? null : <Blok titel="Branding" open={stap === 'branding' || Object.values(br).some(Boolean)} key={`br-${stap}`}>
                  {[['V', 'Voor', g.Lu], ['A', 'Achter', g.Lu], ['L', 'Links', g.Bu], ['R', 'Rechts', g.Bu]].map(([z, n, m]) => (
                    <label key={z} className="fm-veld">{n} · {maat(m, eenheid)}
                      <select value={br[z] || ''} onChange={(e) => zet({ [z]: e.target.value || null })}>
                        <option value="">Geen doek</option>
                        {doeken.map((d) => <option key={d.id} value={d.id}>{d.naam}</option>)}
                      </select>
                    </label>
                  ))}
                  {['V', 'A', 'L', 'R'].some((z) => br[z]) && <label className="fm-veld">Plaatsing
                    <select value={br.plaatsing || 'vullen'} onChange={(e) => zet({ plaatsing: e.target.value === 'vullen' ? null : e.target.value })}>
                      <option value="vullen">Vullen</option><option value="passend">Passend</option><option value="herhalen">Herhalen</option>
                    </select>
                  </label>}
                  {!doeken.length && <div className="fm-sub">Nog geen doeken<Info>Laad een ontwerp op bij Doeken in de bibliotheek, zoals voor truss en B-matrix.</Info></div>}
                </Blok>
              );
            })()}
            {!g.trap && !g.auto && (() => {
              // Deuren en ramen kies je per unit: erbij zetten, in het plan langs de wanden slepen, of terug naar wat de leverancier standaard levert.
              const gevel = gevelVan(g); const eigen = Array.isArray(g.it.velden?.gevel);
              const zetG = (lijst) => onActie('unit-gevel', { _it: g.it.id, gevel: lijst });
              const erbij = (soort) => {
                const o0 = { soort, zijde: 'V', van: 0 };
                // Eerste vrije plek: per wand van links naar rechts, per 10 cm.
                for (const zijde of ['V', 'A', 'L', 'R']) { const len = gevelZijdeLengte(zijde, g.Lu, g.Bu); const b = gevelBreedte(o0); for (let van = 0.3; van + b <= len - 0.2; van = Math.round((van + 0.1) * 100) / 100) { const proef = [...gevel, { ...o0, zijde, van }]; if (!gevelBotst(proef, proef.length - 1)) { zetG(proef); setGevelSel(proef.length - 1); setZicht('plan'); setVerd(g.v); return; } } }
                setMelding('Geen plaats meer op de wanden van deze unit.');
              };
              return (
                stap !== 'bouwen' ? null : <Blok titel="Deuren en ramen" vast info="Sleep een deur of raam op het plan om het te verplaatsen. Ctrl + C op een unit en Ctrl + V op een andere neemt alle deuren en ramen over.">
                  <div className="fm-cb-zijden" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
                    {['deur', 'deur2', 'raam', 'glas'].map((k) => <button key={k} type="button" className="fm-knop klein" onClick={() => erbij(k)}><Icoon naam="plus" maat={14} /> {GEVEL_SOORTEN[k].naam}</button>)}
                  </div>
                  {gevel.length > 0 && <GevelBeheer L={g.Lu} B={g.Bu} gevel={gevel} schrijven zonderKnoppen gekozen={gevelSel} onKies={setGevelSel} onZet={zetG} />}
                  {eigen && <button type="button" className="fm-knop klein" style={{ marginTop: 6 }} onClick={() => { onActie('unit-gevel', { _it: g.it.id, gevel: null }); setGevelSel(null); }}>Zoals de leverancier ze levert</button>}
                </Blok>
              );
            })()}
            <div className="fm-cb-zijden" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
              <button type="button" className="fm-knop klein" title="Een kwartslag (R)" onClick={() => onActie('unit-wijzig', { _it: g.it.id, rot: ((Number(g.it.parameters?.rot) || 0) + 90) % 360 })}>Draaien 90°</button>
              <button type="button" className="fm-knop klein" onClick={() => weg(g)}>Weghalen</button>
            </div>
            {!g.trap && (() => {
              // Vrij draaien rond het eigen midden: per 5°, of een hoek typen.
              const r0 = Number(g.it.parameters?.rot) || 0;
              // Scharnier: de hoek van de unit die het dichtst bij een buur ligt, zodat ze tegen elkaar blijven
              // (zoals een waaier). Zonder buur: rond het eigen midden.
              const zet = (r) => {
                const rot = Math.round((((r % 360) + 360) % 360) * 10) / 10; const dl = ((rot - r0 + 540) % 360) - 180;
                const hk = [[0, 0], [g.Lu, 0], [g.Lu, g.Bu], [0, g.Bu]].map((q) => g.T(q)); const mid = g.T([g.Lu / 2, g.Bu / 2]);
                const buren = groep.filter((o) => o.it.id !== g.it.id && !o.trap && !o.auto && o.v === g.v && o.hk);
                const t = (-dl * Math.PI) / 180; const rond = (q, pv) => [pv[0] + (q[0] - pv[0]) * Math.cos(t) - (q[1] - pv[1]) * Math.sin(t), pv[1] + (q[0] - pv[0]) * Math.sin(t) + (q[1] - pv[1]) * Math.cos(t)];
                // Scharnier: elke hoek die tegen een buur ligt (dichtste eerst), daarna het eigen midden.
                // De eerste die niet over een andere unit draait, wint; anders draait de unit niet.
                const kand = hk.map((c) => ({ c, d: Math.min(...buren.map((o) => veelhoekAfstand([c, c, c], o.hk)), Infinity) })).filter((x) => x.d < 0.8).sort((x, y) => x.d - y.d).map((x) => x.c);
                kand.push(mid);
                for (const pv of kand) {
                  const ring = hk.map((q) => rond(q, pv));
                  const binnen = ring.map((q) => [q[0] + (rond(mid, pv)[0] - q[0]) * 0.02, q[1] + (rond(mid, pv)[1] - q[1]) * 0.02]);
                  if (buren.some((o) => veelhoekenOverlap(binnen, o.hk, 0.08))) continue;
                  onActie('unit-wijzig', { _it: g.it.id, rot, midden: A ? A.naarGeo(rond(mid, pv)) : undefined });
                  return;
                }
                setMelding('Zo draaien kan niet: de unit zou over een andere unit komen.');
              };
              return (
                <DraaiVeld label="Hoek (°)" waarde={r0} onZet={zet} />
              );
            })()}
            {g.vrij && <div className="fm-sub">Vrije hoek<Info>Geen schakelen of stapelen tegen de andere units; slepen verschuift hem vrij.</Info></div>}
          </>}
          <Blok titel="Nakijken" vast teller={meldingen.length || null}>
            {meldingen.length ? meldingen.map((m, k) => <button key={k} type="button" className={`fm-melding ${m.soort === 'fout' ? 'fout' : ''}`} style={{ textAlign: 'left', border: 0, cursor: 'pointer', width: '100%' }} onClick={() => setSel(m.ids[0])}>{m.tekst}</button>) : <div className="fm-melding ok">In orde.</div>}
          </Blok>
          <Blok titel="Stuklijst" open={false} teller={telling.length || null} samen={`${telling.reduce((a, r) => a + r.aantal, 0)} stuks`}>
            {telling.map((r) => <Rij key={r.naam} label={kortNaam({ naam: r.naam })} waarde={r.aantal} />)}
            {kw > 0 && <Rij label="Stroom" waarde={`± ${getal(kw)} kW · ${telling.reduce((a, r) => a + r.aans, 0)} aansluitingen`} />}
          </Blok>
          <Blok titel="Plannen van de leverancier" open={false}>
            <StellingPlannen planId={it.plan_id} itemId={it.id} schrijven={schrijven} compact soort="containerplan" wie="unitleverancier" />
          </Blok>
        </aside>
      </div>
    </div>,
    document.body,
  );
}

// In het zijpaneel van een unit: de knop naar de containerbouwer (opent meteen als de unit net via Bouwers geplaatst is).
export function ContainerBlok({ it, el, items, elementen, elementenMap, schrijven, onActie }) {
  const [open, setOpen] = useState(false);
  useEffect(() => { import('./bouwerSignaal').then(({ neemBouwer }) => { if (neemBouwer(it.id)) setOpen(true); }); }, [it.id]);
  const groep = useMemo(() => unitGroep(it, el, items, elementenMap), [it, el, items, elementenMap]);
  const n = groep.filter((x) => !x.trap && !x.auto).length;
  return (
    <div className="fm-truss-blok fm-sectie">
      <button className="fm-knop zwart" onClick={() => setOpen(true)}>{schrijven ? 'Openen in containerbouwer' : 'Bekijken in containerbouwer'}</button>
      <span className="fm-sub">{n} {n === 1 ? 'unit' : 'units'} · {Math.max(0, ...groep.map((x) => x.v)) + 1} hoog</span>
      {open && <ContainerStudio it={it} el={el} items={items} elementen={elementen} elementenMap={elementenMap} schrijven={schrijven} onActie={onActie} onSluit={() => setOpen(false)} />}
    </div>
  );
}
