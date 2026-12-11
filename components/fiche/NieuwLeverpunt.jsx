'use client';

// Nieuw leverpunt vanuit de leverfiche (ontwerp I1): onder een regel zonder leverpunt klapt een vak open met de
// velden links en een luchtfoto rechts (smal scherm: eronder). Klik op de kaart waar gelost wordt, sleep om bij te
// stellen. Regels van dezelfde leverancier met dezelfde leverdag en nog geen leverpunt gaan standaard mee.
import { useEffect, useMemo, useRef, useState } from 'react';
import { maakKaart } from './RijKaart';
import { leverLabel } from '../maps/leverpunten';
import { vanTot, minVoor } from '../maps/vanTot';


export default function NieuwLeverpunt({ plan, items, lagen = [], elementen = [], regel, kandidaten, nr, bestaand = [], bezig = false, onMaak, onAnnuleer }) {
  const [v, setV] = useState({ naam: '', dag: regel.dag || '', uur: '', ophaal: regel.ophaal || '', ophaal_uur: '', contact: '', tel: '' });
  const [mee, setMee] = useState(() => new Set(kandidaten.map((r) => r.id)));
  const [punt, setPunt] = useState(null);
  const [stand, setStand] = useState('laden');
  const gast = useRef(null); const kRef = useRef(null); const merk = useRef(null);
  const label = leverLabel({ nr });
  const gekozen = kandidaten.filter((r) => mee.has(r.id));
  const stuks = gekozen.reduce((t, r) => t + (Number(r.aantal) || 0), 0);
  const ids = useMemo(() => [...new Set(gekozen.flatMap((r) => r.ids || []))], [gekozen]);
  const idsSleutel = ids.join(',');

  // Kaart: eigen exemplaar, opgeruimd bij het sluiten.
  useEffect(() => {
    let weg = false;
    (async () => {
      try {
        const k = await maakKaart(plan); if (weg) { k.map.remove(); return; }
        kRef.current = k; await k.klaar; if (weg || !gast.current) return;
        gast.current.appendChild(k.doos); k.map.resize();
        k.map.getCanvas().style.cursor = 'crosshair';
        // Bestaande leverpunten als houvast.
        for (const l of bestaand) {
          const el = document.createElement('div'); el.className = 'pf-lpmerk'; el.textContent = leverLabel(l); el.title = l.naam || '';
          k.markers.push(new k.maplibregl.Marker({ element: el }).setLngLat(l.punt).addTo(k.map));
        }
        k.map.on('click', (e) => setPunt([e.lngLat.lng, e.lngLat.lat]));
        setStand('ok');
      } catch (e) { console.error('kaart nieuw leverpunt', e); if (!weg) setStand('fout'); }
    })();
    return () => { weg = true; const k = kRef.current; if (k) { try { k.map.remove(); } catch { /* al weg */ } } kRef.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // De items van de gekozen regels tonen en in beeld brengen.
  useEffect(() => {
    const k = kRef.current; if (!k || stand !== 'ok') return;
    const set = new Set(ids);
    const lagenMap = new Map(lagen.map((l) => [l.id, l])); const elMap = new Map(elementen.map((e) => [e.id, e]));
    const zicht = items.filter((i) => set.has(i.id) && i.geometrie?.type && !i.velden?.binnen);
    const { vormen, labels } = k.stijl.naarGeojson(zicht, lagenMap, elMap, {});
    k.stijl.zorgVoorPatronen(k.map, vormen.features, labels.features);
    k.map.getSource('fm-vormen').setData(vormen); k.map.getSource('fm-labels').setData(labels);
    k.map.getSource('pf-alle').setData({ type: 'FeatureCollection', features: items.filter((i) => !set.has(i.id) && i.geometrie?.type && !i.velden?.binnen).map((i) => ({ type: 'Feature', properties: {}, geometry: i.geometrie })) });
    const p = [];
    const loop = (c) => { if (typeof c?.[0] === 'number') p.push(c); else for (const x of c || []) loop(x); };
    for (const f of vormen.features) loop(f.geometry?.coordinates);
    if (!p.length) for (const l of bestaand) p.push(l.punt);
    if (punt) p.push(punt);
    if (p.length) {
      const b = p.reduce((a, c) => [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[2], c[0]), Math.max(a[3], c[1])], [Infinity, Infinity, -Infinity, -Infinity]);
      k.map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 60, maxZoom: 19, duration: 0 });
    }
  }, [idsSleutel, stand]); // eslint-disable-line react-hooks/exhaustive-deps

  // Het nieuwe punt: versleepbaar.
  useEffect(() => {
    const k = kRef.current; if (!k || stand !== 'ok') return;
    if (!punt) { merk.current?.remove(); merk.current = null; return; }
    if (!merk.current) {
      const el = document.createElement('div'); el.className = 'pf-lpmerk nieuw'; el.textContent = label;
      merk.current = new k.maplibregl.Marker({ element: el, draggable: true }).setLngLat(punt).addTo(k.map);
      merk.current.on('dragend', () => { const c = merk.current.getLngLat(); setPunt([c.lng, c.lat]); });
    } else merk.current.setLngLat(punt);
  }, [punt, stand, label]);

  const zet = (k, w) => setV((x) => ({ ...x, [k]: w }));
  const zetDag = (kant, w) => { const x = vanTot(v.dag, v.ophaal, kant, w); setV((o) => ({ ...o, dag: x.van || '', ophaal: x.tot || '' })); };
  const wissel = (id) => setMee((s) => { const n = new Set(s); if (n.has(id)) { if (n.size > 1) n.delete(id); } else n.add(id); return n; });
  const klaar = !!punt && gekozen.length > 0 && !bezig;

  return (
    <div className="pf-nieuwlp">
      <div className="velden">
        <b className="titel">Nieuw leverpunt {label}</b>
        <label className="pf-nlveld">Naam<input value={v.naam} placeholder="Bv. kant parking" onChange={(e) => zet('naam', e.target.value)} /></label>
        <div className="twee">
          <label className="pf-nlveld">Leveren<input type="date" value={v.dag} onChange={(e) => zetDag('van', e.target.value)} /></label>
          <label className="pf-nlveld">Uur<input type="time" value={v.uur} onChange={(e) => zet('uur', e.target.value)} /></label>
        </div>
        <div className="twee">
          <label className="pf-nlveld">Ophalen<input type="date" min={minVoor(v.dag)} value={v.ophaal} onChange={(e) => zetDag('tot', e.target.value)} /></label>
          <label className="pf-nlveld">Uur<input type="time" value={v.ophaal_uur} onChange={(e) => zet('ophaal_uur', e.target.value)} /></label>
        </div>
        <div className="twee">
          <label className="pf-nlveld">Contact ter plaatse<input value={v.contact} onChange={(e) => zet('contact', e.target.value)} /></label>
          <label className="pf-nlveld">Telefoon<input type="tel" value={v.tel} onChange={(e) => zet('tel', e.target.value)} /></label>
        </div>
        {kandidaten.length > 1 && (
          <div className="pf-nlveld">Naar dit leverpunt
            <div className="lijst">
              {kandidaten.map((r) => (
                <button key={r.id} type="button" role="checkbox" aria-checked={mee.has(r.id)} className={mee.has(r.id) ? 'aan' : ''} onClick={() => wissel(r.id)}>
                  <span className="l">{r.wat}</span><span className="n">{Number(r.aantal || 0).toLocaleString('nl-BE')}{r.eenheid === 'm' ? ' m' : ''}</span>
                  <span className="v" aria-hidden="true">{mee.has(r.id) && <svg width="14" height="14" viewBox="0 0 12 12"><path d="M2.3 6.2 L5 8.8 L9.7 3.4" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="kaart" ref={gast}>
        {stand === 'ok' && <span className="hint">{punt ? `Sleep ${label} om te verplaatsen` : 'Klik op de kaart waar gelost wordt'}</span>}
        {stand !== 'ok' && <span className="stand">{stand === 'laden' ? 'Kaart laden…' : 'De kaart kon niet laden.'}</span>}
      </div>
      <div className="knoppen">
          <button type="button" className="maak" disabled={!klaar} onClick={() => onMaak({ punt, velden: v, regels: gekozen })}>
          {bezig ? 'Bewaren…' : !punt ? 'Klik eerst op de kaart' : `Leverpunt maken · ${stuks.toLocaleString('nl-BE')} ${stuks === 1 ? 'stuk' : 'stuks'}`}
        </button>
          <button type="button" className="annuleer" disabled={bezig} onClick={onAnnuleer}>Annuleren</button>
      </div>
    </div>
  );
}
