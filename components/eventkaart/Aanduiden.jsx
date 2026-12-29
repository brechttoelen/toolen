'use client';

// Standhouders één voor één op hun plaats zetten: een rustige kaart met enkel tenten, wagens en containers, elk met hun naam.
// De app stelt op naam een plaats voor. Er wordt pas bewaard als je iets aantikt of "Klopt" zegt.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Blad from './Blad';
import { metStandaard } from './instellingen';
import { bruikbaar, itemNaam } from './uitplan';
import { useOndergrond, useScene } from './motor';
import { planVormen, raakPlan } from './planvormen';
import { isTechniek } from './plansoorten';
import { opNummer, kandidaten, vindPlaats } from './stand';

const ORANJE = '#d94f00'; const NAVY = '#022056'; const BLAUW = '#124c8c'; const STRUCTUUR = new Set(['Tenten en vloeren', 'Vervoer', 'Catering', 'Units en containers', 'Mobiele structuren', 'Totems en frames', 'Podium']); const EXPOLAAG = /expo|stand|partner|beurs|village/i;
const pad = (r) => `${r.map((c, i) => `${i ? 'L' : 'M'}${c[0].toFixed(2)} ${c[1].toFixed(2)}`).join('')}Z`; const midden = (v) => [(v.k[0] + v.k[2]) / 2, (v.k[1] + v.k[3]) / 2];

// De kaart zonder iconen, hekken, zones en teksten.
export function rustig(instellingen) { const i = metStandaard(instellingen); return { ...i, regels: i.regels.filter((r) => r.vorm === 'blok').map((r) => ({ ...r, metIcoon: false, labels: false })), los: [], zones: [], schuif: {}, toon: { ...i.toon, haltes: false }, legende: { ...i.legende, aan: false }, titel: { ...i.titel, aan: false }, expo: { ...i.expo, aan: false } }; }
// Namen die elkaar niet raken: rechtsboven, anders linksonder, anders weg. De gekozen vormen gaan voor.
export function naamPlaatsen(l, z) { const uit = []; const bezet = []; for (const x of l) { const b = x.naam.length * 6.9 + 12; const kan = [[x.x * z + 14, x.y * z - 30], [x.x * z - 14 - b, x.y * z + 10], [x.x * z + 14, x.y * z + 10], [x.x * z - 14 - b, x.y * z - 30]]; const p = kan.find(([a, c]) => !bezet.some((q) => q[0] < a + b + 3 && q[2] > a - 3 && q[1] < c + 23 && q[3] > c - 3)); if (!p) continue; bezet.push([p[0], p[1], p[0] + b, p[1] + 20]); uit.push({ ...x, px: p[0] / z, py: p[1] / z, b: b / z }); } return uit; }

export default function Aanduiden({ d, kaart, gegevens, standen, start, bewaarVoor, setSel, onKlaar }) {
  const inst = useMemo(() => rustig(kaart.instellingen), [kaart.instellingen]); const grond = useOndergrond(inst); const stil = useMemo(() => ({ ...gegevens, expo: null }), [gegevens.items, gegevens.elementen, gegevens.iconen]); /* eslint-disable-line react-hooks/exhaustive-deps */ const { scene, fout } = useScene(inst, grond, stil); const proj = scene?.proj; const blad = useRef(null);
  const rij = useMemo(() => standen.slice().sort(opNummer), [standen]); const [id, setId] = useState(start || rij[0]?.id); const nr = Math.max(0, rij.findIndex((x) => x.id === id)); const s = rij[nr]; const [keuze, setKeuze] = useState(null); const [puntModus, setPunt] = useState(false); const [bots, setBots] = useState(null); const geraakt = useRef(false);
  const items = useMemo(() => new Map(d.items.map((i) => [i.id, i])), [d.items]); const van = useMemo(() => new Map(standen.flatMap((x) => (x.items || []).map((i) => [i, x]))), [standen]); const naam = useCallback((it) => itemNaam(it, d.elementenMap.get(it.element_id)).split(' · ')[0].split('(')[0].trim(), [d.elementenMap]);
  // Waar staan standhouders? In lagen die zo heten, of waar er al een staat.
  const lagen = useMemo(() => new Set([...d.lagen.filter((l) => EXPOLAAG.test(l.naam)).map((l) => l.id), ...standen.flatMap((x) => (x.items || []).map((i) => items.get(i)?.laag_id)).filter(Boolean)]), [d.lagen, standen, items]);
  const kan = useMemo(() => d.items.filter((i) => { if (!bruikbaar(i) || !/Polygon/.test(i.geometrie?.type || '')) return false; if (van.has(i.id)) return true; const el = d.elementenMap.get(i.element_id); if (isTechniek(el, d.lagen.find((l) => l.id === i.laag_id))) return false; return lagen.has(i.laag_id) || STRUCTUUR.has(el?.categorie); }), [d, lagen, van]);
  const vormen = useMemo(() => (proj ? planVormen(kan, proj, '').filter((v) => v.o < 4000 * proj.k * proj.k) : []), [kan, proj]);
  const voorstel = useCallback((x) => { const bezet = new Set(standen.flatMap((q) => (q.id === x.id ? [] : q.items || []))); const K = [...kandidaten(kan.filter((i) => lagen.has(i.laag_id)), d.elementenMap, bezet), ...kandidaten(kan.filter((i) => !lagen.has(i.laag_id) && String(i.naam || '').trim()), d.elementenMap, bezet)]; return vindPlaats(x.naam, K)?.items.map((i) => i.id) || []; }, [standen, kan, lagen, d.elementenMap]);
  // Een nieuwe standhouder aan de beurt: zijn plaats, of anders een voorstel.
  useEffect(() => { if (!s) return; geraakt.current = false; setPunt(false); setBots(null); setSel(s.id); const heeft = s.items?.length || s.plaats; const v = heeft ? [] : voorstel(s); setKeuze({ id: s.id, items: heeft ? s.items || [] : v, plaats: s.plaats || null, voorstel: !heeft && v.length > 0 }); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const k = keuze?.id === s?.id ? keuze : { items: [], plaats: null };
  const eersteKeer = useRef(true); useEffect(() => { if (!proj || !vormen.length || !keuze) return; const mijn = vormen.filter((v) => k.items.includes(v.it.id)); const doel = mijn.length ? mijn : eersteKeer.current ? vormen.filter((v) => lagen.has(v.it.laag_id)) : []; const P = k.plaats ? [proj.mm(k.plaats)] : []; if (!doel.length && !P.length) return; const al = eersteKeer.current ? vormen.filter((v) => lagen.has(v.it.laag_id)) : []; const near = al.length && mijn.length ? al.filter((v) => Math.hypot(midden(v)[0] - midden(mijn[0])[0], midden(v)[1] - midden(mijn[0])[1]) < 60 * proj.k) : []; const A = [...doel, ...near]; const b = [Math.min(...A.map((v) => v.k[0]), ...P.map((p) => p[0])), Math.min(...A.map((v) => v.k[1]), ...P.map((p) => p[1])), Math.max(...A.map((v) => v.k[2]), ...P.map((p) => p[0])), Math.max(...A.map((v) => v.k[3]), ...P.map((p) => p[1]))]; const m = 6 * proj.k; const t = setTimeout(() => blad.current?.toonVak([b[0] - m, b[1] - m, b[2] + m, b[3] + m], { max: 12, enkelNodig: !eersteKeer.current }), 60); const u = setTimeout(() => { eersteKeer.current = false; }, 80); return () => { clearTimeout(t); clearTimeout(u); }; }, [proj, vormen.length > 0, keuze?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const zet = (v) => { geraakt.current = true; setKeuze({ ...k, voorstel: false, ...v }); };
  const bewaar = (altijd) => { if (!s || (!altijd && !geraakt.current)) return; const zelfde = (s.items || []).join() === k.items.join() && JSON.stringify(s.plaats || null) === JSON.stringify(k.plaats); if (!zelfde) bewaarVoor(s, { items: k.items, plaats: k.plaats }); geraakt.current = false; };
  const naar = (i, altijd) => { bewaar(altijd); if (i >= rij.length) { onKlaar(true); return; } setId(rij[i].id); };
  const tik = (e, p) => {
    if (!s) return; if (puntModus) { zet({ items: [], plaats: proj.ll(p).map((x) => Math.round(x * 1e7) / 1e7) }); setPunt(false); return; }
    const z = blad.current.z(); let it = raakPlan(vormen, p, z)[0] || null; if (!it) { let b = null; for (const v of vormen) { const m = midden(v); const x = Math.hypot(m[0] - p[0], m[1] - p[1]) * z; if (x < 24 && (!b || x < b.x)) b = { x, it: v.it }; } it = b?.it || null; } setBots(null); if (!it) return;
    const o = van.get(it.id); if (o && o.id !== s.id && !k.items.includes(it.id)) { setBots({ it, o }); return; } zet({ plaats: null, items: k.items.includes(it.id) ? k.items.filter((x) => x !== it.id) : [...k.items, it.id].slice(0, 60) });
  };
  const verplaats = () => { bewaarVoor(bots.o, { items: bots.o.items.filter((x) => x !== bots.it.id) }); zet({ plaats: null, items: [...k.items, bots.it.id].slice(0, 60) }); setBots(null); };
  const heeft = k.items.length > 0 || !!k.plaats; const laatste = nr === rij.length - 1; const gekozen = [...new Set(k.items.map((i) => items.get(i)).filter(Boolean).map(naam))]; const aantal = rij.filter((x) => (x.id === s?.id ? heeft : x.items?.length || x.plaats)).length;
  const uitleg = puntModus ? 'Tik op de juiste plek op de kaart.' : k.plaats ? 'Een punt op de kaart.' : k.items.length ? `${k.voorstel ? 'Voorstel op naam: ' : ''}${gekozen.join(', ')}${k.items.length > 1 ? ` (${k.items.length} stuks)` : ''}` : 'Tik zijn tent of wagen aan. Meerdere mag.';
  if (!s) return null;
  return <><div className="ek-links">
    <div className="ek-balk ek-modus"><strong>Standhouders aanduiden</strong><span className="ek-ruimte" /><button type="button" className="fm-knop" onClick={() => { bewaar(false); onKlaar(false); }}>Klaar</button></div>
    <Blad ref={blad} scene={scene} toonAfloop={false} cursor={puntModus ? 'crosshair' : 'pointer'} onLeeg={tik} bezig={grond.bezig} fout={grond.fout || fout} onOpnieuw={grond.fout ? grond.opnieuw : null}>{(z) => {
      const L = vormen.map((v) => { const ik = k.items.includes(v.it.id); const o = !ik && van.get(v.it.id); return { v, ik, o: o && o.id !== s.id ? o : null, m: midden(v), groot: Math.max(v.k[2] - v.k[0], v.k[3] - v.k[1]) * z }; }); const N = naamPlaatsen(L.filter((x) => x.ik || ((lagen.has(x.v.it.laag_id) || x.o) && x.groot > 14) || x.groot > 60).sort((a, b) => b.ik - a.ik || Number(lagen.has(b.v.it.laag_id)) - Number(lagen.has(a.v.it.laag_id))).slice(0, 120).map((x) => ({ naam: naam(x.v.it).slice(0, 34), x: x.m[0], y: x.m[1], ik: x.ik, id: x.v.it.id })), z);
      const cijfer = (m, t, kleur, r = 11) => <><circle cx={m[0]} cy={m[1]} r={r / z} fill={kleur} stroke="#fff" strokeWidth={1.6 / z} /><text x={m[0]} y={m[1]} dy=".35em" textAnchor="middle" fontSize={(String(t).length > 2 ? 9 : 12) / z} fontWeight="700" fill="#fff">{t}</text></>;
      return <g>{L.map(({ v, ik, o, m }) => <g key={v.it.id}>{v.v.map((x, i) => <path key={i} d={x.map(pad).join('')} fillRule="evenodd" fill={ik ? ORANJE : o ? BLAUW : '#fff'} stroke={ik || o ? '#fff' : NAVY} strokeWidth={1.8 / z} strokeLinejoin="round" />)}{(ik || o) && cijfer(m, ik ? s.nummer : o.nummer, ik ? ORANJE : BLAUW)}</g>)}
        {standen.filter((x) => x.plaats && x.id !== s.id).map((x) => <g key={x.id}>{cijfer(proj.mm(x.plaats), x.nummer, BLAUW)}</g>)}{k.plaats && cijfer(proj.mm(k.plaats), s.nummer, ORANJE, 15)}
        {N.map((n) => <g key={n.id} pointerEvents="none"><rect x={n.px} y={n.py} width={n.b} height={20 / z} fill="#fff" fillOpacity={0.92} /><text x={n.px + n.b / 2} y={n.py + 14 / z} textAnchor="middle" fontSize={12 / z} fontWeight={n.ik ? 700 : 600} fill={n.ik ? '#8f3400' : '#101828'}>{n.naam}</text></g>)}</g>;
    }}</Blad>
  </div><aside className="ek-paneel ek-toevoeg ek-aanduid fm-lijf">
    <div className="ek-soortlijst"><h5>{aantal} van de {rij.length} hebben een plaats</h5>{rij.map((x) => { const ik = x.id === s.id; const klaar = x.items?.length || x.plaats; const wat = [...new Set((x.items || []).map((i) => items.get(i)).filter(Boolean).map(naam))].join(', ') || (x.plaats ? 'Punt op de kaart' : 'Nog geen plaats'); return <button key={x.id} type="button" className={`ek-soort${ik ? ' aan' : ''}`} aria-current={ik} onClick={() => { if (!ik) { bewaar(false); setId(x.id); } }}><b style={ik ? { background: ORANJE, color: '#fff', borderColor: ORANJE } : klaar ? { background: BLAUW, color: '#fff', borderColor: BLAUW } : null}>{x.nummer || '–'}</b><span>{x.naam}<em>{ik ? uitleg : wat}</em></span></button>; })}</div>
    <div className="ek-keuzevoet"><header><b style={{ background: ORANJE }}>{s.nummer || '–'}</b><div><strong>Waar staat {s.naam}?</strong><span>{uitleg}</span></div><small>{nr + 1} van {rij.length}</small></header>
      {bots && <div className="ek-bots" role="status"><span>{naam(bots.it)} hoort bij {bots.o.naam}.</span><button type="button" className="fm-knop" onClick={verplaats}>Toch hier</button></div>}
      <div className="ek-volg"><button type="button" className="fm-knop groot" disabled={!nr} onClick={() => naar(nr - 1, false)}>Vorige</button><button type="button" className="fm-knop zwart groot" onClick={() => naar(nr + 1, heeft)}>{!heeft ? (laatste ? 'Afwerken' : 'Overslaan') : laatste ? 'Klopt, afwerken' : 'Klopt, volgende'}</button></div>
      <button type="button" className="ek-puntknop" onClick={() => { setPunt(!puntModus); setBots(null); }}>{puntModus ? 'Toch een tent aantikken' : 'Staat niet in het plan? Zet een punt'}</button></div>
  </aside></>;
}
