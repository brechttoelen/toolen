'use client';

// Deellink "Stroom": de lijst met stroompunten (generatoren, vaste aansluitingen) en binnenlocaties. Een punt openen
// toont wat er moet staan, wat mee moet, het aansluitschema en de aandachtspunten (zoals het stroomdossier, zonder
// controlelijst). "Toon op de kaart" zoomt in op dat net; de nummers staan als bolletjes op de kaart.
import { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import './kaartwerker';
import { berekenStroom } from './stroom';
import { dossierGegevens, meeRijen } from './stroomDossier';
import { kader as bbox } from './geo';
import * as turf from '@turf/turf';

const g1 = (x, d = 0) => Number(x || 0).toLocaleString('nl-BE', { maximumFractionDigits: d });
const basisId = (id) => String(id).split('#')[0];
const kaartUrl = (pos) => (pos ? `https://www.google.com/maps?q=${pos[1].toFixed(6)},${pos[0].toFixed(6)}` : null);
const KLEUR = { bron: '#15803D', vast: '#0F766E', zwaar: '#CA8A04', over: '#DC2626', kast: '#5B21B6', verbruiker: '#0369A1', tank: '#B45309', los: '#EA580C', plek: '#7C3AED' };
// Kleur van een stroompunt volgens zijn toestand: overbelast rood, zwaar belast geel, anders groen (vast: blauwgroen).
const puntKleur = (p) => (p.plek ? KLEUR.plek : p.procent > 100 ? KLEUR.over : p.procent > 80 ? KLEUR.zwaar : p.vast ? KLEUR.vast : KLEUR.bron);
const ERNST = { [KLEUR.over]: 4, [KLEUR.zwaar]: 3, [KLEUR.los]: 2 };
// Zone van een punt: het kleinste vlak in een laag "Zone…" waar het in ligt; anders de laag van het item.
function zonesVan(items, lagen) {
  const lagenMap = new Map((lagen || []).map((l) => [l.id, l]));
  const vlakken = items.filter((i) => i.geometrie?.type === 'Polygon' && /^zone/i.test(lagenMap.get(i.laag_id)?.naam || '') && (i.naam || '').trim())
    .map((i) => { try { return { naam: i.naam.trim(), f: turf.polygon(i.geometrie.coordinates), opp: turf.area(i.geometrie) }; } catch { return null; } }).filter(Boolean).sort((a, b) => a.opp - b.opp);
  return (pos, item) => {
    if (pos) for (const v of vlakken) { try { if (turf.booleanPointInPolygon(pos, v.f)) return v.naam; } catch { /* ongeldig vlak */ } }
    return lagenMap.get(item?.laag_id)?.naam || 'Overig';
  };
}

export function useStroomDossier(data, items, elementenMap) {
  return useMemo(() => {
    if (!data?.link?.opties?.stroom) return null;
    try {
      const stroom = berekenStroom(items, elementenMap, { gelijktijdigheid: data.plan?.instellingen?.stroom?.gelijktijdigheid ?? 0.8, vast: data.vast || [] });
      return { stroom, d: dossierGegevens({ stroom, items, elementenMap, plan: data.plan, fasen: [] }) };
    } catch (e) { console.warn('stroom', e); return null; }
  }, [data, items, elementenMap]);
}

function bolEl(tekst, kleur, groot) {
  const e = document.createElement('div');
  e.className = `fm-stroombol${groot ? ' groot' : ''}`; e.style.background = kleur; e.textContent = tekst;
  return e;
}

export default function StroomDeel({ sd, map, items, lagen = [], onSluit, onBinnen, gsm = false }) {
  const [open, setOpenS] = useState(null); // nr van het geopende punt (S1, B1)
  // Gsm: onderaan een blad dat lijst, detail of (na "Toon op de kaart") enkel een balkje toont.
  const [stand, setStand] = useState('lijst');
  const setOpen = (nr) => { setOpenS(nr); setStand(nr ? 'detail' : 'lijst'); };
  const [tab, setTab] = useState('punten'); const [alleenLos, setAlleenLos] = useState(false); const [dicht, setDicht] = useState(() => new Set()); const [zoomNr, setZoomNr] = useState(0);
  const markers = useRef([]);
  const { d } = sd;
  const punt = open ? d.punten.find((p) => p.nr === open) || d.binnen.find((b) => b.nr === open) : null;

  // Bolletjes op de kaart: alle stroompunten; van het geopende punt ook de kasten en verbruikers.
  useEffect(() => {
    if (!map) return undefined;
    for (const m of markers.current) m.remove();
    markers.current = [];
    const zet = (pos, tekst, kleur, groot, klik) => {
      if (!pos) return; const el = bolEl(tekst, kleur, groot);
      if (klik) el.addEventListener('click', (e) => { e.stopPropagation(); klik(); });
      markers.current.push(new maplibregl.Marker({ element: el, offset: groot ? [14, -14] : [10, -10] }).setLngLat(pos).addTo(map));
    };
    // Zonder open punt: bolletjes die op het scherm op elkaar liggen, worden één bolletje met het aantal
    // (in de kleur van het ergste erin); een klik zoomt erop in.
    const alle = [...d.punten.map((p) => ({ pos: p.pos, nr: p.nr, kleur: puntKleur(p), groot: true, klik: () => setOpen(p.nr) })),
      ...d.tanks.map((t) => ({ pos: t.pos, nr: t.nr, kleur: KLEUR.tank, groot: true })),
      ...(punt ? [] : (d.los || []).map((x) => ({ pos: x.pos, nr: x.nr, kleur: KLEUR.los, groot: false })))].filter((x) => x.pos);
    if (punt) for (const x of alle) zet(x.pos, x.nr, x.kleur, x.groot, x.klik);
    else {
      const groepen = [];
      for (const x of alle) {
        const pt = map.project(x.pos); const g = groepen.find((q) => Math.hypot(q.pt.x - pt.x, q.pt.y - pt.y) < 30);
        if (g) g.leden.push(x); else groepen.push({ pt, leden: [x] });
      }
      for (const g of groepen) {
        if (g.leden.length === 1) { const x = g.leden[0]; zet(x.pos, x.nr, x.kleur, x.groot, x.klik); continue; }
        const kleur = g.leden.map((x) => x.kleur).sort((a2, b2) => (ERNST[b2] || 0) - (ERNST[a2] || 0))[0];
        const xs = g.leden.map((x) => x.pos[0]); const ys = g.leden.map((x) => x.pos[1]);
        zet([xs.reduce((t, v) => t + v, 0) / xs.length, ys.reduce((t, v) => t + v, 0) / ys.length], String(g.leden.length), kleur, true, () => {
          if (Math.max(...xs) - Math.min(...xs) < 1e-6 && Math.max(...ys) - Math.min(...ys) < 1e-6) map.easeTo({ center: g.leden[0].pos, zoom: map.getZoom() + 2 });
          else map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: gsm ? 60 : { top: 80, bottom: 80, left: 440, right: 80 }, maxZoom: 21, duration: 400 });
        });
      }
    }
    if (punt && punt.rijen && !punt.host) {
      const gedaan = new Set();
      for (const r of punt.rijen) {
        const id = basisId(r.k.id); if (gedaan.has(id) || r.k.s.rol === 'bron' || r.k.item.velden?.binnen) continue; gedaan.add(id);
        const it = items.find((x) => x.id === id); const pos = it?.geometrie ? middenVan(it.geometrie) : null;
        zet(pos, r.code, r.k.s.rol === 'kast' ? KLEUR.kast : KLEUR.verbruiker, false, null);
      }
    }
    return () => { for (const m of markers.current) m.remove(); markers.current = []; };
  }, [map, d, open, zoomNr]); // eslint-disable-line react-hooks/exhaustive-deps
  // Bij in- of uitzoomen de bolletjes opnieuw samenvoegen.
  useEffect(() => { if (!map) return undefined; const z = () => setZoomNr(Math.round(map.getZoom() * 2)); map.on('zoomend', z); return () => map.off('zoomend', z); }, [map]);

  // Kerncijfers en de lijst per zone (inklapbaar).
  const zoneVan = useMemo(() => zonesVan(items, lagen), [items, lagen]);
  const som = useMemo(() => {
    const kva = d.punten.reduce((t, p) => t + (Number(p.kva) || Number(p.voorstelKva) || 0), 0);
    const kw = d.punten.reduce((t, p) => t + (Number(p.b?.kw) || 0), 0);
    const aan = d.punten.reduce((t, p) => t + p.rijen.filter((r) => r.k.s.rol === 'verbruiker' || r.k.s.rol === 'kast').length, 0);
    const los = (d.los || []).length; const alle = aan + (d.los || []).reduce((t, x) => t + x.aansl.length, 0);
    return { kva, kw, los, over: d.punten.filter((p) => p.procent > 100).length, pct: alle ? Math.round((aan / alle) * 100) : 100 };
  }, [d]);
  const aantalV = useMemo(() => { const ids = new Set(); for (const p of d.punten) for (const r of p.rijen) if (r.k.s.rol === 'verbruiker' || r.k.s.rol === 'kast') ids.add(basisId(r.k.id)); for (const x of d.los || []) ids.add(x.rol === 'binnen' ? x.nr : basisId(x.item.id)); for (const x of d.autonoom || []) ids.add(x.item.id); return ids.size; }, [d]);
  const zonesLijst = useMemo(() => {
    const m = new Map(); const voeg = (zone, el) => { if (!m.has(zone)) m.set(zone, []); m.get(zone).push(el); };
    if (tab === 'punten') {
      for (const p of d.punten) voeg(p.plek || p.b?.s?.plek ? 'Power plants' : p.vast ? 'Vaste aansluitingen' : zoneVan(p.pos, p.b.item), (
        <button key={p.nr} className="fm-stroomkaart" onClick={() => { setOpen(p.nr); toon(p); }}>
          <span className="nr" style={{ background: puntKleur(p) }}>{p.nr}</span>
          <span className="tekst"><b>{p.titel}</b><span>{p.plek ? (p.voorstelKva ? [`nodig ± ${p.voorstelKva} kVA`, `${g1(p.b?.belast, 1)} kW`, `${p.rijen.filter((r) => r.k.s.rol === 'verbruiker').length} verbruiker(s)`, 'generator nog te kiezen'].join(' · ') : 'nog niets aangesloten · generator nog te kiezen') : [p.lev, p.vast ? 'vaste aansluiting' : `${p.kva || '?'} kVA`, p.procent != null ? `${Math.round(p.procent)} % belast` : null, `${p.rijen.filter((r) => r.k.s.rol === 'verbruiker').length} verbruiker(s)`].filter(Boolean).join(' · ')}</span></span>
          {p.meldingen.some((m2) => m2.soort === 'fout') && <span className="fm-tag rood">let op</span>}
        </button>
      ));
      for (const t of d.tanks) voeg(zoneVan(t.pos, t.item), <div key={t.nr} className="fm-stroomkaart stil"><span className="nr" style={{ background: KLEUR.tank }}>{t.nr}</span><span className="tekst"><b>{t.titel}</b><span>{t.lev}</span></span></div>);
    } else {
      // Verbruikers: alles wat stroom nodig heeft onder elkaar, aangesloten (op welk stroompunt) of nog niet.
      const vlieg = (pos) => { if (map && pos) { if (gsm) setStand('kaart'); map.flyTo({ center: pos, zoom: Math.max(map.getZoom(), 19), duration: 400 }); } };
      const rijen = new Map();
      for (const p of d.punten) for (const r of p.rijen) {
        if (r.k.s.rol !== 'verbruiker' && r.k.s.rol !== 'kast') continue;
        if (r.k.item.velden?.binnen) continue; // binnen: per gebouw hieronder
        const id = basisId(r.k.id); const it = r.k.item;
        const x = rijen.get(id) || { id, el: r.k.el, naam: (it.naam || r.k.el?.naam || r.k.naam || '').trim() || 'Zonder naam', rol: r.k.s.rol, aansl: [], kw: 0, op: new Set(), los: false, pos: it.geometrie ? middenVan(it.geometrie) : null, item: it };
        x.aansl.push(`${r.k.s.ampere || '?'} A`); x.kw += Number(r.k.s.kw) || 0; x.op.add(p.nr); rijen.set(id, x);
      }
      for (const x of d.los || []) {
        if (x.rol === 'binnen') continue;
        const id = basisId(x.item.id); const y = rijen.get(id) || { id, el: x.el, naam: x.naam, rol: x.rol, aansl: [], kw: 0, op: new Set(), los: true, pos: x.pos, item: x.item };
        y.los = true; y.losTekst = x.aansluiting; y.kw += Number(x.kw) || 0; rijen.set(id, y);
      }
      for (const x of rijen.values()) {
        if (alleenLos && !x.los) continue;
        const tel = new Map(); for (const t of x.aansl) tel.set(t, (tel.get(t) || 0) + 1);
        const wat = [...[...tel].map(([t, c]) => (c > 1 ? `${c} × ${t}` : t)), x.losTekst].filter(Boolean).join(' + ');
        voeg(zoneVan(x.pos, x.item), (
          <button key={x.id} className="fm-stroomkaart" onClick={() => vlieg(x.pos)}>
            <span className={`fm-stroomstatus${x.los ? ' los' : ''}`} aria-label={x.los ? 'Nog aan te sluiten' : 'Aangesloten'} />
            <span className="tekst"><b>{x.naam}</b><span>{[x.el?.naam && x.el.naam !== x.naam ? x.el.naam : x.rol === 'kast' ? 'Kast' : null, wat || null, x.kw ? `${g1(x.kw, 1)} kW` : null].filter(Boolean).join(' · ')}</span>
              <span className={x.los ? 'los' : 'op'}>{x.los ? (x.op.size ? `deels op ${[...x.op].join(', ')} · rest nog aan te sluiten` : 'nog aan te sluiten') : `op ${[...x.op].join(', ')}`}</span></span>
          </button>
        ));
      }
      if (!alleenLos) for (const x of d.autonoom || []) voeg('Eigen generator', (
        <button key={x.item.id} className="fm-stroomkaart" onClick={() => vlieg(x.pos)}>
          <span className="fm-stroomstatus eigen" aria-label="Eigen generator" />
          <span className="tekst"><b>{x.naam}</b><span>{[x.el?.naam && x.el.naam !== x.naam ? x.el.naam : null, x.kva ? `eigen generator ${g1(x.kva, 1)} kVA` : 'eigen generator'].filter(Boolean).join(' · ')}</span></span>
        </button>
      ));
      for (const g of d.binnen) voeg('Binnen', (
        <button key={g.nr} className="fm-stroomkaart" onClick={() => { setOpen(g.nr); toon(g); }}>
          <span className="nr" style={{ background: '#1d1d1b' }}>{g.nr}</span>
          <span className="tekst"><b>{g.naam}</b><span>gevoed vanuit {Array.from(g.punten).join(', ')} · {g.rijen.length} aansluitingen</span></span>
        </button>
      ));
      for (const x of (d.los || []).filter((y) => y.rol === 'binnen')) voeg('Binnen', (
        <button key={x.nr} className="fm-stroomkaart" onClick={() => vlieg(x.pos)}>
          <span className="fm-stroomstatus los" aria-label="Nog aan te sluiten" />
          <span className="tekst"><b>{x.naam}</b><span>{x.aansluiting}</span><span className="los">nog aan te sluiten</span></span>
        </button>
      ));
    }
    // Power plants bovenaan; lichtmasten, eigen generatoren en binnen onderaan.
    const onder = (z) => (/^lichtmast/i.test(z) ? 1 : z === 'Eigen generator' ? 2 : z === 'Binnen' ? 3 : 0);
    return [...m].sort((a2, b2) => (b2[0] === 'Power plants') - (a2[0] === 'Power plants') || onder(a2[0]) - onder(b2[0]) || a2[0].localeCompare(b2[0], 'nl'));
  }, [tab, d, zoneVan, map, gsm, alleenLos]); // eslint-disable-line react-hooks/exhaustive-deps
  const toon = (p) => {
    if (!map) return;
    const ids = p.ids || new Set([p.host?.id]);
    const geoms = items.filter((i) => ids.has(i.id) && !i.velden?.binnen).map((i) => i.geometrie).filter(Boolean);
    if (p.b?.item?.geometrie) geoms.push(p.b.item.geometrie);
    if (p.host?.geometrie) geoms.push(p.host.geometrie);
    const b = bbox(geoms); if (!b) return;
    if (gsm) setStand('kaart');
    map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: gsm ? { top: 50, bottom: 140, left: 40, right: 40 } : { top: 60, bottom: 60, left: 420, right: 60 }, maxZoom: 20, duration: 400 });
  };
  // Bij het openen: alle stroompunten in beeld, vrij van het paneel.
  const eersteKeer = useRef(true);
  useEffect(() => {
    if (!map || !eersteKeer.current) return; eersteKeer.current = false;
    const pts = [...d.punten, ...d.tanks, ...(d.los || [])].map((p) => p.pos).filter(Boolean); if (!pts.length) return;
    const xs = pts.map((q) => q[0]); const ys = pts.map((q) => q[1]);
    const h = map.getContainer().clientHeight;
    map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: gsm ? { top: 50, bottom: Math.round(h * 0.55), left: 40, right: 40 } : { top: 60, bottom: 60, left: 420, right: 60 }, maxZoom: 19, duration: 0 });
  }, [map]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={`fm-zwevend fm-stroomdeel${gsm ? ` gsm ${stand}` : ''}`}>
      {gsm && <div className="fm-stroomgreep" aria-hidden="true" />}
      {gsm && punt && stand === 'kaart' ? (
        <button className="fm-stroompeek" onClick={() => setStand('detail')}>
          <span className="nr" style={{ background: punt.host ? '#1d1d1b' : punt.vast ? KLEUR.vast : KLEUR.bron }}>{punt.nr}</span>
          <span className="tekst"><b>{punt.host ? punt.naam : punt.titel}</b><span>Tik voor wat mee moet en het aansluitschema</span></span>
          <span className="pijl">▲</span>
        </button>
      ) : !punt ? (
        <>
          <div className="fm-stroomdeel-kop"><strong>Elektriciteit</strong><button className="fm-x" aria-label="Sluiten" onClick={onSluit}>×</button></div>
          <div className="fm-stroomsom">
            <div><b>{d.punten.length}</b><span>stroompunten</span></div>
            <div><b>{g1(som.kva)}</b><span>kVA</span></div>
            <div><b>{g1(som.kw)}</b><span>kW gevraagd</span></div>
            <div className={som.los ? 'let' : ''}><b>{som.pct}%</b><span>aangesloten</span></div>
          </div>
          {(som.over > 0 || som.los > 0) && (
            <div className="fm-stroomaandacht">
              {som.over > 0 && <span className="rood">{som.over} overbelast</span>}
              {som.los > 0 && <button type="button" onClick={() => { setTab('verbruikers'); setAlleenLos(true); }}>{som.los} nog aan te sluiten</button>}
            </div>
          )}
          <div className="fm-stroomtabs" role="tablist">
            {[['punten', 'Bronnen', d.punten.length + d.tanks.length], ['verbruikers', 'Verbruikers', aantalV]].map(([k, t, n]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'aan' : ''} onClick={() => setTab(k)}>{t} <span>{n}</span></button>
            ))}
          </div>
          {tab === 'verbruikers' && <label className="fm-vink fm-stroomfilter"><input type="checkbox" checked={alleenLos} onChange={(e) => setAlleenLos(e.target.checked)} />Enkel nog aan te sluiten</label>}
          {zonesLijst.map(([zone, rijen]) => {
            const toe = dicht.has(`${tab}|${zone}`);
            return (
              <div key={zone} className="fm-stroomzone">
                <button type="button" className="fm-stroomzone-kop" aria-expanded={!toe} onClick={() => setDicht((s0) => { const n = new Set(s0); const k = `${tab}|${zone}`; if (n.has(k)) n.delete(k); else n.add(k); return n; })}>
                  <span className={`pijl${toe ? '' : ' open'}`}>›</span><b>{zone}</b><span className="tel">{rijen.length}</span>
                </button>
                {!toe && rijen.map((r) => r)}
              </div>
            );
          })}
          {!zonesLijst.length && <div className="fm-sub" style={{ padding: '10px 12px' }}>{alleenLos && tab === 'verbruikers' ? 'Alles is aangesloten.' : 'Niets in deze lijst.'}</div>}
        </>
      ) : (
        <PuntDetail p={punt} gsm={gsm} gelijk={d.gelijktijdigheid} onTerug={() => setOpen(null)} onToon={() => toon(punt)} onBinnen={onBinnen} />
      )}
    </div>
  );
}

function middenVan(g) {
  if (g.type === 'Point') return g.coordinates;
  const c = g.type === 'Polygon' ? g.coordinates[0] : g.coordinates;
  const n = c.length - (g.type === 'Polygon' ? 1 : 0) || 1;
  return [c.slice(0, n).reduce((t, p) => t + p[0], 0) / n, c.slice(0, n).reduce((t, p) => t + p[1], 0) / n];
}

function PuntDetail({ p, gsm, gelijk, onTerug, onToon, onBinnen }) {
  const binnen = !!p.host;
  const mee = binnen
    ? [...p.kasten.map((k) => [k.aantal, `${k.naam} (${k.codes.join(', ')})`, k.leverancier]), ...p.kabelTypes.map((c) => [Object.values(c.stukken).reduce((a, q) => a + q, 0), `Kabel ${c.type}: ${Object.entries(c.stukken).sort((a, b) => b[0] - a[0]).map(([l, n]) => `${n} × ${l} m`).join(' + ')}`, c.leverancier])]
    : meeRijen(p);
  const url = kaartUrl(p.pos);
  return (
    <div className="fm-stroomdetail">
      <div className="fm-stroomdeel-kop"><button className="fm-knop klein" onClick={onTerug}>‹ Alle punten</button>{gsm && <button className="fm-knop klein zwart" onClick={onToon}>Kaart</button>}</div>
      <div style={{ padding: '0 12px' }}>
        <div className="fm-stroomtitel"><span className="nr" style={{ background: binnen ? '#1d1d1b' : p.vast ? KLEUR.vast : KLEUR.bron }}>{p.nr}</span><h3>{binnen ? p.naam : p.titel}</h3></div>
        <div className="fm-sub">
          {binnen ? `Binnen · gevoed vanuit ${p.punten.join(', ')}`
            : p.vast ? [p.lev, p.vast.adres, p.vast.max_ampere ? `max ${p.vast.max_ampere} A` : null].filter(Boolean).join(' · ')
              : [`${p.kva || '?'} kVA`, p.lev, `belasting ± ${g1(p.belast || 0, 1)} kW${p.procent != null ? ` (${Math.round(p.procent)} % bij ${Math.round(gelijk * 100)} % gelijktijdigheid)` : ''}`].join(' · ')}
        </div>
        <div className="fm-stroomknoppen">
          {!gsm && <button className="fm-knop klein zwart" onClick={onToon}>Toon op de kaart</button>}
          {url && <a className={`fm-knop${gsm ? ' rood fm-stroomroute' : ' klein'}`} href={url} target="_blank" rel="noreferrer">{gsm ? 'Navigeer hierheen' : 'Route (Google Maps)'}</a>}
          {binnen && onBinnen && <button className="fm-knop klein" onClick={() => onBinnen(p.host.id)}>Binnen bekijken</button>}
        </div>

        <h4>Mee te nemen</h4>
        <table className="fm-tabel fm-stroomtabel"><tbody>
          {mee.length ? mee.map(([n, w, l], i) => <tr key={i}><td className="getal">{g1(n)}</td><td>{w}{l ? <div className="fm-sub">{l}</div> : null}</td></tr>) : <tr><td colSpan={2} className="fm-sub">Niets</td></tr>}
        </tbody></table>
        {!binnen && !p.vast && (p.tank || p.lph) && (
          <><h4>Brandstof</h4><div className="fm-sub">{[p.tank ? `Tank ${g1(p.tank)} L` : '', p.lph ? `± ${g1(p.lph, 1)} L/u bij vollast` : '', p.tank && p.lph ? `± ${g1(p.tank / p.lph)} u zonder bijtanken` : ''].filter(Boolean).join(' · ')}</div></>
        )}

        <h4>Aansluitschema</h4>
        <div className="fm-stroomschema">
          {p.rijen.map((r, i) => {
            const rol = r.k.s.rol; const kl = rol === 'bron' ? (p.vast ? KLEUR.vast : KLEUR.bron) : rol === 'kast' ? KLEUR.kast : KLEUR.verbruiker;
            return (
              <div key={i} className="rij" style={{ marginLeft: Math.max(0, r.diepte - (binnen ? Math.min(...p.rijen.map((x) => x.diepte)) : 0)) * 14 }}>
                {r.kabels.map((c) => (
                  <div key={c.code} className="kabel"><span className="k" style={{ background: c.spanning === 230 ? '#2563EB' : '#DC2626' }}>{c.code}</span>{(c.eigen ? [r.uitgang ? `op ${r.uitgang}` : null, `eigen kabel van ${c.eigenLev} (${c.eigenL} m)`, `${g1(c.lengte)} m nodig`] : [r.uitgang ? `op ${r.uitgang}` : null, c.type, `${g1(c.lengte)} m → ${c.stukkenTekst}`, c.kruisingen ? `${c.kruisingen}× kabelbrug` : null]).filter(Boolean).join(' · ')}</div>
                ))}
                {r.geenUitgang && <div className="kabel fout">geen passende uitgang: verdeelkast ertussen</div>}
                {!r.kabels.length && r.eigenKabel && <div className={`kabel${r.eigenKabel.past ? ' ok' : ' fout'}`}>eigen kabel van {r.eigenKabel.lev} ({r.eigenKabel.lengte} m){r.eigenKabel.afstand != null ? ` · ± ${g1(r.eigenKabel.afstand)} m tot de kast` : ''}</div>}
                {!r.kabels.length && !r.eigenKabel && r.diepte > 0 && !binnen && <div className="kabel fout">geen kabel getekend</div>}
                <div className="knoop" style={{ borderColor: kl }}>
                  <span className="c" style={{ background: kl }}>{rol === 'bron' ? (p.nr.startsWith('B') ? r.p?.nr : p.nr) : binnen ? `${r.p.nr}.${r.code}` : r.code}</span>
                  <span><b>{r.k.naam}</b><span className="fm-sub">{knoopInfo(r)}</span></span>
                </div>
              </div>
            );
          })}
        </div>

        {(p.meldingen || []).length > 0 && (
          <><h4>Aandacht</h4>{p.meldingen.map((m, i) => <div key={i} className={`fm-sub${m.soort === 'fout' ? ' fm-rood' : ''}`} style={{ marginBottom: 4 }}>{m.tekst}</div>)}</>
        )}
        <div className="fm-sub" style={{ margin: '14px 0' }}>Planningshulp, geen keuring: beveiliging, spanningsval en keuring liggen bij de elektricien of verhuurder.</div>
      </div>
    </div>
  );
}

function knoopInfo(r) {
  const s = r.k.s;
  if (s.rol === 'bron') return [s.kva ? `${s.kva} kVA` : null, `± ${g1(r.k.belast || 0, 1)} kW`, (r.k.bezetting || []).map((u) => `${u.bezet}/${u.aantal} × ${u.type}`).join(', ')].filter(Boolean).join(' · ');
  if (s.rol === 'kast') return [s.ampere ? `${s.ampere} A` : null, `${g1(r.k.kw || 0, 1)} kW`, (r.k.bezetting || []).map((u) => `${u.bezet}/${u.aantal} × ${u.type}`).join(', ')].filter(Boolean).join(' · ');
  return [s.kw ? `${s.kw} kW` : 'kW onbekend', s.fase === '3F' ? '3 fasen' : s.fase, s.ampere ? `${s.ampere} A` : null].filter(Boolean).join(' · ');
}
