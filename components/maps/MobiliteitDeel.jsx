'use client';

// Deellink "Mobiliteit" (politie, stad, busbedrijf, stewards): kerncijfers, parkings per doelgroep met hun plaatsen,
// shuttles met hun capaciteit en fietsstallingen. Op de kaart een bolletje per parking (aantal plaatsen, in de
// kleur van de doelgroep), per halte en per stalling; een klik zoomt erop in.
import { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import './kaartwerker';
import { mobBerekening, mobVan, teltAls, zoneFocus, parkingFocus } from './mobiliteit';
import { kader as bbox } from './geo';

const g0 = (x, d = 0) => Number(x || 0).toLocaleString('nl-BE', { maximumFractionDigits: d });

function bol(tekst, kleur) {
  const e = document.createElement('div');
  e.className = 'fm-stroombol groot'; e.style.background = kleur; e.textContent = tekst;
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
  return null;
}

export function useMobiliteit(data, items, elementenMap, lagenMap) {
  return useMemo(() => {
    if (!data?.link?.opties?.mobiliteit) return null;
    try {
      const r = mobBerekening({ plan: data.plan, items, lagenMap, elementenMap });
      // Per dag: de politie wil de status van elke parking en zone per dag zien.
      const perDag = (r.inst.dagen || []).map((d) => ({ ...d, r: mobBerekening({ plan: data.plan, items, lagenMap, elementenMap, dag: d.id }) }));
      return Object.assign(Object.create(r), { perDag });
    } catch (e) { console.warn('mobiliteit', e); return null; }
  }, [data, items, elementenMap, lagenMap]);
}

// Het scherm is in twee helften: links de info, rechts de kaart. De info heeft drie niveaus, zoals de werkplek:
// alle zones → één zone → één parking. De kaart kijkt mee: wat gekozen is blijft in kleur, de rest wordt grijs, en de
// routes en haltes van andere zones verdwijnen.
export default function MobiliteitDeel({ r: rAlle, map, gsm = false, onSluit, onFocus = null }) {
  const [dag, setDag] = useState(null);
  const [zone, setZone] = useState(null);     // gekozen zone (groep-id) of 'zonder'
  const [parking, setParking] = useState(null); // gekozen parking (id van het hoofdvlak)
  const paneel = useRef(null);
  const markers = useRef([]);
  const perDag = rAlle.perDag || [];
  const r = perDag.find((d) => d.id === dag)?.r || rAlle; // de cijfers van de gekozen dag
  const dagNaam = dag ? (perDag.find((d) => d.id === dag)?.naam || '') : '';
  const opDag = dagNaam ? ` op ${dagNaam.toLowerCase()}` : '';
  const g = zone && zone !== 'zonder' ? r.groepen.find((x) => x.id === zone) : null;
  // Met een gekozen dag telt alleen wat die dag open is: gesloten parkings en lege zones verdwijnen uit de lijst en van de kaart.
  const telt = (q) => !dag || !q.dicht;
  const zoneParkings = (zone === 'zonder' ? r.zonderGroep : g ? g.parkings : []).filter(telt);
  const dagKolommen = dag ? perDag.filter((d) => d.id === dag) : perDag;
  const p = parking ? r.parkings.find((x) => x.it.id === parking) : null;
  const kleurVan = (q) => r.groepen.find((x) => x.id === q.groep)?.kleur || '#686D76';
  const plaats = (q) => (q.dicht ? null : q.bron === 'geschat' ? `± ${g0(q.plaatsen)}` : g0(q.plaatsen));
  const eenheid = (q) => ({ wagens: 'plaatsen', fietsen: 'fietsplaatsen', bussen: 'bussen', campers: 'campers' }[teltAls(q)]);

  const naar = (geoms) => {
    if (!map) return; const b = bbox(geoms.filter(Boolean)); if (!b) return;
    const links = gsm ? 0 : (paneel.current?.offsetWidth || 0);
    if (b[0] === b[2] && b[1] === b[3]) map.easeTo({ center: [b[0], b[1]], zoom: Math.max(map.getZoom(), 17), duration: 400, padding: gsm ? 0 : { left: links } });
    else map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: gsm ? 60 : { top: 70, bottom: 70, left: links + 50, right: 60 }, maxZoom: 19, duration: 400 });
  };

  // Focus op de kaart: de gekozen parking of zone in kleur; zonegebieden nooit, andere routes en haltes niet.
  const focus = useMemo(() => (p ? parkingFocus(r, p.it.id) : g ? zoneFocus(r, g.id) : zone === 'zonder' ? new Set(r.zonderGroep.flatMap((q) => [...(parkingFocus(r, q.it.id) || [])])) : null), [r, p, g, zone]);
  useEffect(() => {
    if (!onFocus) return undefined;
    const weg = new Set();
    for (const it of r.items || []) { const m = mobVan(it); if (!m) continue; if (m.soort === 'zone') weg.add(it.id); else if (focus && ['aanrijroute', 'shuttle', 'halte'].includes(m.soort) && !focus.has(it.id)) weg.add(it.id); }
    for (const it of rAlle.items || []) { const m = mobVan(it); if (m && ['aanrijroute', 'shuttle', 'halte'].includes(m.soort) && !(r.items || []).includes(it)) weg.add(it.id); }
    if (dag) for (const q of r.parkings) { if (!q.dicht) continue; for (const d of q.delen) { weg.add(d.it.id); for (const w of d.wagenIds || []) weg.add(w); } for (const m of q.materiaal) for (const id of m.ids) weg.add(id); for (const [id, x] of r.nabijVan || []) if (x === q) weg.add(id); }
    onFocus(zone && !(focus && focus.size) ? new Set(['geen']) : focus, weg); // een zone zonder iets open die dag: de rest blijft grijs
    return () => onFocus(null, null);
  }, [focus, r, rAlle, dag]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!zone) { naar((r.items || []).filter((x) => mobVan(x) && mobVan(x).soort !== 'zone' && !(dag && r.parkingVan.get(x.id)?.dicht)).map((x) => x.geometrie)); return; } // overzicht: alles van die dag in beeld, naast het paneel
    if (!focus || !focus.size) return;
    const ids = focus; naar((r.items || []).filter((x) => ids.has(x.id) && mobVan(x)?.soort !== 'zone' && (p ? !['aanrijroute', 'shuttle'].includes(mobVan(x)?.soort) : true)).map((x) => x.geometrie));
  }, [zone, parking, dag, map]); // eslint-disable-line react-hooks/exhaustive-deps

  // Bolletjes op de kaart: het aantal plaatsen per parking (in de kleur van de zone); bij een zone alleen de hare.
  useEffect(() => {
    if (!map) return undefined;
    for (const m of markers.current) m.remove(); markers.current = [];
    const lijst = (zone ? zoneParkings : r.parkings).filter(telt);
    for (const q of lijst) {
      if (!q.pos) continue;
      const e = bol(q.dicht ? '×' : g0(q.plaatsen), q.dicht ? '#9CA3AF' : kleurVan(q));
      e.addEventListener('click', (ev) => { ev.stopPropagation(); setZone(q.groep && r.groepen.some((x) => x.id === q.groep) ? q.groep : 'zonder'); setParking(q.it.id); });
      markers.current.push(new maplibregl.Marker({ element: e }).setLngLat(q.pos).addTo(map));
    }
    return () => { for (const m of markers.current) m.remove(); markers.current = []; };
  }, [map, r, zone, dag]); // eslint-disable-line react-hooks/exhaustive-deps

  const dagCel = (q, d) => { const x = d.r.parkingVan.get(q.it.id); const uren = q.mob.dagen?.[d.id]?.uren; return x && !x.dicht ? <><b>{x.bron === 'geschat' ? `± ${g0(x.plaatsen)}` : g0(x.plaatsen)}</b>{uren ? <small>{uren}</small> : null}</> : <span className="dicht">dicht</span>; };
  const feit = (titel, waarde) => (waarde ? <div className="feit"><small>{titel}</small><b>{waarde}</b></div> : null);

  return (
    <div ref={paneel} className={`fm-mobdeel2${gsm ? ' gsm' : ''}`}>
      <div className="kop">
        <div className="titel">
          {zone ? <button type="button" className="terug" onClick={() => { if (p) setParking(null); else setZone(null); }}>‹ {p ? (g?.naam || 'Zonder zone') : 'Alle zones'}</button> : <small>Mobiliteit</small>}
          <strong>{p ? p.naam : g ? <><i style={{ background: g.kleur }} />{g.naam}</> : zone === 'zonder' ? 'Zonder zone' : 'Alle zones'}</strong>
        </div>
        <button className="fm-x" aria-label="Sluiten" onClick={onSluit}>×</button>
      </div>
      {perDag.length > 0 && (
        <div className="fm-mobdagtabs" role="group" aria-label="Dag">
          {[{ id: null, naam: 'Alle dagen', r: rAlle }, ...perDag].map((d) => {
            const n = p ? (() => { const x = d.r.parkingVan.get(p.it.id); return !x || x.dicht ? 'dicht' : g0(x.plaatsen); })() : g ? g0(d.r.groepen.find((x) => x.id === g.id)?.plaatsen || 0) : zone === 'zonder' ? g0(d.r.zonderGroep.reduce((t, x) => t + x.plaatsen, 0)) : g0(d.r.plaatsen - d.r.plaatsenGeschat);
            return <button key={d.id || 'alle'} type="button" className={dag === d.id ? 'aan' : ''} aria-pressed={dag === d.id} onClick={() => setDag(d.id)}><small>{d.naam}</small><b>{n}</b></button>;
          })}
        </div>
      )}
      <div className="inhoud">
        {!zone && (
          <>
            <div className="strook">
              <div className="groot"><b>{g0(r.plaatsen - r.plaatsenGeschat)}</b><span>plaatsen voor wagens{opDag}</span></div>
              {r.perDoelgroep.map((x) => <div key={x.naam}><b>{g0(x.plaatsen)}</b><span>{x.naam}</span></div>)}
              {r.andere.map((x) => <div key={x.k} className="licht"><b>{g0(x.plaatsen)}</b><span>{x.naam.toLowerCase()}</span></div>)}
            </div>
            <div className="blokkop"><span>Zones</span><small>Klik een zone voor haar parkings, route en shuttle</small></div>
            <div className="zones">
              {r.groepen.filter((x) => (dag ? x.parkings.some(telt) : x.parkings.length || x.routes.length || x.shuttles.length)).map((x) => {
                const uren = [...new Set(x.shuttles.map((y) => mobVan(y.it)?.uren).filter(Boolean))][0];
                return (
                  <button key={x.id} type="button" className={`zone${x.plaatsen ? '' : ' leeg'}`} style={{ borderLeftColor: x.kleur }} onClick={() => { setZone(x.id); setParking(null); }}>
                    <span className="naam"><b>{x.naam}</b><small>{[x.afrit, dag ? `${x.parkings.filter(telt).length} parking${x.parkings.filter(telt).length === 1 ? '' : 's'}` : `${x.parkings.length} parking${x.parkings.length === 1 ? '' : 's'}`, uren ? `shuttle ${uren}` : null].filter(Boolean).join(' · ')}</small></span>
                    <span className="cijfer"><b>{g0(x.plaatsen)}</b><small>{eenheidZone(x)}</small></span>
                  </button>
                );
              })}
              {r.zonderGroep.filter(telt).length > 0 && (
                <button type="button" className="zone" style={{ borderLeftColor: '#9CA3AF' }} onClick={() => { setZone('zonder'); setParking(null); }}>
                  <span className="naam"><b>Zonder zone</b><small>{r.zonderGroep.filter(telt).length} parkings</small></span>
                  <span className="cijfer"><b>{g0(r.zonderGroep.reduce((t, x) => t + x.plaatsen, 0))}</b><small>plaatsen</small></span>
                </button>
              )}
              {!r.parkings.length && <div className="leeg">Nog geen parkings.</div>}
            </div>
          </>
        )}

        {zone && !p && (
          <>
            {g && (
              <div className="feiten">
                {feit('Afrit snelweg', g.afrit)}
                {feit('Aanrijroute', g.routes.map((x) => `${x.naam} (${g0(x.km, 1)} km)`).join(', ') || `geen${opDag}`)}
                {feit('Shuttle', g.shuttles.length ? g.shuttles.map((x) => [x.naam, mobVan(x.it)?.uren, x.perUur ? `${g0(x.perUur)} p/u` : null].filter(Boolean).join(' · ')).join(', ') : `geen${opDag}`)}
                {feit('Opstappunten', [...new Set(g.parkings.map((q) => q.mob.opstap).filter(Boolean))].join(', '))}
              </div>
            )}
            <div className="blokkop"><span>Parkings</span><small>{dag ? `${zoneParkings.length} open${opDag}` : `${zoneParkings.length} in deze zone`}</small></div>
            <table className="fm-mobtabel">
              <thead><tr><th>Parking</th>{dagKolommen.length ? dagKolommen.map((d) => <th key={d.id} className="dag">{d.naam}</th>) : <th className="dag">Plaatsen</th>}</tr></thead>
              <tbody>
                {zoneParkings.map((q) => (
                  <tr key={q.it.id} className="rij" onClick={() => setParking(q.it.id)}>
                    <td className="naam"><b>{q.naam}</b><small>{[q.mob.type, q.mob.doelgroep, teltAls(q) !== 'wagens' ? eenheid(q) : null, q.mob.opstap ? `opstap ${q.mob.opstap}` : null].filter(Boolean).join(' · ')}</small></td>
                    {dagKolommen.length ? dagKolommen.map((d) => <td key={d.id} className="dag">{dagCel(q, d)}</td>) : <td className="dag"><b>{plaats(q) || 'dicht'}</b></td>}
                  </tr>
                ))}
              </tbody>
            </table>
            {!zoneParkings.length && <div className="leeg">Geen open parkings in deze zone{opDag}.</div>}
            <div className="voet">Klik een parking voor het detail. ± = geschat uit de oppervlakte.</div>
          </>
        )}

        {p && (
          <>
            <div className="strook">
              <div className="groot"><b>{plaats(p) || 'dicht'}</b><span>{p.dicht ? `gesloten${opDag}` : `${eenheid(p)}${opDag}`}</span></div>
              {p.mob.type && <div><b>{p.mob.type}</b><span>type</span></div>}
              {p.mob.doelgroep && <div><b>{p.mob.doelgroep}</b><span>doelgroep</span></div>}
            </div>
            {perDag.length > 0 && (
              <>
                <div className="blokkop"><span>Per dag</span></div>
                <table className="fm-mobtabel">
                  <tbody>{dagKolommen.map((d) => { const x = d.r.parkingVan.get(p.it.id); const open = x && !x.dicht; return <tr key={d.id} className={dag === d.id ? 'nu' : ''}><td className="naam"><b>{d.naam}</b></td><td>{open ? p.mob.dagen?.[d.id]?.uren || 'open' : <span className="dicht">dicht</span>}</td><td className="dag">{open ? <b>{x.bron === 'geschat' ? `± ${g0(x.plaatsen)}` : g0(x.plaatsen)}</b> : ''}</td></tr>; })}</tbody>
                </table>
              </>
            )}
            <div className="feiten">
              {feit('Afrit snelweg', g?.afrit)}
              {feit('Aanrijroute', p.routes.map((x) => `${x.naam} (${g0(x.km, 1)} km)`).join(', '))}
              {feit('Opstappunt shuttle', p.mob.opstap)}
              {feit('Shuttle rijdt', [...new Set(p.shuttles.map((x) => mobVan(x.it)?.uren).filter(Boolean))].join(', '))}
              {feit('Steward', p.mob.steward)}
              {feit('Delen', p.delen.length > 1 ? `${p.delen.length} vlakken` : null)}
            </div>
            {p.materiaal.length > 0 && (
              <>
                <div className="blokkop"><span>Materiaal op de parking</span></div>
                <table className="fm-mobtabel"><tbody>{p.materiaal.map((x) => <tr key={x.el.id}><td className="naam"><b>{x.naam}</b></td><td className="dag"><b>{g0(x.stuks)}</b>{x.meter > 0 ? <small>{g0(x.meter)} m</small> : null}</td></tr>)}</tbody></table>
              </>
            )}
            {p.it.notitie && <div className="voet">{p.it.notitie}</div>}
          </>
        )}
      </div>
    </div>
  );
}
const eenheidZone = (x) => { const s = new Set(x.parkings.map((q) => teltAls(q))); return s.size === 1 ? ({ wagens: 'plaatsen', fietsen: 'fietsplaatsen', bussen: 'bussen', campers: 'campers' }[[...s][0]]) : 'plaatsen'; };
