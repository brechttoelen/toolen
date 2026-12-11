'use client';

// Water: per waterpunt wat eraan hangt, aanvraag en debiet, wat je moet nakijken, de stuklijst en de afvoer.
// Dezelfde weergave in de werkplek Water (smal paneel) en in het tabblad Water van de fiche (breed).
import { vanTot, minVoor } from './vanTot';
import { useMemo } from 'react';
import { waterBerekening, isWaterpunt, AANVRAAG, AFVOER, DARM_STUK } from './water';
import { SOORT_NAAM } from './vasteAansluitingen';

const G = '#5B6472'; const L = '#E4E7EC';
const getal = (v, d = 1) => Number(v).toLocaleString('nl-BE', { maximumFractionDigits: d });
const meter = (v) => `${getal(Math.round(v), 0)} m`;
const kop = { padding: '8px 12px', background: '#F1F3F6', fontSize: 11.5, fontWeight: 600, color: G };
const veld = { height: 32, border: '1px solid #C4CAD4', padding: '0 8px', font: 'inherit', background: '#fff', width: '100%', boxSizing: 'border-box' };
const knop = { height: 32, padding: '0 12px', border: '1px solid #C4CAD4', background: '#fff', font: 'inherit', fontWeight: 600, cursor: 'pointer' };

export function waterVan({ plan, items, vast, elementenMap }) { return waterBerekening({ items, vast, elementenMap, inst: plan?.instellingen?.water || null }); }

export async function waterPdf(r, titel) {
  const { jsPDF } = await import('jspdf'); await import('./pdfNaam');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true }); const B = 210;
  // Het standaardlettertype van de PDF kent het teken voor de derde macht niet: m3 voluit.
  const tekst0 = doc.text.bind(doc); doc.text = (t, ...r) => tekst0(typeof t === 'string' ? t.replace(/³/g, '3') : t, ...r); const M = 14; let y = 18;
  const regel = (h = 6) => { y += h; if (y > 282) { doc.addPage(); y = 18; } };
  const rij = (kolommen, vet = false) => { doc.setFont('helvetica', vet ? 'bold' : 'normal'); doc.setFontSize(9); let x = M; for (const [t, w, rechts] of kolommen) { const s = doc.splitTextToSize(String(t ?? '').replace(/³/g, '3'), w - 2)[0] || ''; doc.text(s, rechts ? x + w - 2 : x, y, rechts ? { align: 'right' } : undefined); x += w; } doc.setDrawColor(228, 231, 236); doc.line(M, y + 2, B - M, y + 2); regel(); };
  const titelR = (t) => { regel(3); doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text(t, M, y); regel(7); };
  doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.text(`Water · ${titel}`, M, y); regel(5);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(91, 100, 114); doc.text(`${r.punten.length} ${r.punten.length === 1 ? 'waterpunt' : 'waterpunten'} in gebruik · ${meter(r.totaal)} darm · ${new Date().toLocaleDateString('nl-BE')}`, M, y); doc.setTextColor(0, 0, 0); regel(4);
  for (const p of r.punten) {
    titelR(`${p.va.naam || 'Waterpunt'} · ${SOORT_NAAM[p.va.soort] || ''}`);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
    doc.text(`Aanvraag: ${(AANVRAAG.find(([k]) => k === p.aanvraag) || AANVRAAG[0])[1]} · Gevraagd: ${getal(p.gevraagd)} m³/u${p.debiet ? ` · Beschikbaar: ${getal(p.debiet)} m³/u` : ''} · Darm: ${meter(p.lengte)}`, M, y); regel(6);
    rij([['Verbruiker', 92], ['Darm', 30, true], ['Verbruik', 30, true], ['', 30]], true);
    for (const v of p.verbruikers) rij([[v.naam, 92], [meter(v.lengte), 30, true], [v.verbruik ? `${getal(v.verbruik)} m³/u` : '', 30, true], ['', 30]]);
  }
  if (r.stuklijst.length) { titelR('Stuklijst'); rij([['Wat', 80], ['Aantal', 22, true], ['', 6], ['Waarvoor', 74]], true); for (const s of r.stuklijst) rij([[s.naam, 80], [s.aantal, 22, true], ['', 6], [s.uitleg, 74]]); }
  if (r.afvoer.length) { titelR('Afvoer'); rij([['Verbruiker', 70], ['Afvoer', 40], ['Tank', 24, true], ['', 6], ['Ledigen', 42]], true); for (const a of r.afvoer) rij([[a.naam, 70], [(AFVOER.find(([k]) => k === a.afvoer) || AFVOER[0])[1], 40], [a.tank ? `${getal(a.tank)} m³` : '', 24, true], ['', 6], [a.ledigen, 42]]); }
  if (r.meldingen.length) { titelR('Nakijken'); doc.setFont('helvetica', 'normal'); doc.setFontSize(9); for (const m of r.meldingen) { for (const s of doc.splitTextToSize(`- ${m.tekst}`, B - 2 * M)) { doc.text(s, M, y); regel(4.6); } } }
  doc.save(`Water - ${String(titel).replace(/[^\p{L}\p{N} ._-]+/gu, ' ').trim() || 'plan'}.pdf`);
}

export default function WaterOverzicht({ plan, items, vast = [], elementenMap, schrijven, onPlan, onKiesItem = null, breed = false }) {
  const inst = plan?.instellingen?.water || {};
  const r = useMemo(() => waterBerekening({ items, vast, elementenMap, inst }), [items, vast, elementenMap, plan?.instellingen?.water]); // eslint-disable-line react-hooks/exhaustive-deps
  const zetPunt = (id, patch) => onPlan?.({ instellingen: { ...(plan.instellingen || {}), water: { ...inst, punten: { ...(inst.punten || {}), [id]: { ...(inst.punten?.[id] || {}), ...patch } } } } });
  const ongebruikt = vast.filter(isWaterpunt).filter((v) => !r.punten.some((p) => p.va.id === v.id));
  const kies = (id) => (onKiesItem && id ? { role: 'button', tabIndex: 0, style: { cursor: 'pointer' }, onClick: () => onKiesItem(id), onKeyDown: (e) => { if (e.key === 'Enter') onKiesItem(id); } } : {});
  const raster = breed ? 'minmax(0, 2.2fr) 110px 110px' : 'minmax(0, 1fr) 64px 76px';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: breed ? 16 : 0, color: '#101828', fontSize: 13 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: breed ? 0 : '12px', flexWrap: 'wrap' }}>
        <b style={{ fontSize: breed ? 18 : 15 }}>Water</b>
        <span style={{ color: G }}>{r.punten.length} {r.punten.length === 1 ? 'waterpunt' : 'waterpunten'} in gebruik · {meter(r.totaal)} darm</span>
        <span style={{ flex: 1 }} />
        <button type="button" style={knop} disabled={!r.darmen.length} onClick={() => waterPdf(r, plan?.naam || 'Plan')}>PDF</button>
      </div>
      {!r.darmen.length && <div style={{ padding: breed ? 0 : '0 12px 12px', color: G }}>Nog geen darmen getekend. Kies in de werkplek Water de knop Darm en trek een lijn van een hydrant of tappunt naar de verbruiker.</div>}
      {r.punten.map((p) => (
        <div key={p.va.id} style={{ background: '#fff', border: breed ? `1px solid ${L}` : 0, borderTop: `1px solid ${L}` }}>
          <div style={{ padding: '10px 12px' }}><b style={{ display: 'block' }}>{p.va.naam || 'Waterpunt'}</b><span style={{ color: G }}>{SOORT_NAAM[p.va.soort] || 'Waterpunt'} · {meter(p.lengte)} darm · {getal(p.gevraagd)} m³/u gevraagd</span></div>
          <div style={{ padding: '0 12px 10px', display: 'grid', gridTemplateColumns: breed ? '220px 220px' : '1fr 1fr', gap: 10 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: G }}>Aanvraag
              <select style={veld} value={p.aanvraag} disabled={!schrijven} onChange={(e) => zetPunt(p.va.id, { aanvraag: e.target.value })}>{AANVRAAG.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: G }}>Beschikbaar in m³ per uur
              <input style={veld} inputMode="decimal" disabled={!schrijven} defaultValue={p.debiet || ''} key={`${p.va.id}${p.debiet}`} onBlur={(e) => { const v = Number(String(e.target.value).replace(',', '.')); const n = Number.isFinite(v) && v > 0 ? v : null; if ((p.debiet || null) !== n) zetPunt(p.va.id, { debiet: n }); }} /></label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: G }}>In gebruik van
              <input style={veld} type="date" disabled={!schrijven} defaultValue={p.van || ''} key={`v${p.va.id}${p.van}`} onBlur={(e) => { if ((p.van || '') !== e.target.value) zetPunt(p.va.id, vanTot(p.van, p.tot, 'van', e.target.value, { vul: true })); }} /></label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: G }}>Tot en met
              <input style={veld} type="date" disabled={!schrijven} min={minVoor(p.van)} defaultValue={p.tot || ''} key={`t${p.va.id}${p.tot}`} onBlur={(e) => { if ((p.tot || '') !== e.target.value) zetPunt(p.va.id, vanTot(p.van, p.tot, 'tot', e.target.value, { vul: true })); }} /></label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: G, gridColumn: '1 / -1', maxWidth: breed ? 450 : undefined }}>Opmerking voor de beheerder
              <input style={veld} disabled={!schrijven} defaultValue={p.opmerking || ''} key={`o${p.va.id}${p.opmerking}`} onBlur={(e) => { const v = e.target.value.trim(); if ((p.opmerking || '') !== v) zetPunt(p.va.id, { opmerking: v || null }); }} /></label>
          </div>
          <div style={{ ...kop, display: 'grid', gridTemplateColumns: raster, gap: 8 }}><span>Wat eraan hangt</span><span style={{ textAlign: 'right' }}>Darm</span><span style={{ textAlign: 'right' }}>Verbruik</span></div>
          {p.verbruikers.map((v) => <div key={v.it.id} {...kies(v.it.id)} style={{ display: 'grid', gridTemplateColumns: raster, gap: 8, padding: '8px 12px', borderTop: '1px solid #EEF0F3', cursor: onKiesItem ? 'pointer' : undefined }}><span>{v.naam}</span><span style={{ textAlign: 'right' }}>{meter(v.lengte)}</span><span style={{ textAlign: 'right', color: G }}>{v.verbruik ? `${getal(v.verbruik)} m³/u` : ''}</span></div>)}
          {!p.verbruikers.length && <div style={{ padding: '8px 12px', color: G, borderTop: '1px solid #EEF0F3' }}>Nog geen verbruiker aan het einde van een darm.</div>}
        </div>
      ))}
      {r.meldingen.length > 0 && <div style={{ background: '#fff', border: breed ? `1px solid ${L}` : 0, borderTop: `1px solid ${L}` }}>
        <div style={kop}>Nakijken</div>
        {r.meldingen.map((m, k) => <div key={k} {...kies(m.ids[0])} style={{ padding: '8px 12px', borderTop: '1px solid #EEF0F3', borderLeft: `3px solid ${m.soort === 'fout' ? '#B42318' : '#B54708'}`, background: m.soort === 'fout' ? '#FEF3F2' : '#FFFAEB', cursor: onKiesItem && m.ids[0] ? 'pointer' : undefined }}>{m.tekst}</div>)}
      </div>}
      {r.stuklijst.length > 0 && <div style={{ background: '#fff', border: breed ? `1px solid ${L}` : 0, borderTop: `1px solid ${L}` }}>
        <div style={{ ...kop, display: 'grid', gridTemplateColumns: breed ? 'minmax(0, 2fr) 90px minmax(0, 2fr)' : 'minmax(0, 1fr) 56px', gap: 8 }}><span>Stuklijst</span><span style={{ textAlign: 'right' }}>Aantal</span>{breed && <span>Waarvoor</span>}</div>
        {r.stuklijst.map((s) => <div key={s.naam} style={{ display: 'grid', gridTemplateColumns: breed ? 'minmax(0, 2fr) 90px minmax(0, 2fr)' : 'minmax(0, 1fr) 56px', gap: 8, padding: '8px 12px', borderTop: '1px solid #EEF0F3' }}><span>{s.naam}</span><b style={{ textAlign: 'right' }}>{s.aantal}</b>{breed && <span style={{ color: G }}>{s.uitleg}</span>}</div>)}
      </div>}
      {r.afvoer.length > 0 && <div style={{ background: '#fff', border: breed ? `1px solid ${L}` : 0, borderTop: `1px solid ${L}` }}>
        <div style={{ ...kop, display: 'grid', gridTemplateColumns: breed ? 'minmax(0, 2fr) 160px 90px minmax(0, 1.4fr)' : 'minmax(0, 1fr) 110px', gap: 8 }}><span>Afvoer</span><span>Naar</span>{breed && <span style={{ textAlign: 'right' }}>Tank</span>}{breed && <span>Ledigen</span>}</div>
        {r.afvoer.map((a) => <div key={a.it.id} {...kies(a.it.id)} style={{ display: 'grid', gridTemplateColumns: breed ? 'minmax(0, 2fr) 160px 90px minmax(0, 1.4fr)' : 'minmax(0, 1fr) 110px', gap: 8, padding: '8px 12px', borderTop: '1px solid #EEF0F3', cursor: onKiesItem ? 'pointer' : undefined }}><span>{a.naam}</span><span style={{ color: a.afvoer ? undefined : '#B54708' }}>{(AFVOER.find(([k]) => k === a.afvoer) || AFVOER[0])[1]}</span>{breed && <span style={{ textAlign: 'right' }}>{a.tank ? `${getal(a.tank)} m³` : ''}</span>}{breed && <span style={{ color: G }}>{a.ledigen}</span>}</div>)}
      </div>}
      {ongebruikt.length > 0 && <div style={{ padding: breed ? 0 : '10px 12px', color: G }}>{ongebruikt.length} {ongebruikt.length === 1 ? 'waterpunt' : 'waterpunten'} in de buurt niet in gebruik{breed ? `: ${ongebruikt.slice(0, 12).map((v) => v.naam || SOORT_NAAM[v.soort]).join(', ')}${ongebruikt.length > 12 ? ' …' : ''}` : ''}.</div>}
      <div style={{ padding: breed ? 0 : '0 12px 12px', color: G, fontSize: 12 }}>Darmen per {DARM_STUK} m met 10 procent speling. Geen drukberekening: het beschikbare debiet vul je in volgens de waterbeheerder.</div>
    </div>
  );
}
