'use client';

// IT: per netwerkbox de access points, camera's en kabel. Dezelfde weergave in de werkplek Techniek › IT
// (smal paneel) en in het tabblad IT van de fiche (breed), plus de PDF voor de leverancier.
// In het eigenschappenpaneel van een item: ItSectie (nummer, status, leverancier, kijkrichting, AP-afstand, box).
import { useMemo } from 'react';
import { itBerekening, itSoort, lengteM, apsOpLijn, AP_OM, STATUS } from './it';

const G = '#5B6472'; const L = '#E4E7EC';
const getal = (v) => Number(v).toLocaleString('nl-BE', { maximumFractionDigits: 0 });
const knop = { height: 32, padding: '0 12px', border: '1px solid #C4CAD4', background: '#fff', font: 'inherit', fontWeight: 600, cursor: 'pointer' };
const nrVan = (b, i) => (b.nr != null && b.nr !== '' ? b.nr : i + 1);
const statusTekst = (s) => (s === 'optie' ? 'Optie' : 'Bevestigd');
const camTekst = (b) => `${b.cams.length - b.camOptie}${b.camOptie ? ` + ${b.camOptie} optie` : ''}`;

export async function itPdf(r, titel) {
  const { jsPDF } = await import('jspdf'); await import('./pdfNaam');
  const { laadPdfStijl, kop, voet, sectie, tabel, onder } = await import('./pdfStijl');
  const S = await laadPdfStijl(null);
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const vervolg = () => kop(doc, S, { titel: `IT · ${titel} (vervolg)` });
  const t = r.totaal;
  let y = kop(doc, S, { titel: `IT · ${titel}`, sub: `${t.boxen} netwerkboxen · ${t.aps} access points · ${t.cams} camera's${t.camOptie ? ` + ${t.camOptie} optie` : ''}${t.kabel ? ` · ${getal(t.kabel)} m kabel` : ''}` });
  y = sectie(doc, S, y, 'Netwerkboxen');
  y = tabel(doc, S, y, [{ titel: 'Nr', breedte: 0.6 }, { titel: 'Netwerkbox', breedte: 3.4 }, { titel: 'Status', breedte: 1.2 }, { titel: 'AP', breedte: 0.8, rechts: true }, { titel: 'Camera', breedte: 1.2, rechts: true }, { titel: 'Kabel', breedte: 1, rechts: true }, { titel: 'Opmerking', breedte: 3 }],
    r.boxen.map((b, i) => [String(nrVan(b, i)), b.naam, statusTekst(b.status), String(b.aps), camTekst(b), b.kabel ? `${getal(b.kabel)} m` : '', b.opmerking]), { opNieuwBlad: vervolg }) + 4;
  const cams = r.boxen.flatMap((b, i) => b.cams.map((c) => [String(nrVan(b, i)), c.naam || 'Camera', c.velden?.it?.richting != null ? `${c.velden.it.richting}°` : '', statusTekst(c.velden?.it?.status)]));
  if (cams.length) {
    if (y > onder(doc, S) - 30) { doc.addPage(); y = vervolg(); }
    y = sectie(doc, S, y, "Camera's");
    y = tabel(doc, S, y, [{ titel: 'Box', breedte: 0.6 }, { titel: 'Camera', breedte: 4 }, { titel: 'Kijkrichting', breedte: 1.4 }, { titel: 'Status', breedte: 1.4 }], cams, { opNieuwBlad: vervolg }) + 4;
  }
  voet(doc, S, { bron: `IT · ${titel}` });
  doc.save(`IT - ${String(titel).replace(/[^\p{L}\p{N} ._-]+/gu, ' ').trim() || 'plan'}.pdf`);
}

export default function ItOverzicht({ plan, items, onKiesItem = null, breed = false }) {
  const r = useMemo(() => itBerekening(items || []), [items]);
  const t = r.totaal;
  const kies = (id) => (onKiesItem && id ? { role: 'button', tabIndex: 0, style: { cursor: 'pointer' }, onClick: () => onKiesItem(id), onKeyDown: (e) => { if (e.key === 'Enter') onKiesItem(id); } } : {});
  const raster = breed ? '44px minmax(0, 2.4fr) 110px 70px 110px 90px minmax(0, 2fr)' : '28px minmax(0, 1fr) 40px 56px';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: breed ? 16 : 0, color: '#101828', fontSize: 13 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: breed ? 0 : '12px', flexWrap: 'wrap' }}>
        <b style={{ fontSize: breed ? 18 : 15 }}>IT</b>
        <span style={{ color: G }}>{t.boxen} {t.boxen === 1 ? 'netwerkbox' : 'netwerkboxen'} · {t.aps} AP · {t.cams} camera&apos;s{t.camOptie ? ` + ${t.camOptie} optie` : ''}</span>
        <span style={{ flex: 1 }} />
        <button type="button" style={knop} disabled={!r.boxen.length} onClick={() => itPdf(r, plan?.naam || 'Plan')}>PDF</button>
      </div>
      {!r.boxen.length && <div style={{ padding: breed ? 0 : '0 12px 12px', color: G }}>Nog geen netwerkboxen. Kies in de werkplek Techniek › IT de knop Netwerkbox en klik waar ze staat; access points en camera&apos;s horen bij de dichtstbijzijnde box.</div>}
      {r.boxen.length > 0 && (
        <div style={{ borderTop: `1px solid ${L}` }}>
          <div style={{ display: 'grid', gridTemplateColumns: raster, gap: 8, padding: '8px 12px', background: '#F1F3F6', fontSize: 11.5, fontWeight: 600, color: G }}>
            <span>Nr</span><span>Netwerkbox</span>{breed && <span>Status</span>}<span style={{ textAlign: 'right' }}>AP</span><span style={{ textAlign: 'right' }}>Camera</span>{breed && <span style={{ textAlign: 'right' }}>Kabel</span>}{breed && <span>Opmerking</span>}
          </div>
          {r.boxen.map((b, i) => (
            <div key={b.id} {...kies(b.id)} style={{ display: 'grid', gridTemplateColumns: raster, gap: 8, padding: '9px 12px', borderBottom: `1px solid ${L}`, alignItems: 'center', cursor: onKiesItem ? 'pointer' : 'default' }}>
              <b>{nrVan(b, i)}</b>
              <span style={{ minWidth: 0 }}><span style={{ display: 'block', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.naam}</span>
                {!breed && <span style={{ display: 'block', color: G, fontSize: 12 }}>{[b.status === 'optie' ? 'Optie' : null, b.leverancier, b.kabel ? `${getal(b.kabel)} m kabel` : null].filter(Boolean).join(' · ') || 'Bevestigd'}</span>}
                {breed && b.leverancier && <span style={{ display: 'block', color: G, fontSize: 12 }}>{b.leverancier}</span>}</span>
              {breed && <span>{statusTekst(b.status)}</span>}
              <b style={{ textAlign: 'right' }}>{b.aps}</b>
              <b style={{ textAlign: 'right' }}>{camTekst(b)}</b>
              {breed && <span style={{ textAlign: 'right' }}>{b.kabel ? `${getal(b.kabel)} m` : ''}</span>}
              {breed && <span style={{ color: G }}>{b.opmerking}</span>}
            </div>
          ))}
          <div style={{ display: 'grid', gridTemplateColumns: raster, gap: 8, padding: '9px 12px', fontWeight: 700, alignItems: 'center' }}>
            <span /><span>Totaal</span>{breed && <span />}<span style={{ textAlign: 'right' }}>{t.aps}</span><span style={{ textAlign: 'right' }}>{t.cams}{t.camOptie ? ` + ${t.camOptie}` : ''}</span>{breed && <span style={{ textAlign: 'right' }}>{t.kabel ? `${getal(t.kabel)} m` : ''}</span>}{breed && <span />}
          </div>
          {(r.zonder.aps > 0 || r.zonder.cams.length > 0) && <div className="fm-melding" style={{ margin: '0 12px 12px' }}>{r.zonder.aps} AP en {r.zonder.cams.length} camera&apos;s horen bij geen enkele box: zet eerst een netwerkbox.</div>}
        </div>
      )}
    </div>
  );
}

// Eigenschappen van een IT-item (rechterpaneel).
export function ItSectie({ item, items, schrijven, onWijzig }) {
  const s = itSoort(item);
  const r = useMemo(() => (s ? itBerekening(items || []) : null), [s, items]);
  if (!s) return null;
  const vi = item.velden?.it || {};
  const zet = (patch) => { const n = { ...vi, ...patch }; for (const k of Object.keys(n)) if (n[k] == null || n[k] === '') delete n[k]; onWijzig({ velden: { ...(item.velden || {}), it: { ...n, soort: s } } }); };
  const getalVeld = (label, sleutel, plh, breedte = 80) => (
    <label className="fm-sub" style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6 }}>{label}
      <input className="fm-in" style={{ width: breedte }} inputMode="decimal" disabled={!schrijven} placeholder={plh} defaultValue={vi[sleutel] ?? ''} key={`${item.id}${sleutel}${vi[sleutel] ?? ''}`}
        onBlur={(e) => { const t = String(e.target.value).trim(); const v = Number(t.replace(',', '.')); if (t === '') zet({ [sleutel]: null }); else if (Number.isFinite(v)) zet({ [sleutel]: v }); }} /></label>
  );
  const statusKies = (
    <div className="fm-veld" style={{ marginTop: 6 }}>Status
      <div className="fm-segment">{STATUS.map(([k, t]) => <button key={k} type="button" className={(vi.status || 'bevestigd') === k ? 'aan' : ''} disabled={!schrijven} onClick={() => zet({ status: k })}>{t}</button>)}</div>
    </div>
  );
  const box = s !== 'box' ? r.boxen.find((b) => b.cams.some((c) => c.id === item.id) || b.apItems.some((a) => a.id === item.id) || b.kabels.some((k) => k.id === item.id)) : null;
  const boxKies = s !== 'box' && r.boxen.length > 0 && (
    <label className="fm-sub" style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6 }}>Netwerkbox
      <select className="fm-in" value={vi.box || ''} disabled={!schrijven} onChange={(e) => zet({ box: e.target.value || null })}>
        <option value="">{box && !vi.box ? `Dichtstbij: ${box.naam}` : 'Dichtstbij'}</option>
        {r.boxen.map((b, i) => <option key={b.id} value={b.id}>{nrVan(b, i)} · {b.naam}</option>)}
      </select></label>
  );
  const eigen = s === 'box' ? r.boxen.find((b) => b.id === item.id) : null;
  return (
    <div className="fm-sectie">
      <div className="fm-kop">IT</div>
      {s === 'box' && <>
        {eigen && <div className="fm-tr-feit"><span>Hangt eraan</span><b>{eigen.aps} AP · {camTekst(eigen)} camera{eigen.kabel ? ` · ${getal(eigen.kabel)} m kabel` : ''}</b></div>}
        {getalVeld('Nummer', 'nr', 'Bv. 3', 64)}
        {statusKies}
        <label className="fm-sub" style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6 }}>Leverancier
          <input className="fm-in" style={{ flex: 1, minWidth: 0 }} disabled={!schrijven} placeholder="Bv. iBite" defaultValue={vi.leverancier ?? ''} key={`lev${item.id}${vi.leverancier ?? ''}`} onBlur={(e) => { if ((vi.leverancier ?? '') !== e.target.value.trim()) zet({ leverancier: e.target.value.trim() }); }} /></label>
        {getalVeld('Kabel in m (zonder getekende kabel)', 'kabel_m', '0', 80)}
        <label className="fm-sub" style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6 }}>Opmerking
          <input className="fm-in" style={{ flex: 1, minWidth: 0 }} disabled={!schrijven} placeholder="Bv. kassa's en betaalterminals" defaultValue={vi.opmerking ?? ''} key={`opm${item.id}${vi.opmerking ?? ''}`} onBlur={(e) => { if ((vi.opmerking ?? '') !== e.target.value.trim()) zet({ opmerking: e.target.value.trim() }); }} /></label>
      </>}
      {s === 'aplijn' && <>
        <div className="fm-tr-feit"><span>Access points</span><b>{apsOpLijn(item)} op {getal(lengteM(item.geometrie))} m</b></div>
        {getalVeld('Om de … m', 'om', String(AP_OM), 64)}
      </>}
      {s === 'camera' && <>
        {getalVeld('Kijkrichting in graden', 'richting', 'Bv. 240', 70)}
        {statusKies}
      </>}
      {s === 'kabel' && <div className="fm-tr-feit"><span>Lengte</span><b>{getal(lengteM(item.geometrie))} m</b></div>}
      {boxKies}
    </div>
  );
}
