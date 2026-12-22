'use client';

// Deellink voor de opbouwploeg branding: per structuur of lijn waar ze staat en welk doek op welke plek en kant.
// Een klik zoomt de kaart naar de structuur; #item=<id> in de link opent meteen die fiche (QR op de PDF).
import { useEffect, useMemo, useState } from 'react';
import * as turf from '@turf/turf';
import { publiekeUrl } from './db';
import { fichesVan, brandingFichesPdf, middenVan } from './brandingfiche';

export default function BrandingDeel({ items, elementenMap, map, plan, gsm = false }) {
  const fiches = useMemo(() => fichesVan(items, elementenMap), [items, elementenMap]);
  const [open, setOpen] = useState(() => { if (typeof window === 'undefined') return null; const m = window.location.hash.match(/item=([\w-]+)/); return m ? m[1] : null; });
  const [zoek, setZoek] = useState(''); const [bezig, setBezig] = useState(false);
  const f = fiches.find((x) => x.it.id === open) || null;
  useEffect(() => {
    if (!f || !map) return;
    try { const b = turf.bbox(f.it.geometrie); map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: gsm ? 60 : 140, maxZoom: 20, duration: 600 }); } catch { /* */ }
  }, [f?.it.id, map]); // eslint-disable-line react-hooks/exhaustive-deps
  const lijst = fiches.filter((x) => !zoek || `${x.titel} ${x.rijen.map((r) => r.naam).join(' ')}`.toLowerCase().includes(zoek.toLowerCase()));
  const pdf = async (lst) => { setBezig(true); try { await brandingFichesPdf({ fiches: lst, items, elementenMap, plan, link: window.location.href.split('#')[0], bestand: lst.length === 1 ? `Opbouwfiche ${lst[0].titel}.pdf` : 'Opbouwfiches branding.pdf' }); } catch (e) { window.alert(e?.message || 'PDF mislukt'); } setBezig(false); };
  const c = f ? middenVan(f.it) : null;
  return (
    <div className="fm-zwevend fm-deel-lagenpaneel" style={{ maxHeight: gsm ? '55vh' : 'calc(100% - 90px)', overflowY: 'auto', width: gsm ? 'calc(100% - 16px)' : 380 }}>
      {!f && <>
        <div className="fm-deel-lagenkop"><strong>Opbouw branding · {fiches.length}</strong></div>
        <input type="search" value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoek structuur of ontwerp" aria-label="Zoek" style={{ width: '100%', boxSizing: 'border-box', marginBottom: 8 }} />
        {lijst.map((x) => (
          <button key={x.it.id} type="button" onClick={() => setOpen(x.it.id)} style={{ display: 'flex', gap: 10, alignItems: 'center', width: '100%', padding: 8, marginBottom: 4, border: '1px solid #E4E7EC', background: '#fff', textAlign: 'left', font: 'inherit', cursor: 'pointer' }}>
            <span style={{ display: 'flex', gap: 2, flex: 'none' }}>{x.rijen.slice(0, 3).map((r, k) => <span key={k} style={{ width: 18, height: 26, background: r.beeld ? `center / cover no-repeat url("${publiekeUrl(r.beeld)}") #F2F4F7` : r.kleur }} />)}</span>
            <span style={{ flex: 1, minWidth: 0 }}><b style={{ display: 'block', fontSize: 14 }}>{x.titel}</b><span style={{ fontSize: 12, color: '#475467' }}>{x.rijen.reduce((s, r) => s + r.n, 0)} doeken · {x.sub}</span></span>
          </button>
        ))}
        {!lijst.length && <div className="fm-sub">Niets gevonden.</div>}
        {fiches.length > 0 && <button type="button" className="fm-knop" disabled={bezig} onClick={() => pdf(fiches)} style={{ width: '100%', marginTop: 6 }}>{bezig ? 'PDF maken…' : 'Alle fiches als PDF'}</button>}
      </>}
      {f && <>
        <div className="fm-deel-lagenkop"><button type="button" className="fm-knop klein" onClick={() => { setOpen(null); if (window.location.hash) history.replaceState(null, '', window.location.pathname + window.location.search); }}>← Alle</button><strong style={{ marginLeft: 8 }}>{f.titel}</strong></div>
        <div style={{ fontSize: 12, color: '#475467', marginBottom: 8 }}>{f.sub}{c ? ` · ${c[1].toFixed(5)}, ${c[0].toFixed(5)}` : ''}</div>
        {c && <a className="fm-knop klein" href={`https://www.google.com/maps/dir/?api=1&destination=${c[1]},${c[0]}`} target="_blank" rel="noreferrer" style={{ display: 'inline-block', marginBottom: 8 }}>Navigeer</a>}
        {f.rijen.map((r, k) => (
          <div key={k} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: 8, marginBottom: 4, border: '1px solid #E4E7EC', background: '#fff' }}>
            <span style={{ width: 70, height: 42, flex: 'none', background: r.beeld ? `center / contain no-repeat url("${publiekeUrl(r.beeld)}") #F2F4F7` : r.kleur }} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <b style={{ display: 'block', fontSize: 14 }}>{r.plek}{r.kant ? ` · ${r.kant}` : ''}</b>
              <span style={{ display: 'block', fontSize: 13 }}>{r.naam}</span>
              <span style={{ fontSize: 12, color: '#475467' }}>{[r.maat, r.n > 1 ? `${r.n} doeken` : ''].filter(Boolean).join(' · ')}</span>
            </span>
          </div>
        ))}
        <div className="fm-sub" style={{ margin: '4px 0 8px' }}>Kant: gezien in de richting waarin de lijn getekend is (vanaf Begin, de groene stip op de PDF).</div>
        <button type="button" className="fm-knop" disabled={bezig} onClick={() => pdf([f])} style={{ width: '100%' }}>{bezig ? 'PDF maken…' : 'Deze fiche als PDF'}</button>
      </>}
    </div>
  );
}
