'use client';

// Deellink "Mobiliteit" (politie, stad, busbedrijf, stewards): kerncijfers, parkings per doelgroep met hun plaatsen,
// shuttles met hun capaciteit en fietsstallingen. Op de kaart een bolletje per parking (aantal plaatsen, in de
// kleur van de doelgroep), per halte en per stalling; een klik zoomt erop in.
import { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import './kaartwerker';
import { mobBerekening, mobVan } from './mobiliteit';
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
    try { return mobBerekening({ plan: data.plan, items, lagenMap, elementenMap }); } catch (e) { console.warn('mobiliteit', e); return null; }
  }, [data, items, elementenMap, lagenMap]);
}

export default function MobiliteitDeel({ r, map, gsm = false, onSluit }) {
  const [tab, setTab] = useState('parkeren'); const [dicht, setDicht] = useState(() => new Set());
  const markers = useRef([]);
  const naar = (geoms) => {
    if (!map) return; const b = bbox(geoms.filter(Boolean)); if (!b) return;
    if (b[0] === b[2] && b[1] === b[3]) map.easeTo({ center: [b[0], b[1]], zoom: Math.max(map.getZoom(), 18), duration: 400 });
    else map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: gsm ? 60 : { top: 80, bottom: 80, left: 440, right: 80 }, maxZoom: 20, duration: 400 });
  };
  const kleurVan = (p) => r.groepen.find((g) => g.id === p.groep)?.kleur || '#686D76';

  useEffect(() => {
    if (!map) return undefined;
    for (const m of markers.current) m.remove(); markers.current = [];
    const zet = (pos, tekst, kleur, geom) => { if (!pos) return; const e = bol(tekst, kleur); e.addEventListener('click', (ev) => { ev.stopPropagation(); naar([geom]); }); markers.current.push(new maplibregl.Marker({ element: e }).setLngLat(pos).addTo(map)); };
    if (tab === 'parkeren') for (const p of r.parkings) zet(p.pos, g0(p.plaatsen), kleurVan(p), p.it.geometrie);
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
    <div className={`fm-zwevend fm-stroomdeel${gsm ? ' gsm lijst' : ''}`}>
      <div className="fm-stroomdeel-kop"><strong>Mobiliteit</strong><button className="fm-x" aria-label="Sluiten" onClick={onSluit}>×</button></div>
      <div className="fm-stroomsom">
        <div><b>{g0(r.plaatsen)}</b><span>parkeerplaatsen</span></div>
        <div><b>{r.nodig != null ? g0(r.nodig) : '–'}</b><span>nodig</span></div>
        <div><b>{r.perUur ? g0(r.perUur) : '–'}</b><span>shuttle per uur</span></div>
        <div><b>{g0(r.fietsen)}</b><span>fietsplaatsen</span></div>
      </div>
      <div className="fm-stroomtabs" role="tablist">
        {[['parkeren', 'Parkings', r.parkings.length], ['shuttle', 'Shuttle', r.shuttles.length], ['fiets', 'Fiets', r.stallingen.length]].map(([k, t, n]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'aan' : ''} onClick={() => setTab(k)}>{t} <span>{n}</span></button>
        ))}
      </div>
      {tab === 'parkeren' && (
        <>
          {r.groepen.map((g) => groep(g.id, `${g.naam} · ${g0(g.plaatsen)}${g.nodig != null ? ` / ${g0(g.nodig)}` : ''}${g.afrit ? ` · ${g.afrit}` : ''}`, g.parkings.length, [
            ...g.parkings.map(parkingRij),
            ...(g.los ? [<div key="los" className="fm-stroomkaart stil"><span className="nr" style={{ background: g.kleur }}>{g0(g.los)}</span><span className="tekst"><b>Wagens in de lagen</b><span>zonder parkingvlak</span></span></div>] : []),
          ], g.kleur))}
          {r.zonderGroep.length > 0 && groep('zonder', 'Zonder doelgroep', r.zonderGroep.length, r.zonderGroep.map(parkingRij), null)}
          {!r.parkings.length && !r.groepen.length && <div className="fm-sub" style={{ padding: '10px 12px' }}>Nog geen parkings.</div>}
        </>
      )}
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
