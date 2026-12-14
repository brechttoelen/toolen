'use client';

import { Icoon } from './iconen';
// Plan instellen voor een deellink: wat ze zien (lagen per map, verborgen elementen), wat ze eerst zien
// (uitsnede, ondergrond) en de PDF-instellingen voor de knop Alles als PDF. Rechts de kaart zoals ze hem krijgen.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as maplibregl from 'maplibre-gl';
import './kaartwerker';
import 'maplibre-gl/dist/maplibre-gl.css';
import { laagIdsVan } from './ontvangers';
import { kader as bbox } from './geo';
import { basisStijl, registreerProtocollen, zetOndergrond, klapBronvermeldingIn } from './ondergronden';
import { kaartLagen, naarGeojson, zorgVoorPatronen } from './stijl';
import { zoekPast } from '../ZoekVeld';
import { Schakelaar } from './paneelstijl';

const ZONDER = 'Zonder map';
const ONDERGRONDEN = [['luchtfoto', 'Luchtfoto'], ['stratenkaart', 'Stratenkaart'], ['lijntekening', 'Lijntekening']];

// Lagen per map, in de volgorde van het plan.
export function mappenVan(lagen) {
  const m = new Map();
  for (const l of [...lagen].sort((a, b) => (a.volgorde ?? 0) - (b.volgorde ?? 0))) {
    const k = l.map || ZONDER;
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(l);
  }
  return [...m.entries()].map(([naam, ls]) => ({ naam, lagen: ls }));
}

// Van een set aan-lagen naar wat het onderdeel bewaart: volle mappen als map (nieuwe lagen erin komen mee), de rest per laag.
export function keuzeVan(aan, lagen) {
  const mappen = []; const ids = [];
  for (const g of mappenVan(lagen)) {
    const op = g.lagen.filter((l) => aan.has(l.id));
    if (g.naam !== ZONDER && op.length === g.lagen.length && op.length) mappen.push(g.naam);
    else ids.push(...op.map((l) => l.id));
  }
  return { mappen, laag_ids: ids };
}

export default function PlanInstellen({ plan, lagen, items, elementenMap, ontvanger = '', waarde, zicht = null, anderen = [], onBewaar, onSluit }) {
  const [tab, setTab] = useState('lagen');
  const [naam, setNaam] = useState(waarde.naam || '');
  const [aan, setAan] = useState(() => new Set(laagIdsVan(waarde, lagen)));
  const [open, setOpen] = useState(() => new Set());
  const [q, setQ] = useState('');
  const [verbergEl, setVerbergEl] = useState(() => waarde.verberg_elementen || []);
  const [elKiezer, setElKiezer] = useState(false);
  const [elQ, setElQ] = useState('');
  const [uit, setUit] = useState(() => (waarde.beeld ? 'zelf' : 'parcours'));
  const [vast, setVast] = useState(() => Array.isArray(waarde.grens));
  const kaderRef = useRef(null);
  const [ond, setOnd] = useState(waarde.ondergrond || (plan.basiskaart === 'stratenkaart' ? 'stratenkaart' : plan.basiskaart === 'lijntekening' ? 'lijntekening' : 'luchtfoto'));
  const [inst, setInst] = useState(() => ({ papier: 'A3', orientatie: 'liggend', titelblok: true, legende: true, maten: false, dimmen: 0, dpi: 200, ...(waarde.inst || {}) }));
  const zetInst = (p) => setInst((i) => ({ ...i, ...p }));

  const mappen = useMemo(() => mappenVan(lagen), [lagen]);
  const telLaag = useMemo(() => { const m = new Map(); for (const i of items) if (i.laag_id && !i.verborgen) m.set(i.laag_id, (m.get(i.laag_id) || 0) + 1); return m; }, [items]);
  const vEl = useMemo(() => new Set(verbergEl), [verbergEl]);
  const vSo = useMemo(() => new Set(waarde.verberg_soorten || []), [waarde]);
  const vIt = useMemo(() => new Set(waarde.verberg_items || []), [waarde]);
  const zichtbaar = useMemo(() => items.filter((i) => !i.verborgen && (!i.laag_id || aan.has(i.laag_id)) && !vIt.has(i.id) && (i.element_id ? !vEl.has(i.element_id) : !vSo.has(i.soort))), [items, aan, vEl, vSo, vIt]);
  const elementen = useMemo(() => {
    const m = new Map();
    for (const i of items) if (i.element_id && (!i.laag_id || aan.has(i.laag_id))) m.set(i.element_id, (m.get(i.element_id) || 0) + 1);
    return [...m.entries()].map(([id, n]) => ({ id, n, naam: elementenMap.get(id)?.naam || 'Element' })).sort((a, b) => a.naam.localeCompare(b.naam, 'nl'));
  }, [items, aan, elementenMap]);

  const zetLagen = (ids, v) => setAan((s) => { const n = new Set(s); ids.forEach((id) => (v ? n.add(id) : n.delete(id))); return n; });
  const snel = [
    zicht && ['Zoals ik het nu zie', () => { setAan(new Set(zicht.laag_ids || [])); if (zicht.verberg_elementen?.length) setVerbergEl(zicht.verberg_elementen); }],
    ['Alles', () => setAan(new Set(lagen.map((l) => l.id)))],
    ['Niets', () => setAan(new Set())],
    ...anderen.map((a) => [`Zoals link ${a.naam}`, () => { setAan(new Set(laagIdsVan(a.d, lagen))); setVerbergEl(a.d.verberg_elementen || []); }]),
  ].filter(Boolean);

  // ---------- Kaart ----------
  const vakRef = useRef(null);
  const mapRef = useRef(null);
  const [klaar, setKlaar] = useState(false);
  const startBeeld = useRef(waarde.beeld || null);
  useEffect(() => {
    if (!vakRef.current) return undefined;
    registreerProtocollen();
    const map = new maplibregl.Map({ container: vakRef.current, style: basisStijl(ond), center: plan.centrum || [4.4, 50.9], zoom: plan.zoom || 15, maxZoom: 21, dragRotate: false, attributionControl: { compact: true } });
    map.touchZoomRotate.disableRotation();
    klapBronvermeldingIn(map);
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
    let gedaan = false;
    const doe = () => {
      if (gedaan || !map.style?._loaded) return; gedaan = true;
      zetOndergrond(map, ond);
      map.addSource('fm-vormen', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addSource('fm-labels', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      for (const l of kaartLagen((plan.centrum || [4.4, 50.9])[1])) map.addLayer(l);
      const b = startBeeld.current;
      if (b && Array.isArray(b.c)) map.jumpTo({ center: b.c, zoom: Number(b.z) || 16, bearing: Number(b.b) || 0 });
      setKlaar(true);
    };
    map.on('styledata', doe); map.once('load', doe); setTimeout(doe, 0);
    map.on('movestart', (e) => { if (e.originalEvent) setUit('zelf'); });
    mapRef.current = map;
    return () => { map.remove(); mapRef.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const map = mapRef.current; if (!map || !klaar) return;
    const lagenMap = new Map(lagen.map((l) => [l.id, l]));
    const { vormen, labels } = naarGeojson(zichtbaar.filter((i) => !i.velden?.binnen), lagenMap, elementenMap, { verbergElementen: plan.instellingen?.verborgen_elementen });
    zorgVoorPatronen(map, vormen.features, labels.features);
    map.getSource('fm-vormen')?.setData(vormen);
    map.getSource('fm-labels')?.setData(labels);
  }, [zichtbaar, klaar]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (mapRef.current && klaar) zetOndergrond(mapRef.current, ond); }, [ond, klaar]);
  const passend = () => {
    const map = mapRef.current; if (!map) return;
    const b = bbox(zichtbaar.filter((i) => !i.velden?.binnen).map((i) => i.geometrie));
    if (b) map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 90, maxZoom: 19, duration: 0 });
  };
  useEffect(() => {
    if (!klaar || !mapRef.current) return;
    if (uit === 'parcours') passend();
    else if (uit === 'nu' && zicht?.beeld?.c) mapRef.current.jumpTo({ center: zicht.beeld.c, zoom: Number(zicht.beeld.z) || 16, bearing: Number(zicht.beeld.b) || 0 });
    else if (uit === 'zelf' && !startBeeld.current) passend();
  }, [uit, klaar]); // eslint-disable-line react-hooks/exhaustive-deps

  const bewaar = () => {
    const keuze = keuzeVan(aan, lagen);
    const map = mapRef.current;
    let beeld;
    if (uit === 'nu' && zicht?.beeld?.c) beeld = zicht.beeld;
    else if (uit === 'zelf' && map) { const c = map.getCenter(); beeld = { c: [c.lng, c.lat], z: map.getZoom(), b: map.getBearing() }; }
    // Vastgezet: de grens is het gestippelde kader op de kaart (west, zuid, oost, noord); daarbuiten kan de ontvanger niet.
    let grens;
    if (vast && map && kaderRef.current) {
      const kr = kaderRef.current.getBoundingClientRect(); const mr = map.getContainer().getBoundingClientRect();
      const hk = [[kr.left, kr.top], [kr.right, kr.top], [kr.right, kr.bottom], [kr.left, kr.bottom]].map(([x, y]) => map.unproject([x - mr.left, y - mr.top]));
      grens = [Math.min(...hk.map((q) => q.lng)), Math.min(...hk.map((q) => q.lat)), Math.max(...hk.map((q) => q.lng)), Math.max(...hk.map((q) => q.lat))];
    }
    const { fase: _f, grens: _g, ...rest } = waarde;
    onBewaar({
      ...rest, naam: naam.trim() || waarde.naam || 'Plan', ...keuze,
      verberg_elementen: verbergEl.length ? verbergEl : undefined,
      beeld, ondergrond: ond, grens,
      inst: { ...(waarde.inst || {}), ...inst, ondergrond: inst.ondergrond || (ond === 'stratenkaart' ? 'lijntekening' : ond), schaal: null, centrum: undefined },
    });
    onSluit();
  };

  const sluitRef = useRef(onSluit); sluitRef.current = onSluit;
  useEffect(() => {
    const t = (e) => { if (e.key === 'Escape' && !e.target?.closest?.('.fm-appdialoog-achter')) sluitRef.current(); };
    window.addEventListener('keydown', t); return () => window.removeEventListener('keydown', t);
  }, []);

  const seg = (on) => (on ? 'aan' : '');
  const zoekQ = q.trim();
  const scherm = (
    <div className="pi" role="dialog" aria-label="Plan instellen">
      <header className="pi-kop">
        <button className="pi-terug" onClick={onSluit}><Icoon naam="chevronlinks" maat={14} /> Link {ontvanger}</button>
        <span className="pi-titel">Plan: <input value={naam} onChange={(e) => setNaam(e.target.value)} placeholder="Naam" aria-label="Naam van dit plan" /></span>
        <span style={{ flex: 1 }} />
        <span className="pi-teller">{aan.size} {aan.size === 1 ? 'laag' : 'lagen'} aan · {zichtbaar.length} items zichtbaar</span>
        <button className="pi-knop" onClick={onSluit}>Annuleren</button>
        <button className="pi-knop hoofd" onClick={bewaar}>Bewaren</button>
      </header>
      <div className="pi-romp">
        <aside className="pi-paneel">
          <nav className="pi-tabs" role="tablist">
            {[['lagen', 'Wat ze zien'], ['uit', 'Uitsnede'], ['pdf', 'PDF']].map(([k, n]) => <button key={k} role="tab" aria-selected={tab === k} className={seg(tab === k)} onClick={() => setTab(k)}>{n}</button>)}
          </nav>
          {tab === 'lagen' && (
            <>
              <div className="pi-bovenaan">
                <div className="pi-snel">{snel.map(([n, f]) => <button key={n} onClick={f}>{n}</button>)}</div>
                <input className="pi-zoek" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Zoek een laag" aria-label="Zoek een laag" />
              </div>
              <div className="pi-mappen">
                {mappen.map((g) => {
                  const ls = zoekQ ? g.lagen.filter((l) => zoekPast(`${l.naam} ${g.naam}`, zoekQ)) : g.lagen;
                  if (!ls.length) return null;
                  const k = g.lagen.filter((l) => aan.has(l.id)).length;
                  const staat = k === 0 ? 'uit' : k === g.lagen.length ? 'aan' : 'deels';
                  const isOpen = open.has(g.naam) || !!zoekQ;
                  return (
                    <div key={g.naam} className="pi-map">
                      <div className={`pi-mapkop ${staat}`}>
                        <button className="pi-mapnaam" aria-expanded={isOpen} onClick={() => setOpen((s) => { const n = new Set(s); if (n.has(g.naam)) n.delete(g.naam); else n.add(g.naam); return n; })}>
                          <b>{g.naam}</b><small>{staat === 'aan' ? `Alle ${g.lagen.length} lagen` : staat === 'uit' ? `${g.lagen.length} ${g.lagen.length === 1 ? 'laag' : 'lagen'}, niets aan` : `${k} van ${g.lagen.length} lagen`}</small>
                        </button>
                        <button className="pi-mapknop" onClick={() => zetLagen(g.lagen.map((l) => l.id), staat !== 'aan')}>{staat === 'aan' ? 'Alles uit' : 'Alles aan'}</button>
                      </div>
                      {isOpen && ls.map((l) => {
                        const on = aan.has(l.id);
                        return (
                          <button key={l.id} className={`pi-laag ${seg(on)}`} aria-pressed={on} onClick={() => zetLagen([l.id], !on)}>
                            <span className="nm">{l.naam}</span><span className="n">{telLaag.get(l.id) || 0} items</span><span className="st">{on ? 'Aan' : 'Uit'}</span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
              <div className="pi-verborgen">
                <b>Verborgen elementen</b>
                <div className="pi-chips">
                  {verbergEl.map((id) => <span key={id} className="pi-chip">{elementenMap.get(id)?.naam || 'Element'}<button aria-label={`${elementenMap.get(id)?.naam || 'Element'} weer tonen`} onClick={() => setVerbergEl((l) => l.filter((x) => x !== id))}><Icoon naam="sluit" maat={14} /></button></span>)}
                  <span className="pi-elkies">
                    <button className="pi-plus" aria-expanded={elKiezer} onClick={() => { setElKiezer((x) => !x); setElQ(''); }}><Icoon naam="plus" maat={14} /> Element verbergen</button>
                    {elKiezer && (
                      <div className="pi-pop" role="listbox" aria-label="Element verbergen">
                        <input autoFocus value={elQ} onChange={(e) => setElQ(e.target.value)} placeholder="Zoek een element" aria-label="Zoek een element" />
                        <div className="lijst">
                          {elementen.filter((e) => !vEl.has(e.id) && zoekPast(e.naam, elQ)).map((e) => <button key={e.id} onClick={() => { setVerbergEl((l) => [...l, e.id]); setElKiezer(false); }}>{e.naam}<small>{e.n}</small></button>)}
                        </div>
                      </div>
                    )}
                  </span>
                </div>
              </div>
            </>
          )}
          {tab === 'uit' && (
            <div className="pi-blok">
              <div className="pi-groep"><b>Wat ze eerst zien</b>
                {[['parcours', 'Hele parcours', 'Alles wat aan staat, passend in beeld'], zicht?.beeld?.c && ['nu', 'Zoals mijn kaart nu', 'Het beeld dat je nu op de kaart hebt'], ['zelf', 'Zelf kiezen', 'Verschuif en zoom de kaart rechts']].filter(Boolean).map(([k, n, s]) => (
                  <button key={k} className={`pi-kaartje ${seg(uit === k)}`} aria-pressed={uit === k} onClick={() => setUit(k)}><b>{n}</b><span>{s}</span></button>
                ))}
              </div>
              <Schakelaar label="Kaart vastzetten op het kader" aan={vast} onWissel={setVast} />
              <div className="pi-groep"><b>Ondergrond</b>
                <div className="pi-seg">{ONDERGRONDEN.map(([k, n]) => <button key={k} className={seg(ond === k)} aria-pressed={ond === k} onClick={() => setOnd(k)}>{n}</button>)}</div>
              </div>
            </div>
          )}
          {tab === 'pdf' && (
            <div className="pi-blok">
              <span className="pi-stil">Enkel voor de knop Alles als PDF.</span>
              <div className="pi-pdfrij"><span>Papier</span><div className="pi-seg">{['A3', 'A4', 'A2', 'A1'].map((p) => <button key={p} className={seg(inst.papier === p)} onClick={() => zetInst({ papier: p })}>{p}</button>)}</div></div>
              <div className="pi-pdfrij"><span>Richting</span><div className="pi-seg">{[['liggend', 'Liggend'], ['staand', 'Staand']].map(([k, n]) => <button key={k} className={seg(inst.orientatie === k)} onClick={() => zetInst({ orientatie: k })}>{n}</button>)}</div></div>
              <div className="pi-pdfrij"><span>Op het blad</span><div className="pi-seg">
                <button className={seg(inst.titelblok !== false)} aria-pressed={inst.titelblok !== false} onClick={() => zetInst({ titelblok: inst.titelblok === false })}>Titelblok</button>
                <button className={seg(!!inst.legende)} aria-pressed={!!inst.legende} onClick={() => zetInst({ legende: !inst.legende })}>Legende</button>
                <button className={seg(!!inst.maten)} aria-pressed={!!inst.maten} onClick={() => zetInst({ maten: !inst.maten })}>Maten</button>
              </div></div>
              <div className="pi-pdfrij"><span>Ondergrond</span><div className="pi-seg">{[[0, 'Gewoon'], [0.3, 'Gedimd']].map(([k, n]) => <button key={n} className={seg((Number(inst.dimmen) > 0) === (k > 0))} onClick={() => zetInst({ dimmen: k })}>{n}</button>)}</div></div>
              <div className="pi-pdfrij"><span>Kwaliteit</span><div className="pi-seg">{[[150, 'Snel'], [300, 'Scherp']].map(([k, n]) => <button key={n} className={seg(k === 300 ? Number(inst.dpi) >= 300 : Number(inst.dpi) < 300)} onClick={() => zetInst({ dpi: k })}>{n}</button>)}</div></div>
            </div>
          )}
        </aside>
        <div className="pi-kaart">
          <div ref={vakRef} style={{ position: 'absolute', inset: 0 }} />
          <div ref={kaderRef} className="pi-kader" aria-hidden><span>{vast ? 'Vast kader: hierbuiten kunnen ze niet' : 'Wat ze eerst zien'}</span></div>
        </div>
      </div>
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(scherm, document.body) : scherm;
}
