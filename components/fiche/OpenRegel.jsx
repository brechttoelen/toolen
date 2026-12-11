'use client';

// Een regel "Nog niet vast" opengeklapt (ontwerp M3): welke plekken (items op de kaart) erin zitten, met hun aantal en
// een kaartje, en meteen inplannen. Samen: alle aangevinkte plekken in één levering en één ophaling. Elk apart: bij een
// nieuw moment krijgt elke plek een eigen regel in de planning. Bij een bestaande rit komen ze er altijd samen bij.
import { useEffect, useMemo, useRef, useState } from 'react';
import { maakKaart } from './RijKaart';
import { leverInhoud } from '../maps/leverpunten';
import { datumVan, vanDatum, leesUur } from './dagen';

const G = '#5B6472'; const L = '#E4E7EC'; const N = '#101828';
const veld = { height: 30, border: '1px solid #C4CAD4', padding: '0 7px', font: 'inherit', background: '#fff', boxSizing: 'border-box', minWidth: 0 };
const knop = { height: 32, padding: '0 12px', border: '1px solid #C4CAD4', background: '#fff', font: 'inherit', fontWeight: 600, cursor: 'pointer', color: N, whiteSpace: 'nowrap' };
const zwart = { ...knop, background: N, color: '#fff', borderColor: N };
const dagTekst = (d) => (d ? new Intl.DateTimeFormat('nl-BE', { weekday: 'short', day: 'numeric', month: 'short' }).format(d).replace(/\./g, '') : '');

export default function OpenRegel({ f, lev, sl, r, elementenMap, lagenMap }) {
  const items = useMemo(() => { const m = new Map((f.items || []).map((i) => [i.id, i])); return (r.ids || []).map((id) => m.get(id)).filter(Boolean); }, [f.items, r.ids]);
  // Aantal per plek: hetzelfde als in de lijst (stuks van dit soort element op die plek).
  const rijen = useMemo(() => items.map((i) => {
    const x = leverInhoud({ items: [i.id] }, new Map([[i.id, i]]), elementenMap, lagenMap).find((y) => y.sleutel === r.sleutel);
    return { i, n: x ? (x.aantal || Math.round(x.meter)) : 0, laag: lagenMap.get(i.laag_id)?.naam || '' };
  }), [items, elementenMap, lagenMap, r.sleutel]);
  const [kies, setKies] = useState(() => new Set(r.ids || []));
  const [wijze, setWijze] = useState('samen');
  const [lv, setLv] = useState({ keuze: '', dag: '', uur: '' });
  const [oh, setOh] = useState({ keuze: '', dag: '', uur: '' });
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState('');

  const plan = f.plan;
  const vanSl = (f.d?.leveringen || []).filter((l) => sl?.id && l.site_leverancier_id === sl.id);
  const moment = (l) => { const d = datumVan(plan, l.anker, l.dag); return [dagTekst(d), String(l.uur_van || '').slice(0, 5)].filter(Boolean).join(' '); };
  const volg = (a, b) => String(datumVan(plan, a.anker, a.dag)?.getTime() || 0).localeCompare(String(datumVan(plan, b.anker, b.dag)?.getTime() || 0));
  const levs = vanSl.filter((l) => l.soort !== 'ophaling').sort(volg);
  const ophs = vanSl.filter((l) => l.soort === 'ophaling').sort(volg);
  useEffect(() => { setLv((x) => (x.keuze ? x : { ...x, keuze: levs[0]?.id || 'nieuw' })); setOh((x) => (x.keuze ? x : { ...x, keuze: ophs[0]?.id || 'nieuw' })); }, [levs.length, ophs.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Kaart: eigen exemplaar; aangevinkte plekken zoals in de editor, de andere grijs.
  const gast = useRef(null); const kRef = useRef(null); const [klaar, setKlaar] = useState(false);
  useEffect(() => {
    let weg = false;
    (async () => {
      try { const k = await maakKaart(plan); if (weg) { k.map.remove(); return; } kRef.current = k; await k.klaar; if (weg || !gast.current) return; gast.current.appendChild(k.doos); k.map.resize(); setKlaar(true); } catch (e) { console.error('kaart regel', e); }
    })();
    return () => { weg = true; try { kRef.current?.map.remove(); } catch { /* al weg */ } kRef.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const kiesSleutel = [...kies].sort().join(',');
  useEffect(() => {
    const k = kRef.current; if (!k || !klaar) return;
    const aan = items.filter((i) => kies.has(i.id) && i.geometrie?.type);
    const { vormen, labels } = k.stijl.naarGeojson(aan, lagenMap, elementenMap, {});
    k.stijl.zorgVoorPatronen(k.map, vormen.features, labels.features);
    k.map.getSource('fm-vormen').setData(vormen); k.map.getSource('fm-labels').setData(labels);
    k.map.getSource('pf-alle').setData({ type: 'FeatureCollection', features: items.filter((i) => !kies.has(i.id) && i.geometrie?.type).map((i) => ({ type: 'Feature', properties: {}, geometry: i.geometrie })) });
    k.map.resize();
    const p = []; const loop = (c) => { if (typeof c?.[0] === 'number') p.push(c); else for (const x of c || []) loop(x); };
    for (const i of items) loop(i.geometrie?.coordinates);
    if (p.length && !kRef.current.gepast) { const b = p.reduce((a, c) => [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[2], c[0]), Math.max(a[3], c[1])], [Infinity, Infinity, -Infinity, -Infinity]); k.map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 40, maxZoom: 19, duration: 0 }); kRef.current.gepast = true; }
  }, [kiesSleutel, klaar]); // eslint-disable-line react-hooks/exhaustive-deps
  // Met de muis op een plek: een ring rond die plek op het kaartje.
  const [wijs, setWijs] = useState(null);
  useEffect(() => {
    const k = kRef.current; if (!k || !klaar) return;
    const i = items.find((x) => x.id === wijs);
    const p = []; const loop = (c) => { if (typeof c?.[0] === 'number') p.push(c); else for (const x of c || []) loop(x); }; loop(i?.geometrie?.coordinates);
    const c = p.length ? [(Math.min(...p.map((x) => x[0])) + Math.max(...p.map((x) => x[0]))) / 2, (Math.min(...p.map((x) => x[1])) + Math.max(...p.map((x) => x[1]))) / 2] : null;
    k.map.getSource('pf-plek').setData({ type: 'FeatureCollection', features: c ? [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: c } }] : [] });
  }, [wijs, klaar]); // eslint-disable-line react-hooks/exhaustive-deps

  const wissel = (id) => setKies((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const gekozen = items.filter((i) => kies.has(i.id));
  const stuks = rijen.filter((x) => kies.has(x.i.id)).reduce((t, x) => t + x.n, 0);

  const bewaar = async () => {
    setFout('');
    if (!gekozen.length) { setFout('Vink minstens één plek aan.'); return; }
    for (const [x, wat] of [[lv, 'levering'], [oh, 'ophaling']]) {
      if (x.keuze === 'nieuw' && !x.dag && wat === 'levering') { setFout('Kies een dag voor de levering.'); return; }
      if (x.uur && !leesUur(x.uur)) { setFout(`Uur van de ${wat} niet herkend, bv. 08:00`); return; }
    }
    setBezig(true);
    try {
      let s = sl; if (!s?.id) s = await f.voegToe('site_leveranciers', { plan_id: plan.id, leverancier_id: lev.id });
      if (!s?.id) throw new Error('de leverancier kon niet aan dit plan gekoppeld worden');
      const ids = gekozen.map((i) => i.id);
      const doe = async (x, soort) => {
        if (x.keuze === 'geen') return;
        if (x.keuze !== 'nieuw') { const l = vanSl.find((y) => y.id === x.keuze); if (l) await f.wijzig('leveringen', l.id, { item_ids: [...new Set([...(l.item_ids || []), ...ids])] }); return; }
        if (!x.dag) return;
        const k = vanDatum(plan, new Date(`${x.dag}T12:00:00`)); const u = leesUur(x.uur) || null;
        const groepen = wijze === 'apart' ? gekozen.map((i) => ({ ids: [i.id], naam: i.naam || '' })) : [{ ids, naam: '' }];
        for (const g of groepen) await f.voegToe('leveringen', { site_leverancier_id: s.id, soort, anker: k.anker, dag: k.dag, uur_van: u, item_ids: g.ids, ...(g.naam ? { naam: g.naam } : {}) });
      };
      await doe(lv, 'levering'); await doe(oh, 'ophaling');
    } catch (e) { setFout(`Niet bewaard: ${e?.message || e}`); }
    setBezig(false);
  };

  const keuzes = (lijst, x, zet, soort) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {lijst.map((l) => (
        <label key={l.id} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', padding: '7px 10px', border: `1px solid ${x.keuze === l.id ? N : '#C4CAD4'}`, background: x.keuze === l.id ? '#F5F7FA' : '#fff', cursor: 'pointer' }}>
          <input type="radio" checked={x.keuze === l.id} onChange={() => zet({ ...x, keuze: l.id })} style={{ margin: '2px 0 0', accentColor: N }} />
          <span><b style={{ display: 'block', fontWeight: 600 }}>Bij {l.naam || `${soort === 'ophaling' ? 'Ophaling' : 'Levering'} ${lev.naam}`} · {moment(l)}</b><span style={{ color: G, fontSize: 11.5 }}>{(l.item_ids || []).length} {(l.item_ids || []).length === 1 ? 'plek' : 'plekken'}</span></span>
        </label>
      ))}
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '7px 10px', border: `1px solid ${x.keuze === 'nieuw' ? N : '#C4CAD4'}`, background: x.keuze === 'nieuw' ? '#F5F7FA' : '#fff', flexWrap: 'wrap', cursor: 'pointer' }}>
        <input type="radio" checked={x.keuze === 'nieuw'} onChange={() => zet({ ...x, keuze: 'nieuw' })} style={{ margin: 0, accentColor: N }} />
        <b style={{ fontWeight: 600, flex: 1, minWidth: 90 }}>Nieuw moment</b>
        {x.keuze === 'nieuw' && <>
          <input type="date" aria-label={`Dag ${soort}`} value={x.dag} onChange={(e) => zet({ ...x, dag: e.target.value })} style={{ ...veld, width: 140 }} />
          <input aria-label={`Uur ${soort}`} placeholder="08:00" value={x.uur} onChange={(e) => zet({ ...x, uur: e.target.value })} style={{ ...veld, width: 70 }} />
        </>}
      </label>
      {soort === 'ophaling' && (
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '7px 10px', border: `1px solid ${x.keuze === 'geen' ? N : '#C4CAD4'}`, background: x.keuze === 'geen' ? '#F5F7FA' : '#fff', cursor: 'pointer' }}>
          <input type="radio" checked={x.keuze === 'geen'} onChange={() => zet({ ...x, keuze: 'geen' })} style={{ margin: 0, accentColor: N }} /><b style={{ fontWeight: 600 }}>Later</b>
        </label>
      )}
    </div>
  );

  return (
    <div style={{ borderTop: `1px solid ${L}`, padding: '12px 14px', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(260px, 0.9fr)', gap: 14, background: '#fff' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
        <div style={{ border: `1px solid ${L}` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', fontSize: 12, color: G, fontWeight: 600 }}>
            <span>Plekken · {gekozen.length} van {items.length} gekozen · {stuks.toLocaleString('nl-BE')} stuks</span>
            <button type="button" style={{ border: 0, background: 'none', font: 'inherit', fontWeight: 600, color: N, cursor: 'pointer', padding: 0 }} onClick={() => setKies(gekozen.length === items.length ? new Set() : new Set(items.map((i) => i.id)))}>{gekozen.length === items.length ? 'Geen' : 'Alles'}</button>
          </div>
          {rijen.map(({ i, n, laag }) => (
            <label key={i.id} onMouseEnter={() => setWijs(i.id)} onMouseLeave={() => setWijs(null)} style={{ display: 'grid', gridTemplateColumns: '18px minmax(0, 1fr) 56px', gap: 8, alignItems: 'center', padding: '7px 12px', borderTop: `1px solid ${L}`, background: kies.has(i.id) ? '#F5F7FA' : '#fff', cursor: 'pointer' }}>
              <input type="checkbox" checked={kies.has(i.id)} onChange={() => wissel(i.id)} style={{ margin: 0, width: 15, height: 15, accentColor: N }} />
              <span style={{ minWidth: 0 }}><span style={{ display: 'block', fontWeight: kies.has(i.id) ? 600 : 500 }}>{i.naam || elementenMap.get(i.element_id)?.naam || 'Zonder naam'}</span>{laag && <span style={{ display: 'block', fontSize: 11.5, color: G }}>{laag}</span>}</span>
              <b style={{ textAlign: 'right' }}>{n.toLocaleString('nl-BE')}</b>
            </label>
          ))}
        </div>
        {f.schrijven && (
          <div style={{ border: `1px solid ${L}`, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 10, background: '#FAFBFC' }}>
            {gekozen.length > 1 && (
              <div role="group" aria-label="Samen of elk apart" style={{ display: 'inline-flex', border: '1px solid #C4CAD4', alignSelf: 'flex-start' }}>
                {[['samen', `Samen · ${gekozen.length} plekken`], ['apart', 'Elk apart']].map(([k, t], j) => <button key={k} type="button" aria-pressed={wijze === k} onClick={() => setWijze(k)} style={{ height: 30, padding: '0 12px', border: 0, borderLeft: j ? '1px solid #C4CAD4' : 0, font: 'inherit', fontWeight: 600, cursor: 'pointer', background: wijze === k ? N : '#fff', color: wijze === k ? '#fff' : N }}>{t}</button>)}
              </div>
            )}
            <b style={{ fontSize: 12.5 }}>Levering · op de plek</b>
            {keuzes(levs, lv, setLv, 'levering')}
            <b style={{ fontSize: 12.5 }}>Ophaling</b>
            {keuzes(ophs, oh, setOh, 'ophaling')}
            {wijze === 'apart' && gekozen.length > 1 && <span style={{ fontSize: 12, color: G }}>Bij een nieuw moment krijgt elke plek een eigen regel; bij een bestaande rit komen ze er samen bij.</span>}
            {fout && <span style={{ color: '#B42318', fontSize: 12.5 }}>{fout}</span>}
            <button type="button" style={zwart} disabled={bezig} onClick={bewaar}>{bezig ? 'Bewaren…' : 'Bewaren'}</button>
          </div>
        )}
      </div>
      <div style={{ position: 'relative' }}><div ref={gast} style={{ position: 'sticky', top: 60, height: 420, border: '1px solid #C4CAD4', background: '#EEF0F3', overflow: 'hidden' }} /></div>
    </div>
  );
}

