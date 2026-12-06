'use client';

// Deellink "Mobiliteit" (politie, stad, busbedrijf, stewards): kerncijfers, parkings per doelgroep met hun plaatsen,
// shuttles met hun capaciteit en fietsstallingen. Op de kaart een bolletje per parking (aantal plaatsen, in de
// kleur van de doelgroep), per halte en per stalling; een klik zoomt erop in.
import { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import './kaartwerker';
import { mobBerekening, mobVan, teltAls } from './mobiliteit';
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

export default function MobiliteitDeel({ r: rAlle, map, gsm = false, onSluit }) {
  const [tab, setTab] = useState('parkeren'); const [dicht, setDicht] = useState(() => new Set());
  const [dag, setDag] = useState(null);
  const perDag = rAlle.perDag || [];
  const r = perDag.find((d) => d.id === dag)?.r || rAlle; // de cijfers van de gekozen dag
  const paneel = useRef(null);
  const markers = useRef([]);
  const naar = (geoms) => {
    if (!map) return; const b = bbox(geoms.filter(Boolean)); if (!b) return;
    if (b[0] === b[2] && b[1] === b[3]) map.easeTo({ center: [b[0], b[1]], zoom: Math.max(map.getZoom(), 18), duration: 400 });
    else map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: gsm ? 60 : { top: 80, bottom: 80, left: (paneel.current?.offsetWidth || 380) + 40, right: 60 }, maxZoom: 20, duration: 400 });
  };
  const kleurVan = (p) => r.groepen.find((g) => g.id === p.groep)?.kleur || '#686D76';

  useEffect(() => {
    if (!map) return undefined;
    for (const m of markers.current) m.remove(); markers.current = [];
    const zet = (pos, tekst, kleur, geom) => { if (!pos) return; const e = bol(tekst, kleur); e.addEventListener('click', (ev) => { ev.stopPropagation(); naar([geom]); }); markers.current.push(new maplibregl.Marker({ element: e }).setLngLat(pos).addTo(map)); };
    if (tab === 'parkeren') for (const p of r.parkings) zet(p.pos, p.dicht ? '×' : g0(p.plaatsen), p.dicht ? '#9CA3AF' : kleurVan(p), p.it.geometrie);
    if (tab === 'shuttle') for (const h of r.haltes) zet(h.pos, 'H', '#0EA5E9', h.it.geometrie);
    if (tab === 'fiets') for (const s of r.stallingen) zet(s.pos, g0(s.plaatsen), '#16A34A', s.it.geometrie);
    return () => { for (const m of markers.current) m.remove(); markers.current = []; };
  }, [map, r, tab]); // eslint-disable-line react-hooks/exhaustive-deps

  const wissel = (k) => setDicht((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const parkingRij = (p) => (
    <button key={p.it.id} className="fm-stroomkaart" onClick={() => naar(p.delen.map((x) => x.it.geometrie))}>
      <span className="nr" style={{ background: kleurVan(p) }}>{g0(p.plaatsen)}</span>
      <span className="tekst"><b>{p.naam}</b><span>{[`${p.bron === 'geschat' ? 'geschat uit de oppervlakte' : p.bron === 'geteld' ? 'getelde plaatsen' : p.bron === 'opgegeven' ? 'opgegeven' : p.bron}`, p.mob.open ? `open ${p.mob.open}` : null, p.mob.steward ? `steward ${p.mob.steward}` : null, ...p.materiaal.map((x) => `${g0(x.stuks)} × ${x.naam}${x.meter > 0 ? ` (${g0(x.meter)} m)` : ''}`)].filter(Boolean).join(' · ')}</span></span>
    </button>
  );
  const groep = (k, kop, n, rijen, kleur) => {
    const toe = dicht.has(k);
    return (
      <div key={k} className="fm-stroomzone">
        <button type="button" className="fm-stroomzone-kop" aria-expanded={!toe} onClick={() => wissel(k)}>
          <span className={`pijl${toe ? '' : ' open'}`}>›</span>{kleur && <span className="fm-mobstip" style={{ background: kleur }} />}<b>{kop}</b><span className="tel">{n}</span>
        </button>
        {!toe && rijen}
      </div>
    );
  };

  return (
    <div ref={paneel} className={`fm-zwevend fm-stroomdeel fm-mobdeel${gsm ? ' gsm lijst' : ''}`}>
      <div className="fm-stroomdeel-kop"><strong>Mobiliteit</strong><button className="fm-x" aria-label="Sluiten" onClick={onSluit}>×</button></div>
      {perDag.length > 0 && (
        <div className="fm-mobdagtabs" role="group" aria-label="Dag" style={{ margin: '0 12px 10px' }}>
          {[{ id: null, naam: 'Alle dagen', r: rAlle }, ...perDag].map((d) => (
            <button key={d.id || 'alle'} type="button" className={dag === d.id ? 'aan' : ''} aria-pressed={dag === d.id} onClick={() => setDag(d.id)}><small>{d.naam}</small><b>{g0(d.r.plaatsen - d.r.plaatsenGeschat)}</b></button>
          ))}
        </div>
      )}
      <div className="fm-stroomsom">
        <div><b>{g0(r.plaatsen - r.plaatsenGeschat)}</b><span>plaatsen voor wagens{dag ? ` op ${(perDag.find((d) => d.id === dag)?.naam || '').toLowerCase()}` : ''}</span></div>
        {r.perDoelgroep.slice(0, 3).map((x) => <div key={x.naam}><b>{g0(x.plaatsen)}</b><span>{x.naam}</span></div>)}
        {r.andere.map((x) => <div key={x.k}><b>{g0(x.plaatsen)}</b><span>{x.naam.toLowerCase()}</span></div>)}
      </div>
      <div className="fm-stroomtabs" role="tablist">
        {[['parkeren', 'Parkings', r.parkings.length], ['shuttle', 'Shuttle', r.shuttles.length], ['fiets', 'Fiets', r.stallingen.length]].map(([k, t, n]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'aan' : ''} onClick={() => setTab(k)}>{t} <span>{n}</span></button>
        ))}
      </div>
      {tab === 'parkeren' && (() => {
        // Eén tabel: per zone een kop met haar totaal per dag, daaronder haar parkings met per dag de status.
        const eenheid = (p) => ({ wagens: '', fietsen: ' fietsen', bussen: ' bussen', campers: ' campers' }[teltAls(p)]);
        const cel = (p, d) => { const q = d.r.parkingVan.get(p.it.id); const uren = p.mob.dagen?.[d.id]?.uren; if (!q || q.dicht) return <span className="dicht">dicht</span>; return <><b>{q.bron === 'geschat' ? `± ${g0(q.plaatsen)}` : g0(q.plaatsen)}</b>{uren ? <small>{uren}</small> : null}</>; };
        const rijen = (lijst) => lijst.map((p) => (
          <tr key={p.it.id} className="rij" onClick={() => naar(p.delen.map((x) => x.it.geometrie))}>
            <td className="naam"><b>{p.naam}</b><small>{[p.mob.type, p.mob.doelgroep, p.delen.length > 1 ? `${p.delen.length} delen` : null, p.mob.steward ? `steward ${p.mob.steward}` : null].filter(Boolean).join(' · ')}{eenheid(p) ? ` ·${eenheid(p)}` : ''}</small></td>
            {perDag.length ? perDag.map((d) => <td key={d.id} className={`dag${dag === d.id ? ' nu' : ''}`}>{cel(p, d)}</td>) : <td className="dag"><b>{g0(p.plaatsen)}</b></td>}
            <td className="extra">{p.mob.opstap || ''}</td>
          </tr>
        ));
        const zoneKop = (g) => (
          <tr key={`z${g.id}`} className="zone">
            <td className="naam"><span className="fm-mobstip" style={{ background: g.kleur }} /><b>{g.naam}</b><small>{[g.afrit, g.routes.length ? g.routes.map((x) => x.naam).join(', ') : null, [...new Set(g.shuttles.map((x) => mobVan(x.it)?.uren).filter(Boolean))].map((u) => `shuttle ${u}`).join(', ') || null].filter(Boolean).join(' · ')}</small></td>
            {perDag.length ? perDag.map((d) => <td key={d.id} className={`dag${dag === d.id ? ' nu' : ''}`}><b>{g0(d.r.groepen.find((x) => x.id === g.id)?.plaatsen || 0)}</b></td>) : <td className="dag"><b>{g0(g.plaatsen)}</b></td>}
            <td className="extra" />
          </tr>
        );
        return (
          <div className="fm-mobtabelwrap">
            <table className="fm-mobtabel">
              <thead><tr><th>Zone en parking</th>{perDag.length ? perDag.map((d) => <th key={d.id} className={`dag${dag === d.id ? ' nu' : ''}`}>{d.naam}</th>) : <th className="dag">Plaatsen</th>}<th>Opstappunt shuttle</th></tr></thead>
              <tbody>
                {rAlle.groepen.filter((g) => g.parkings.length).flatMap((g) => [zoneKop(g), ...rijen(g.parkings)])}
                {rAlle.zonderGroep.length > 0 && [<tr key="zz" className="zone"><td className="naam"><b>Zonder zone</b></td>{(perDag.length ? perDag : [0]).map((d, k) => <td key={k} className="dag" />)}<td className="extra" /></tr>, ...rijen(rAlle.zonderGroep)]}
              </tbody>
            </table>
            {!rAlle.parkings.length && <div className="fm-sub" style={{ padding: '10px 12px' }}>Nog geen parkings.</div>}
            <div className="fm-sub" style={{ padding: '8px 12px' }}>Klik op een parking om ze op de kaart te zien. ± = geschat uit de oppervlakte.</div>
          </div>
        );
      })()}
      {tab === 'shuttle' && (
        <>
          {r.shuttles.map((s) => (
            <button key={s.it.id} className="fm-stroomkaart" onClick={() => naar([s.it.geometrie])}>
              <span className="nr" style={{ background: '#0EA5E9' }}>{s.perUur ? g0(s.perUur) : '?'}</span>
              <span className="tekst"><b>{s.naam}</b><span>{[s.perUur ? `${g0(s.perUur)} per uur` : 'capaciteit nog in te vullen', s.bussen ? `${s.bussen} bussen` : null, s.interval ? `om de ${g0(s.interval, 1)} min` : null, s.rit ? `rit ${g0(s.rit)} min` : null, `${g0(s.km, 1)} km`].filter(Boolean).join(' · ')}</span></span>
            </button>
          ))}
          {r.bezoekers != null && <div className="fm-sub" style={{ padding: '8px 12px' }}>Nodig op het drukste moment: {g0(r.bezoekers)} per uur{r.perUur ? ` · ${r.perUur >= r.bezoekers ? 'gehaald' : `${g0(r.bezoekers - r.perUur)} te weinig`}` : ''}</div>}
          {r.haltes.length > 0 && groep('haltes', 'Haltes', r.haltes.length, r.haltes.map((h) => <button key={h.it.id} className="fm-stroomkaart" onClick={() => naar([h.it.geometrie])}><span className="nr" style={{ background: '#0EA5E9' }}>H</span><span className="tekst"><b>{h.naam}</b></span></button>), null)}
          {!r.shuttles.length && !r.haltes.length && <div className="fm-sub" style={{ padding: '10px 12px' }}>Nog geen shuttles.</div>}
        </>
      )}
      {tab === 'fiets' && (
        <>
          {r.stallingen.map((s) => (
            <button key={s.it.id} className="fm-stroomkaart" onClick={() => naar([s.it.geometrie])}>
              <span className="nr" style={{ background: '#16A34A' }}>{g0(s.plaatsen)}</span>
              <span className="tekst"><b>{s.naam}</b><span>{s.zelf != null ? 'opgegeven' : 'getelde rekken'}</span></span>
            </button>
          ))}
          <div className="fm-sub" style={{ padding: '8px 12px' }}>{r.rekken.length} rekken · {g0(r.rekken.reduce((t, x) => t + x.fietsen, 0))} fietsen</div>
        </>
      )}
    </div>
  );
}
