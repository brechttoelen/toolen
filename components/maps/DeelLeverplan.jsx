'use client';

// Tab "Leverplan" van een gedeelde link: voor de chauffeur. Bovenaan de kaart met de leverpunten, eronder per punt
// wanneer, waar, wat, wie uitzet, de foto van de plek, de opmerking, en knoppen voor de route en om te bellen.
import { useEffect, useMemo, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { sb, publiekeUrl } from './db';
import { metTekeningen } from './tekeningen';
import { leverLabel, leverTitel, leverInhoud, inhoudTekst, wanneerTekst, ophaalTekst, leverKader, leverGeojson, routeUrl, LEVER_KLEUR } from './leverpunten';

const T = {
  nl: { zonder: 'Nog zonder leverpunt', titel: 'Leverplan', leeg: 'Er zijn nog geen leverpunten voor jou.', route: 'Route', bel: 'Bel', uitzetten: 'Uitzetten door', ophalen: 'Ophalen', staan: 'Komt te staan', leveren: 'Leveren', opmerking: 'Opmerking', niets: 'Nog niets gekoppeld', kaartFout: 'De kaart kan hier niet getoond worden.', weg: 'Dit onderdeel is niet (meer) beschikbaar.', foto: 'Foto van de plek', alle: 'Alle punten' },
  fr: { zonder: 'Pas encore de point de livraison', titel: 'Plan de livraison', leeg: "Il n'y a pas encore de points de livraison pour vous.", route: 'Itinéraire', bel: 'Appeler', uitzetten: 'Mise en place par', ophalen: 'Enlèvement', staan: 'Emplacement', leveren: 'Livraison', opmerking: 'Remarque', niets: 'Rien de lié pour le moment', kaartFout: 'La carte ne peut pas être affichée ici.', weg: "Cette partie n'est pas (ou plus) disponible.", foto: 'Photo du lieu', alle: 'Tous les points' },
  en: { zonder: 'No delivery point yet', titel: 'Delivery plan', leeg: 'There are no delivery points for you yet.', route: 'Route', bel: 'Call', uitzetten: 'Set out by', ophalen: 'Pick-up', staan: 'Goes to', leveren: 'Delivery', opmerking: 'Note', niets: 'Nothing linked yet', kaartFout: 'The map cannot be shown here.', weg: 'This part is not (or no longer) available.', foto: 'Photo of the spot', alle: 'All points' },
};
const G = '#5B6472';

function Kaart({ plan, punten, itemsMap, vol, gekozen, onKies, t }) {
  const gast = useRef(null); const k = useRef(null); const [fout, setFout] = useState(false);
  const nu = useRef(null); nu.current = { punten, itemsMap, vol, gekozen, onKies };
  const teken = async () => {
    const x = k.current; if (!x) return; await x.klaar; if (k.current !== x) return;
    const s = nu.current;
    x.markers.forEach((m) => m.remove()); x.markers = [];
    const gek = s.punten.find((p) => p.id === s.gekozen) || null;
    x.map.getSource('lv-rand')?.setData(gek ? leverGeojson([gek], s.itemsMap, { gekozen: gek.id }).randen : { type: 'FeatureCollection', features: [] });
    // Eén merkteken per plek: meerdere leveringen op dezelfde plek delen hun nummer.
    const perPlek = new Map(); for (const p of s.punten) { const k = p.plek || p.id; if (!perPlek.has(k) || p.id === s.gekozen) perPlek.set(k, p); }
    for (const p of perPlek.values()) {
      const el = document.createElement('button'); el.type = 'button'; el.textContent = leverLabel(p); el.setAttribute('aria-label', leverTitel(p));
      Object.assign(el.style, { all: 'unset', boxSizing: 'border-box', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '700', fontSize: '13px', cursor: 'pointer', border: `3px solid ${LEVER_KLEUR}`, background: p.id === s.gekozen ? '#101828' : '#fff', color: p.id === s.gekozen ? '#fff' : LEVER_KLEUR, fontFamily: 'inherit' });
      el.addEventListener('click', (e) => { e.stopPropagation(); nu.current.onKies(p.id); });
      x.markers.push(new x.maplibregl.Marker({ element: el }).setLngLat(p.punt).addTo(x.map));
    }
    if (gek) { const b = leverKader(gek, s.itemsMap); if (b[0] === b[2] && b[1] === b[3]) x.map.jumpTo({ center: gek.punt, zoom: 18 }); else x.map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 70, maxZoom: 18.5, duration: 0 }); }
    else if (s.punten.length === 1) x.map.jumpTo({ center: s.punten[0].punt, zoom: 17 });
    else if (s.punten.length) { const b = s.punten.reduce((a, p) => [Math.min(a[0], p.punt[0]), Math.min(a[1], p.punt[1]), Math.max(a[2], p.punt[0]), Math.max(a[3], p.punt[1])], [Infinity, Infinity, -Infinity, -Infinity]); x.map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 50, maxZoom: 18, duration: 0 }); }
  };
  useEffect(() => {
    let weg = false;
    (async () => {
      try {
        const [mod, og, stijl] = await Promise.all([import('maplibre-gl'), import('./ondergronden'), import('./stijl')]);
        if (weg || !gast.current) return;
        const maplibregl = mod.default?.Map ? mod.default : mod;
        og.registreerProtocollen();
        try { og.kiesFotoVl(plan.instellingen); } catch { /* standaard luchtfoto */ }
        const start = Array.isArray(plan.centrum) ? plan.centrum : punten[0]?.punt || [4.4, 50.9];
        const map = new maplibregl.Map({ container: gast.current, style: og.basisStijl('luchtfoto', start), center: start, zoom: 15, attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false, pixelRatio: Math.min(window.devicePixelRatio || 1, 2), maxTileCacheZoomLevels: 2 });
        map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
        k.current = { map, maplibregl, markers: [], klaar: new Promise((ok) => map.once('load', () => {
          const leeg = { type: 'FeatureCollection', features: [] };
          map.addSource('fm-vormen', { type: 'geojson', data: leeg }); map.addSource('fm-labels', { type: 'geojson', data: leeg });
          for (const l of stijl.kaartLagen(start[1])) { try { map.addLayer(l); } catch { /* */ } }
          map.addSource('lv-rand', { type: 'geojson', data: leeg });
          map.addLayer({ id: 'lv-rand-w', type: 'line', source: 'lv-rand', paint: { 'line-color': '#ffffff', 'line-width': 6 } });
          map.addLayer({ id: 'lv-rand', type: 'line', source: 'lv-rand', paint: { 'line-color': LEVER_KLEUR, 'line-width': 3.5 } });
          const v = nu.current.vol;
          try { const { vormen } = stijl.naarGeojson(v.items, v.lagenMap, v.elementenMap, { camNamen: false }); stijl.zorgVoorPatronen(map, vormen.features, []); map.getSource('fm-vormen').setData(vormen); } catch (e) { console.warn('leverplan vormen', e); }
          try { og.klapBronvermeldingIn(map); } catch { /* blijft open */ }
          ok();
        })) };
        teken();
      } catch (e) { console.error('kaart leverplan', e); if (!weg) setFout(true); }
    })();
    return () => { weg = true; try { k.current?.map.remove(); } catch { /* al weg */ } k.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { teken(); }, [gekozen, punten]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={gast} style={{ position: 'absolute', inset: 0, background: '#DCDFE4' }}>{fout && <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: G, padding: 16, textAlign: 'center' }}>{t.kaartFout}</span>}</div>;
}

export default function DeelLeverplan({ token, deel, taal = 'nl' }) {
  const t = T[taal] || T.nl;
  const [d, setD] = useState(undefined);
  const [gekozen, setGekozen] = useState(null);
  const [groot, setGroot] = useState(null);
  useEffect(() => { sb().schema('maps').rpc('deel_link_leverplan', { p_token: token, p_deel: deel }).then(({ data }) => setD(data || null), () => setD(null)); }, [token, deel]);
  const vol = useMemo(() => {
    if (!d) return null;
    const elementen = metTekeningen(d.elementen || []);
    return { items: d.items || [], itemsMap: new Map((d.items || []).map((i) => [i.id, i])), lagenMap: new Map((d.lagen || []).map((l) => [l.id, l])), elementenMap: new Map(elementen.map((e) => [e.id, e])) };
  }, [d]);
  if (d === undefined) return null;
  if (!d) return <div style={{ padding: 24, color: G }}>{t.weg}</div>;
  const punten = d.leverpunten || [];
  // Wat van de leverancier nog geen leverpunt heeft: naam en aantal, onder de leverpunten.
  const zonder = Array.isArray(d.zonder) ? d.zonder : [];
  const zonderBlok = zonder.length > 0 && (
    <section style={{ padding: '16px', background: '#fff', borderBottom: '1px solid #E4E7EC' }}>
      <b style={{ display: 'block', fontSize: 16, marginBottom: 6 }}>{t.zonder}</b>
      {zonder.map((z) => <div key={z.naam} style={{ display: 'flex', gap: 10, padding: '7px 0', borderTop: '1px solid #EEF0F3' }}><span style={{ flex: 1 }}>{z.naam}</span><b>{z.aantal}</b></div>)}
    </section>
  );
  if (!punten.length) return zonder.length ? <div style={{ color: '#101828', fontSize: 14, maxWidth: 1100, margin: '0 auto' }}><p style={{ padding: '16px 16px 0', color: G }}>{t.leeg}</p>{zonderBlok}</div> : <div style={{ padding: 24, color: G }}>{t.leeg}</div>;
  const kies = (id) => { setGekozen(id); if (id) requestAnimationFrame(() => document.getElementById(`lv-${id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })); };
  const knop = { flex: 1, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', font: 'inherit', fontWeight: 600, textDecoration: 'none', boxSizing: 'border-box' };
  return (
    <div className="dl-lever" style={{ color: '#101828', fontSize: 14, maxWidth: 1100, margin: '0 auto', paddingBottom: 90 }}>
      <div style={{ position: 'sticky', top: 52, zIndex: 2, height: 'min(42vh, 380px)', background: '#DCDFE4', borderBottom: '1px solid #E4E7EC' }}>
        <div style={{ position: 'absolute', inset: 0 }}><Kaart plan={d.plan} punten={punten} itemsMap={vol.itemsMap} vol={vol} gekozen={gekozen} onKies={kies} t={t} /></div>
        {gekozen && <button type="button" onClick={() => setGekozen(null)} style={{ position: 'absolute', left: 10, top: 10, height: 36, padding: '0 12px', border: '1px solid #C4CAD4', background: '#fff', font: 'inherit', fontWeight: 600, cursor: 'pointer' }}>{t.alle}</button>}
      </div>
      {punten.map((p) => {
        const inh = leverInhoud(p, vol.itemsMap, vol.elementenMap, vol.lagenMap); const open = p.id === gekozen; const wn = wanneerTekst(p);
        return (
          <section key={p.id} id={`lv-${p.id}`} style={{ borderBottom: '1px solid #E4E7EC', background: '#fff', scrollMarginTop: 'calc(52px + min(42vh, 380px))' }}>
            <button type="button" aria-expanded={open} onClick={() => kies(open ? null : p.id)} style={{ all: 'unset', boxSizing: 'border-box', width: '100%', display: 'flex', gap: 12, alignItems: 'flex-start', padding: '14px 16px', cursor: 'pointer' }}>
              <span style={{ width: 34, height: 34, flex: 'none', border: `3px solid ${LEVER_KLEUR}`, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, background: open ? '#101828' : '#fff', color: open ? '#fff' : LEVER_KLEUR }}>{leverLabel(p)}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <b style={{ display: 'block', fontSize: 16 }}>{p.naam || leverTitel(p)}</b>
                <span style={{ display: 'block' }}>{[wn ? `${t.leveren} ${wn}` : '', ophaalTekst(p) ? `${t.ophalen} ${ophaalTekst(p)}` : '', d.leverancier ? null : p.leverancier].filter(Boolean).join(' · ')}</span>
                <span style={{ display: 'block', color: G }}>{inh.length ? inhoudTekst(inh) : t.niets}</span>
              </span>
            </button>
            {open && (
              <div style={{ padding: '0 16px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                {p.bestemming && <div><b>{t.staan}</b> {p.bestemming}</div>}
                {p.uitzetten && <div><b>{t.uitzetten}</b> {p.uitzetten}</div>}
                {p.opmerking && <div style={{ padding: 10, border: '1px solid #98A2B3', whiteSpace: 'pre-wrap' }}><b style={{ display: 'block', marginBottom: 2 }}>{t.opmerking}</b>{p.opmerking}</div>}
                {p.foto && <button type="button" onClick={() => setGroot(p.foto)} aria-label={t.foto} style={{ all: 'unset', cursor: 'zoom-in', display: 'block' }}><img src={publiekeUrl(p.foto)} alt={t.foto} loading="lazy" style={{ width: '100%', maxHeight: 320, objectFit: 'contain', background: '#F1F3F6', display: 'block' }} /></button>}
                {inh.length > 0 && <div>{inh.map((r) => <div key={r.sleutel} style={{ display: 'flex', gap: 10, padding: '7px 0', borderTop: '1px solid #EEF0F3' }}><span style={{ flex: 1 }}>{r.naam}{r.opmerking ? <span style={{ color: G }}> · {r.opmerking}</span> : null}</span><b>{r.aantal || `${Math.round(r.meter)} m`}</b></div>)}</div>}
                <div style={{ display: 'flex', gap: 8 }}>
                  <a href={routeUrl(p)} target="_blank" rel="noreferrer" style={{ ...knop, background: '#101828', color: '#fff' }}>{t.route}</a>
                  {p.tel && <a href={`tel:${String(p.tel).replace(/[^+\d]/g, '')}`} style={{ ...knop, border: '1px solid #C4CAD4', background: '#fff', color: '#101828' }}>{t.bel}{p.contact ? ` ${p.contact.split(/[ ·,]/)[0]}` : ''}</a>}
                </div>
                {!p.tel && p.contact && <div style={{ color: G }}>{p.contact}</div>}
              </div>
            )}
          </section>
        );
      })}
      {zonderBlok}
      {groot && <button type="button" aria-label="Sluiten" onClick={() => setGroot(null)} style={{ all: 'unset', position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(16,24,40,.92)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'zoom-out' }}><img src={publiekeUrl(groot)} alt={t.foto} style={{ maxWidth: '100%', maxHeight: '100%' }} /></button>}
    </div>
  );
}
