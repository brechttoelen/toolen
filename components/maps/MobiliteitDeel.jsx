'use client';

// Deellink "Mobiliteit" (politie, stad, busbedrijf, stewards): kerncijfers, parkings per doelgroep met hun plaatsen,
// shuttles met hun capaciteit en fietsstallingen. Op de kaart een bolletje per parking (aantal plaatsen, in de
// kleur van de doelgroep), per halte en per stalling; een klik zoomt erop in.
import { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import './kaartwerker';
import { mobBerekening, mobVan, teltAls, isTbc, geldtOp, zoneFocus, parkingFocus, loopTekst, mobSoort, MOB_SOORTEN } from './mobiliteit';
import { kader as bbox } from './geo';
import * as turf from '@turf/turf';
import { Icoon } from './iconen';

const g0 = (x, d = 0) => Number(x || 0).toLocaleString('nl-BE', { maximumFractionDigits: d });

// Recht label op de kaart: het aantal plaatsen, met een lijn in de kleur van de zone eronder.
function label(tekst, kleur, aan) {
  const e = document.createElement('button');
  e.type = 'button'; e.className = `fm-moblabel${aan ? ' aan' : ''}`; e.style.borderBottomColor = kleur; e.textContent = tekst;
  return e;
}

// Korte tekst voor bij het zweven over een item in de deellink.
export function mobKort(it, r) {
  const m = mobVan(it); if (!m) return null;
  if (m.soort === 'parking') {
    const p = r.parkingVan.get(it.id); const g = r.groepen.find((x) => x.id === p?.groep);
    return [g?.naam, p ? `${g0(p.plaatsen)} plaatsen (${p.bron})` : null, m.open ? `open ${m.open}` : null, m.steward ? `steward ${m.steward}` : null].filter(Boolean).join(' · ');
  }
  if (m.soort === 'shuttle') { const s = r.shuttles.find((x) => x.it.id === it.id); return s?.perUur ? `${g0(s.perUur)} personen per uur · om de ${g0(s.interval, 1)} min` : 'Shuttle'; }
  if (m.soort === 'fietsstalling') { const s = r.stallingen.find((x) => x.it.id === it.id); return s ? `${g0(s.plaatsen)} fietsplaatsen` : null; }
  if (m.soort === 'halte') return 'Halte';
  if (m.soort === 'ingang') return ['Ingang', m.voor, m.uren].filter(Boolean).join(' · ');
  if (m.soort === 'eventzone') return 'Eventzone';
  return null;
}

export function useMobiliteit(data, items, elementenMap, lagenMap) {
  return useMemo(() => {
    if (!data?.link?.opties?.mobiliteit) return null;
    try {
      const r = mobBerekening({ plan: data.plan, items, lagenMap, elementenMap });
      // Per dag: de politie wil de status van elke parking en zone per dag zien.
      const perDag = (r.inst.dagen || []).map((d) => ({ ...d, r: mobBerekening({ plan: data.plan, items, lagenMap, elementenMap, dag: d.id }) }));
      // Samengevoegde doelgroepen (bv. Bezoekers): in de link de delen tonen of enkel het totaal (optie van de link).
      return Object.assign(Object.create(r), { perDag, samenDeel: data.link.opties.mob_samen_deel !== false });
    } catch (e) { console.warn('mobiliteit', e); return null; }
  }, [data, items, elementenMap, lagenMap]);
}

const EENHEID = { wagens: 'Plaatsen', fietsen: 'Fietsen', bussen: 'Bussen', campers: 'Campers' };
const hoofdletter = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);

// Deellink Mobiliteit. Links de info (de helft van het scherm), rechts de kaart. Alles draait om één dag: de lijst
// toont de parkings die die dag open zijn, gegroepeerd per zone, met type en capaciteit. Een zone of parking aanklikken
// (in de lijst of op de kaart) zet ze centraal op de kaart; het detail van een parking staat in een kader op de kaart.
// Op een gsm zijn lijst en kaart twee schermen met een schakelaar onderaan.
export default function MobiliteitDeel({ r: rAlle, map, gsm = false, onSluit, onFocus = null, klik = null }) {
  const perDag = rAlle.perDag || [];
  const [dag, setDag] = useState(() => perDag[0]?.id || null);
  const [type, setType] = useState('alle');
  const [zone, setZone] = useState(null);       // gekozen zone (groep-id) of 'zonder'
  const [parking, setParking] = useState(null); // gekozen parking (id van het hoofdvlak)
  const [scherm, setScherm] = useState('lijst'); // gsm: 'lijst' of 'kaart'
  const [matOpen, setMatOpen] = useState(false);
  const [soortOpen, setSoortOpen] = useState(false);
  const [voorWieOpen, setVoorWieOpen] = useState(false); // het blok Voor wie: dicht, met een samenvatting // het blok Wat zie je: dicht tot je het openklapt
  const [uit, setUit] = useState(() => new Set(['crew'])); // crew en stewards: standaard uit // soorten die verborgen zijn (zoals lagen): 'route', 'parking', 'shuttle', 'voet', 'fiets', 'verkeer'
  const [infoOpen, setInfoOpen] = useState(false); // gsm: het kader toont eerst alleen naam en capaciteit, zodat de kaart zichtbaar blijft
  const paneel = useRef(null); const kader = useRef(null);
  const markers = useRef([]); const rijen = useRef(new Map());
  const r = perDag.find((d) => d.id === dag)?.r || rAlle; // de cijfers van de gekozen dag
  const dagNaam = perDag.find((d) => d.id === dag)?.naam || '';

  // De lijst: per zone de parkings die open zijn en bij het gekozen type passen.
  const past = (q) => !q.dicht && (type === 'alle' || (q.mob.type || '') === type);
  const groepen = useMemo(() => {
    const uit = r.groepen.map((g) => ({ id: g.id, naam: g.naam, kleur: g.kleur || '#686D76', afrit: g.afrit || '', shuttles: g.shuttles || [], parkings: g.parkings.filter(past) }));
    if (r.zonderGroep.some(past)) uit.push({ id: 'zonder', naam: 'Zonder zone', kleur: '#98A2B3', afrit: '', shuttles: [], parkings: r.zonderGroep.filter(past) });
    return uit.filter((g) => g.parkings.length);
  }, [r, type]); // eslint-disable-line react-hooks/exhaustive-deps
  const g = zone ? groepen.find((x) => x.id === zone) : null;
  const p = parking ? r.parkings.find((x) => x.it.id === parking && past(x)) : null;
  const kleurVan = (q) => r.groepen.find((x) => x.id === q.groep)?.kleur || '#98A2B3';
  const plaats = (q) => (q.bron === 'geschat' ? `± ${g0(q.plaatsen)}` : g0(q.plaatsen));
  const som = (xs) => xs.reduce((t, q) => t + (q.plaatsen || 0), 0);
  const wagens = (xs) => xs.filter((q) => teltAls(q) === 'wagens');
  // Cijfers tonen het bevestigde aantal; wat nog te bevestigen is (TBC) staat er apart naast.
  const vast = (xs) => xs.filter((q) => !isTbc(q)); const tbcVan = (xs) => som(xs.filter(isTbc));
  const openOp = (rd) => rd.parkings.filter((q) => !q.dicht);
  const types = useMemo(() => [...new Set(wagens(openOp(r)).map((q) => q.mob.type || '').filter(Boolean))].sort(), [r]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (type !== 'alle' && !types.includes(type)) setType('alle'); }, [types, type]);

  // Van een item op de kaart naar zijn parking of zone (voor een klik op de kaart).
  const vanItem = useMemo(() => {
    const m = new Map();
    for (const q of r.parkings) { for (const d of q.delen) { m.set(d.it.id, q); for (const w of d.wagenIds || []) m.set(w, q); } for (const x of q.materiaal) for (const id of x.ids) m.set(id, q); }
    return m;
  }, [r]);
  const kiesParking = (q, naarKaart = true) => { setZone(q.groep && r.groepen.some((x) => x.id === q.groep) ? q.groep : 'zonder'); setParking(q.it.id); setMatOpen(false); setInfoOpen(false); if (gsm && naarKaart) setScherm('kaart'); };
  const kiesZone = (id) => { setParking(null); setZone((z) => (z === id ? null : id)); };
  useEffect(() => {
    if (!klik || !klik.n) return;
    const q = klik.id ? vanItem.get(klik.id) : null;
    if (q && past(q)) { kiesParking(q, false); return; }
    const m = klik.id ? mobVan((r.items || []).find((x) => x.id === klik.id)) : null;
    if (m?.groep && groepen.some((x) => x.id === m.groep)) { setParking(null); setZone(m.groep); return; }
    if (!klik.id) { if (parking) setParking(null); else setZone(null); } // lege plek: één stap terug
  }, [klik?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (parking) rijen.current.get(parking)?.scrollIntoView({ block: 'nearest' }); }, [parking, scherm]);

  // Wat de kaart in kleur toont en wat ze verbergt: zonegebieden nooit, parkings die niet in de lijst staan niet,
  // routes en haltes die die dag niet rijden niet, en bij een gekozen zone of parking ook niet die van andere zones.
  const focus = useMemo(() => {
    if (p) return parkingFocus(r, p.it.id);
    if (g && g.id !== 'zonder') { const set = new Set(zoneFocus(r, g.id) || []); return set; }
    if (g) return new Set(g.parkings.flatMap((q) => [...(parkingFocus(r, q.it.id) || [])]));
    return null;
  }, [r, p, g]);
  const weg = useMemo(() => {
    const set = new Set(); const lijn = ['aanrijroute', 'shuttle', 'looproute', 'halte']; const inLijst = new Set(groepen.map((x) => x.id));
    for (const it of r.items || []) {
      const m = mobVan(it); if (!m) continue;
      if (m.soort === 'zone') set.add(it.id);
      else if (lijn.includes(m.soort) && ((dag && !geldtOp(it, dag)) || (focus && !focus.has(it.id)) || (m.groep && !inLijst.has(m.groep)))) set.add(it.id); // ook niet van een zone zonder open parking
      else if (m.soort === 'ingang' && focus && !focus.has(it.id)) set.add(it.id); // bij een gekoppelde ingang alleen die
    }
    for (const q of r.parkings) {
      if (past(q) && !uit.has('parking')) {
        // Open parking, maar een deel is die dag dicht: dat deel en de wagens erin niet tonen.
        if (dag) for (const d of q.delen) if (d.dicht && q.delen.length > 1) { set.add(d.it.id); for (const w of d.wagenIds || []) set.add(w); }
        continue;
      }
      for (const d of q.delen) { set.add(d.it.id); for (const w of d.wagenIds || []) set.add(w); }
      for (const x of q.materiaal) for (const id of x.ids) set.add(id);
    }
    // Wagens die in een zone getekend staan die die dag niet actief is (geen open parking): ook weg.
    if (dag) {
      const dood = (r.items || []).filter((it) => { const m = mobVan(it); return m?.soort === 'zone' && m.groep && !inLijst.has(m.groep) && it.geometrie?.type === 'Polygon'; });
      if (dood.length) {
        const vlakken = dood.map((it) => { try { return turf.polygon(it.geometrie.coordinates); } catch { return null; } }).filter(Boolean);
        for (const w of r.voertuigen || []) if (!set.has(w.id) && w.ms.some((m) => m && vlakken.some((v) => turf.booleanPointInPolygon(m, v)))) set.add(w.id);
      }
    }
    // Soorten die uit staan: zoals een laag die je verbergt.
    if (uit.size) for (const it of r.items || []) { const c = mobSoort(it); if (c && c !== 'parking' && uit.has(c)) set.add(it.id); }
    return set;
  }, [r, focus, dag, type, groepen, uit]); // eslint-disable-line react-hooks/exhaustive-deps
  // Hoeveel er van elke soort is, binnen de gekozen zone of parking (anders in het hele plan), op de gekozen dag.
  const soortTel = useMemo(() => {
    const n = { route: 0, parking: 0, ingang: 0, shuttle: 0, voet: 0, fiets: 0, verkeer: 0, crew: 0 };
    const inLijst = new Set(groepen.map((x) => x.id));
    for (const it of r.items || []) {
      const c = mobSoort(it); if (!c || c === 'parking') continue;
      const m = mobVan(it);
      if (m && ((dag && !geldtOp(it, dag)) || (m.groep && !inLijst.has(m.groep)))) continue;
      if (focus && c !== 'verkeer' && c !== 'crew' && !focus.has(it.id)) continue;
      n[c] += 1;
    }
    n.parking = p ? 1 : (g ? [g] : groepen).reduce((t, x) => t + x.parkings.filter(past).length, 0);
    return n;
  }, [r, focus, dag, groepen, p, g]); // eslint-disable-line react-hooks/exhaustive-deps
  // Soorten die hier voorkomen, plus wat je eerder uitzette (ook als het in deze zone niet voorkomt), zodat je het altijd terug aan kan zetten.
  const soortenHier = MOB_SOORTEN.filter(([k]) => soortTel[k] > 0 || (uit.has(k) && k !== 'crew'));
  const uitNiet = [...uit].filter((k) => k !== 'crew' || soortTel.crew > 0).length; // wat de bezoeker zelf uitzette (crew staat standaard uit)
  const enkel = (k) => setUit((o) => { const andere = soortenHier.map(([x]) => x).filter((x) => x !== k); const alEnkel = andere.every((x) => o.has(x)) && !o.has(k); return new Set(alEnkel ? [] : andere); });
  const wissel = (k) => setUit((o) => { const n = new Set(o); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  useEffect(() => {
    if (!onFocus) return undefined;
    onFocus(zone && !(focus && focus.size) ? new Set(['geen']) : focus, weg);
    return undefined;
  }, [focus, weg]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (onFocus) onFocus(null, null); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // De kaart volgt: overzicht → alles van die dag, zone → haar parkings en route, parking → de parking zelf.
  useEffect(() => {
    if (!map) return;
    let geoms;
    if (p) geoms = p.delen.map((d) => d.it.geometrie);
    else if (focus && focus.size) geoms = (r.items || []).filter((x) => focus.has(x.id) && !weg.has(x.id)).map((x) => x.geometrie);
    else geoms = groepen.flatMap((x) => x.parkings.flatMap((q) => q.delen.map((d) => d.it.geometrie)));
    const b = bbox(geoms.filter(Boolean)); if (!b) return;
    const links = gsm ? 0 : (paneel.current?.offsetWidth || 0);
    const pad = gsm ? { top: 80, bottom: p ? 170 : 80, left: 30, right: 30 } : { top: 70, bottom: 70, left: links + 50, right: p ? 350 : 60 };
    if (b[0] === b[2] && b[1] === b[3]) map.easeTo({ center: [b[0], b[1]], zoom: Math.max(map.getZoom(), 17), duration: 350, padding: pad });
    else map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: pad, maxZoom: p ? 18 : 17, duration: 350 });
  }, [zone, parking, dag, type, map]); // eslint-disable-line react-hooks/exhaustive-deps

  // Labels op de kaart: in het overzicht één per zone (het dagtotaal), binnen een zone één per parking.
  useEffect(() => {
    if (!map) return undefined;
    const lijst = [];
    if (uit.has('parking')) { /* parkings verborgen: geen aantallen op de kaart */ }
    else if (g) for (const q of g.parkings) { if (q.pos) lijst.push({ pos: q.pos, tekst: plaats(q), kleur: g.kleur, aan: q.it.id === parking, klik: () => kiesParking(q, false) }); }
    else for (const x of groepen) {
      const ps = x.parkings.filter((q) => q.pos); if (!ps.length) continue;
      lijst.push({ pos: [ps.reduce((t, q) => t + q.pos[0], 0) / ps.length, ps.reduce((t, q) => t + q.pos[1], 0) / ps.length], tekst: g0(som(vast(x.parkings))), kleur: x.kleur, aan: false, klik: () => kiesZone(x.id) });
    }
    for (const x of r.ingangen || []) if (!uit.has('ingang') && (!focus || focus.has(x.it.id))) lijst.push({ pos: x.pos, tekst: x.naam, kleur: '#022056', aan: false, ingang: true, klik: () => {} });
    markers.current = lijst.map((x) => { const e = label(x.tekst, x.kleur, x.aan); if (x.ingang) e.classList.add('ingang'); e.addEventListener('click', (ev) => { ev.stopPropagation(); x.klik(); }); return new maplibregl.Marker({ element: e }).setLngLat(x.pos).addTo(map); });
    return () => { for (const m of markers.current) m.remove(); markers.current = []; };
  }, [map, groepen, zone, parking, uit]); // eslint-disable-line react-hooks/exhaustive-deps

  const kiesDag = (id) => { setDag(id); setMatOpen(false); };
  const dagTabs = perDag.map((d) => { const w = wagens(openOp(d.r)); return { ...d, n: som(vast(w)), tbc: tbcVan(w), parkings: w.length, zones: new Set(w.map((q) => q.groep || 'zonder')).size }; });
  const urenOp = (q, d) => q.mob.dagen?.[d]?.uren || '';
  const onderRegel = (q) => [q.mob.doelgroep, q.mob.opstap ? `Opstap ${q.mob.opstap}` : null].filter(Boolean).join(' · ');
  const compact = (q) => [q.mob.type || (teltAls(q) !== 'wagens' ? EENHEID[teltAls(q)] : ''), q.mob.doelgroep, urenOp(q, dag)].filter(Boolean).join(' · ');
  const zoneEenheid = (x) => { const s = new Set(x.parkings.map((q) => teltAls(q))); return s.size === 1 && !s.has('wagens') ? EENHEID[[...s][0]] : ''; };
  const zoneInfo = (x) => { const uren = [...new Set(x.shuttles.map((y) => mobVan(y.it)?.uren).filter(Boolean))][0]; return [hoofdletter(x.afrit), uren ? `Shuttle ${uren}` : null].filter(Boolean).join(' · '); };
  const contact = p?.it.velden?.mob_contact || null;
  const pg = p ? r.groepen.find((x) => x.id === p.groep) : null;
  const feiten = p ? [
    ['Voor', p.mob.doelgroep],
    ['Afrit', hoofdletter(pg?.afrit)],
    ['Aanrijroute', (p.routes || []).map((x) => `${x.naam} (${g0(x.km, 1)} km)`).join(', ')],
    ['Opstappunt', p.mob.opstap],
    ['Ingang', p.ingang ? [p.ingang.naam, p.ingang.eventzone?.naam].filter(Boolean).join(' · ') : ''],
    ['Shuttle', [...new Set((p.shuttles || []).map((x) => mobVan(x.it)?.uren).filter(Boolean))].join(', ')],
    ...(p.looproutes || []).map((x) => [x.wijze === 'fiets' ? 'Fiets' : 'Te voet', loopTekst(x).split(' · ').slice(1).join(' · ') + ((r.ingangen || []).find((q) => q.it.id === x.naar) ? ` naar ${(r.ingangen || []).find((q) => q.it.id === x.naar).naam}` : '')]),
    ['Steward', p.mob.steward],
  ].filter((f) => f[1]) : [];

  const kop = (
    <div className="kop">
      <div className="boven">
        <strong>Mobiliteit{dagNaam ? ` · ${dagNaam}` : ''}</strong>
        {onSluit && <button className="fm-x" aria-label="Sluiten" onClick={onSluit}><Icoon naam="sluit" maat={14} /></button>}
      </div>
      {dagTabs.length > 0 && (
        <div className="dagen" role="group" aria-label="Dag">
          {dagTabs.map((d) => (
            <button key={d.id} type="button" className={dag === d.id ? 'aan' : ''} aria-pressed={dag === d.id} onClick={() => kiesDag(d.id)}>
              <span>{d.naam}</span><b>{g0(d.n)}</b><small>{d.tbc > 0 ? `+ ${g0(d.tbc)} TBC · ` : ''}{d.parkings} {d.parkings === 1 ? 'Parking' : 'Parkings'}{gsm || d.tbc > 0 ? '' : ` open · ${d.zones} ${d.zones === 1 ? 'Zone' : 'Zones'}`}</small>
            </button>
          ))}
        </div>
      )}
      {types.length > 1 && (
        <div className="types" role="group" aria-label="Type parking">
          {!gsm && <span className="t">Type</span>}
          {['alle', ...types].map((t) => (
            <button key={t} type="button" className={type === t ? 'aan' : ''} aria-pressed={type === t} onClick={() => { setType(t); setParking(null); }}>{t === 'alle' ? 'Alle types' : t} <b>{g0(som(vast(wagens(openOp(r))).filter((q) => t === 'alle' || (q.mob.type || '') === t)))}</b></button>
          ))}
        </div>
      )}
    </div>
  );

  // Per doelgroep: wat er die dag verwacht wordt tegenover wat er beschikbaar is (politie en stad kijken hier eerst naar).
  const metVerwacht = r.perDoelgroep.some((x) => x.verwacht > 0);
  // Een blauwe balk die een blok open- en dichtklapt: enkel de titel, het pijltje rechts.
  const balk = (titel, open, wissel, extra = null) => (
    <div style={{ display: 'flex', alignItems: 'center', background: '#022056', color: '#fff', borderBottom: '1px solid #011539' }}>
      <button type="button" aria-expanded={open} onClick={wissel} style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 10, minHeight: 40, padding: '0 16px 0 20px', border: 0, background: 'none', color: '#fff', font: 'inherit', fontWeight: 600, fontSize: 13, cursor: 'pointer', textAlign: 'left' }}>
        <span style={{ flex: 1 }}>{titel}</span>
        <span style={{ display: 'inline-flex', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}><Icoon naam="pijlomlaag" maat={16} /></span>
      </button>
      {extra}
    </div>
  );
  const doelgroepen = dag && r.perDoelgroep.length > 0 && !zone && !parking ? (
    <div className="voorwie" data-open={voorWieOpen ? '1' : '0'}>
      {balk(`Voor wie${dagNaam ? ` op ${dagNaam}` : ''}`, voorWieOpen, () => setVoorWieOpen((o) => !o))}
      {voorWieOpen && <div className={`vk${metVerwacht ? '' : ' kort'}`}><span /> {metVerwacht && <span className="r">Verwacht</span>}<span className="r">Beschikbaar</span>{metVerwacht && <span className="r">Over</span>}</div>}
      {voorWieOpen && r.perDoelgroep.map((x) => { const over = x.verwacht > 0 ? x.plaatsen - x.verwacht : null; return [
        <div key={x.naam} className={`vr${metVerwacht ? '' : ' kort'}`}>
          <span><b>{x.naam}</b><small> {x.n} {x.n === 1 ? 'Parking' : 'Parkings'}</small></span>
          {metVerwacht && <span className="r">{x.verwacht > 0 ? g0(x.verwacht) : ''}</span>}
          <span className="r"><b>{g0(x.plaatsen)}</b></span>
          {metVerwacht && <span className={`r${over != null && over < 0 ? ' tekort' : ''}`}>{over == null ? '' : over < 0 ? `${g0(-over)} te weinig` : g0(over)}</span>}
        </div>,
        ...(x.leden && rAlle.samenDeel ? x.leden.map((y) => (
          <div key={`${x.naam}/${y.naam}`} className={`vr deel${metVerwacht ? '' : ' kort'}`}>
            <span style={{ paddingLeft: 16 }}>{y.naam}<small> {y.n} {y.n === 1 ? 'Parking' : 'Parkings'}</small></span>
            {metVerwacht && <span className="r" />}
            <span className="r">{g0(y.plaatsen)}</span>
            {metVerwacht && <span className="r" />}
          </div>
        )) : []),
      ]; })}
    </div>
  ) : null;

  // Wat zie je: de soorten aan en uit, voor de gekozen zone of voor alles.
  const actief = soortenHier.filter(([k]) => !uit.has(k));
  const soortenBlok = soortenHier.length > 1 || uitNiet > 0 ? (gsm ? (
    <div role="group" aria-label="Wat zie je" style={{ display: 'flex', gap: 8, padding: '8px 12px', overflowX: 'auto', borderBottom: '1px solid #E4E7EC', background: '#fff' }}>
      {[['', 'Alles'], ...soortenHier].map(([k, n]) => { const aan = k ? actief.length === 1 && actief[0][0] === k : uit.size === 0; return <button key={k || 'alles'} type="button" aria-pressed={aan} onClick={() => (k ? enkel(k) : setUit(new Set()))} style={{ height: 34, padding: '0 12px', flex: 'none', whiteSpace: 'nowrap', font: 'inherit', fontWeight: 600, border: `1px solid ${aan ? '#101828' : '#C4CAD4'}`, background: aan ? '#101828' : '#fff', color: aan ? '#fff' : '#101828', borderRadius: 0 }}>{n.split(' en ')[0]}</button>; })}
    </div>
  ) : (
    <div style={{ borderBottom: '1px solid #E4E7EC', background: '#fff' }}>
      {balk(`Wat zie je${g ? ` van zone ${g.naam}` : p ? ` van ${p.naam}` : ''}`, soortOpen, () => setSoortOpen((o) => !o), uitNiet > 0 ? <button type="button" onClick={() => setUit(new Set())} style={{ border: 0, background: 'none', font: 'inherit', fontSize: 12.5, color: '#fff', textDecoration: 'underline', cursor: 'pointer', padding: '0 16px', flex: 'none' }}>Alles tonen</button> : null)}
      {soortOpen && soortenHier.map(([k, n]) => { const aan = !uit.has(k); const alleen = aan && actief.length === 1; return (
        <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 16px', borderTop: '1px solid #EEF0F3' }}>
          <span style={{ flex: 1, fontWeight: aan ? 600 : 400, color: aan ? '#101828' : '#5B6472' }}>{n}</span>
          <span style={{ color: '#5B6472', fontSize: 12 }}>{g0(soortTel[k])}</span>
          <button type="button" onClick={() => enkel(k)} style={{ border: 0, background: 'none', font: 'inherit', fontSize: 12, color: alleen ? '#101828' : '#0B5FD0', fontWeight: alleen ? 700 : 400, cursor: 'pointer', padding: 0 }}>{alleen ? 'Alles tonen' : 'Enkel dit'}</button>
          <button type="button" role="switch" aria-checked={aan} aria-label={n} onClick={() => wissel(k)} style={{ width: 40, height: 22, border: `2px solid ${aan ? '#101828' : '#98A2B3'}`, background: aan ? '#101828' : '#fff', position: 'relative', padding: 0, flex: 'none', borderRadius: 11, cursor: 'pointer' }}><span style={{ borderRadius: '50%', position: 'absolute', top: 2, left: aan ? 20 : 2, width: 14, height: 14, background: aan ? '#fff' : '#98A2B3', transition: 'left .15s' }} /></button>
        </div>
      ); })}
    </div>
  )) : null;

  const lijst = (
    <div className="lijst">
      {groepen.map((x) => {
        const dim = zone && zone !== x.id; const eenh = zoneEenheid(x);
        return (
          <div key={x.id} className={`zone${dim ? ' dim' : ''}`} style={{ borderLeftColor: x.kleur }}>
            <button type="button" className="zonekop" aria-pressed={zone === x.id} onClick={() => kiesZone(x.id)}>
              <b>{x.naam}</b>
              <span className="info">{zoneInfo(x)}</span>
              <span className="aantal">{x.parkings.length} {x.parkings.length === 1 ? 'Parking' : 'Parkings'}</span>
              <span className="cap">{g0(som(vast(x.parkings)))}{tbcVan(x.parkings) > 0 ? <small><Icoon naam="plus" maat={14} /> {g0(tbcVan(x.parkings))} TBC</small> : eenh ? <small>{eenh}</small> : null}</span>
            </button>
            {!dim && x.parkings.map((q) => (
              <button key={q.it.id} type="button" ref={(e) => { if (e) rijen.current.set(q.it.id, e); else rijen.current.delete(q.it.id); }} className={`rij${parking === q.it.id ? ' aan' : ''}${isTbc(q) ? ' tbc' : ''}`} aria-pressed={parking === q.it.id} onClick={() => (parking === q.it.id && !gsm ? setParking(null) : kiesParking(q))}>
                <span className="naam"><span>{q.namen || q.naam}{isTbc(q) ? <i className="tbc">TBC</i> : null}</span><small className="breed">{onderRegel(q)}</small><small className="smal">{compact(q)}</small></span>
                <span className="kol">{q.mob.type || (teltAls(q) !== 'wagens' ? EENHEID[teltAls(q)] : '')}</span>
                <span className="kol uren">{urenOp(q, dag) || (dag ? 'Open' : '')}</span>
                <span className="cap">{plaats(q)}</span>
              </button>
            ))}
          </div>
        );
      })}
      {!groepen.length && <div className="leeg">Geen open parkings{dagNaam ? ` op ${dagNaam}` : ''}.</div>}
      <div className="voet">TBC = Nog te bevestigen; die plaatsen staan apart en zitten niet in het totaal. ± = Geschat uit de oppervlakte, nog geen vast aantal ingevuld. Fietsen, bussen en campers tellen niet mee in het dagtotaal voor wagens.</div>
    </div>
  );

  const info = p && (!gsm || scherm === 'kaart') ? (
    <div ref={kader} className={`fm-mobinfo${gsm ? ' gsm' : ''}`} style={{ borderTopColor: kleurVan(p) }}>
      <div className="boven">
        <div className="titel"><b>{p.namen || p.naam}</b><small>{[pg ? `Zone ${pg.naam}` : null, p.mob.type, isTbc(p) ? 'TBC, nog te bevestigen' : null].filter(Boolean).join(' · ')}</small></div>
        <button className="fm-x" aria-label="Detail sluiten" onClick={() => setParking(null)}><Icoon naam="sluit" maat={14} /></button>
      </div>
      <div className="cap"><b>{plaats(p)}</b><span>{EENHEID[teltAls(p)]}{dagNaam ? ` op ${dagNaam}` : ''}{gsm && urenOp(p, dag) ? ` · ${urenOp(p, dag)}` : ''}</span>{gsm && <button type="button" className="meer" aria-expanded={infoOpen} onClick={() => setInfoOpen((x) => !x)}>{infoOpen ? 'Minder' : 'Meer info'}</button>}</div>
      {(!gsm || infoOpen) && <>
      {perDag.length > 0 && (
        <div className="week">
          {perDag.map((d) => { const x = d.r.parkingVan.get(p.it.id); const open = x && !x.dicht; const anders = perDag.some((y) => y.r.parkingVan.get(p.it.id)?.mob.dagFunctie); return (
            <button key={d.id} type="button" className={`${dag === d.id ? 'nu' : ''}${open ? '' : ' dicht'}`} aria-pressed={dag === d.id} onClick={() => kiesDag(d.id)}>
              <span>{d.naam}</span>{open && anders ? <i>{[x.mob.doelgroep, x.mob.type].filter(Boolean).join(' · ')}</i> : null}<span>{open ? urenOp(p, d.id) || 'Open' : 'Dicht'}</span>
            </button>
          ); })}
        </div>
      )}
      {feiten.length > 0 && <dl>{feiten.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
      {contact && (contact.naam || contact.tel || contact.mail || contact.notitie) && (
        <dl className="contact">
          {contact.naam && <div><dt>Eigenaar</dt><dd>{contact.naam}</dd></div>}
          {contact.tel && <div><dt>Telefoon</dt><dd><a href={`tel:${String(contact.tel).replace(/[^\d+]/g, '')}`}>{contact.tel}</a></dd></div>}
          {contact.mail && <div><dt>E-mail</dt><dd><a href={`mailto:${contact.mail}`}>{contact.mail}</a></dd></div>}
          {contact.notitie && <div><dt>Opmerking</dt><dd>{contact.notitie}</dd></div>}
        </dl>
      )}
      {p.materiaal.length > 0 && <button type="button" className="mat" aria-expanded={matOpen} onClick={() => setMatOpen((x) => !x)}>{matOpen ? 'Verberg materiaallijst' : 'Toon materiaallijst'}</button>}
      {matOpen && p.materiaal.length > 0 && (
        <div className="matlijst">{p.materiaal.map((x) => <div key={x.el?.id || x.naam}><span>{x.naam}</span><b>{g0(x.stuks)}{x.meter > 0 ? ` · ${g0(x.meter)} m` : ''}</b></div>)}</div>
      )}
      </>}
    </div>
  ) : null;

  if (gsm) {
    return (
      <>
        <div ref={paneel} className={`fm-mobdeel3 gsm ${scherm}`}>
          {kop}
          {soortenBlok}
          {scherm === 'lijst' && doelgroepen}
          {scherm === 'lijst' && lijst}
        </div>
        {info}
        <div className="fm-mobwissel" role="group" aria-label="Weergave">
          <button type="button" className={scherm === 'lijst' ? 'aan' : ''} aria-pressed={scherm === 'lijst'} onClick={() => setScherm('lijst')}>Lijst</button>
          <button type="button" className={scherm === 'kaart' ? 'aan' : ''} aria-pressed={scherm === 'kaart'} onClick={() => setScherm('kaart')}>Kaart</button>
        </div>
      </>
    );
  }
  return (
    <>
      <div ref={paneel} className="fm-mobdeel3">
        {kop}
        {soortenBlok}
        {doelgroepen}
        <div className="kolkop"><span>Parking</span><span>Type</span><span>Open</span><span className="cap">Capaciteit</span></div>
        {lijst}
      </div>
      {info}
    </>
  );
}
