'use client';

// Branding · Waar hangt wat: per ontwerp status, maat, aantal en plekken, met de exports (drukorder, grafische dienst,
// opbouwfiches). Volledig scherm, zoals in het ontwerp.
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { publiekeUrl } from './db';
import { doekKleur } from './stijl';
import { ontwerpStatus } from './branding';
import { statusNaam } from './conceptdoek';
import { Icoon } from './iconen';

const KL = { concept: ['#FEF0C7', '#93370D'], grafisch: ['#D1E9FF', '#175CD3'], definitief: ['#DCFAE6', '#067647'] };

export default function WaarHangtScherm({ waar, doeken, elementenMap, onSluit, onKiesItem, acties }) {
  const [filter, setFilter] = useState('alle'); const [zoek, setZoek] = useState('');
  const rijen = useMemo(() => {
    const inGebruik = [...waar.values()].map((r) => ({ d: elementenMap.get(r.id), n: r.n, plekken: r.plekken }));
    const ongebruikt = doeken.filter((d) => !waar.has(d.id) && (d.event_id || d.plan_id)).map((d) => ({ d, n: 0, plekken: [] }));
    return [...inGebruik, ...ongebruikt].filter((r) => r.d).map((r) => ({ ...r, st: ontwerpStatus(r.d) }));
  }, [waar, doeken, elementenMap]);
  const tel = (k) => rijen.filter((r) => (k === 'alle' ? r.n > 0 : k === 'ongebruikt' ? !r.n : r.n > 0 && r.st === k)).length;
  const lijst = rijen.filter((r) => (filter === 'alle' ? r.n > 0 : filter === 'ongebruikt' ? !r.n : r.n > 0 && r.st === filter))
    .filter((r) => !zoek || r.d.naam.toLowerCase().includes(zoek.toLowerCase()))
    .sort((a, b) => b.n - a.n || a.d.naam.localeCompare(b.d.naam, 'nl'));
  const chip = (k, t) => <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} style={{ height: 34, padding: '0 12px', border: `1px solid ${filter === k ? '#101828' : k === 'ongebruikt' ? '#FDA29B' : '#D0D5DD'}`, background: filter === k ? '#101828' : '#fff', color: filter === k ? '#fff' : k === 'ongebruikt' ? '#B42318' : '#101828', font: 'inherit', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>{t} · {tel(k)}</button>;
  return createPortal(
    <div className="fm" role="dialog" aria-modal="true" aria-label="Waar hangt wat" style={{ position: 'fixed', inset: 0, zIndex: 2500, background: '#fff', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '16px 24px', borderBottom: '1px solid #E4E7EC', flexWrap: 'wrap' }}>
        <button type="button" className="fm-knop" onClick={onSluit}><Icoon naam="chevronlinks" maat={14} /> Terug naar de kaart</button>
        <b style={{ fontSize: 22, flex: 1, minWidth: 200 }}>Waar hangt wat</b>
        {acties}
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '14px 24px', flexWrap: 'wrap' }}>
        {chip('alle', 'Alle')}{chip('concept', 'Concept')}{chip('grafisch', 'Bij grafische dienst')}{chip('definitief', 'Definitief')}{chip('ongebruikt', 'Niet gebruikt')}
        <span style={{ flex: 1 }} />
        <input type="search" value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoek ontwerp" aria-label="Zoek ontwerp" style={{ width: 240, height: 36 }} />
      </div>
      <div style={{ flex: 1, overflow: 'auto', padding: '0 24px 24px' }}>
        <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, border: '1px solid #E4E7EC' }}>
          <thead><tr>
            {[['Ontwerp', '32%'], ['Status', '14%'], ['Maat', '12%'], ['Aantal', '7%'], ['Waar', '29%'], ['', '6%']].map(([t, w]) => <th key={t || 'k'} scope="col" style={{ width: w, textAlign: t === 'Aantal' ? 'right' : 'left', padding: '10px 12px', background: '#F9FAFB', fontSize: 13, color: '#475467', borderBottom: '1px solid #E4E7EC', position: 'sticky', top: 0 }}>{t}</th>)}
          </tr></thead>
          <tbody>
            {lijst.map((r) => (
              <tr key={r.d.id}>
                <th scope="row" style={{ textAlign: 'left', padding: '10px 12px', borderBottom: '1px solid #E4E7EC' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span style={{ width: 84, height: 46, flex: 'none', background: r.d.eigenschappen?.beeld ? `center / contain no-repeat url("${publiekeUrl(r.d.eigenschappen.beeld)}") #F2F4F7` : doekKleur(r.d) }} />
                    <span style={{ fontSize: 14 }}>{r.d.naam}</span>
                  </span>
                </th>
                <td style={{ padding: '10px 12px', borderBottom: '1px solid #E4E7EC' }}><span style={{ padding: '3px 8px', fontSize: 12, fontWeight: 600, background: KL[r.st][0], color: KL[r.st][1] }}>{statusNaam(r.st)}</span></td>
                <td style={{ padding: '10px 12px', borderBottom: '1px solid #E4E7EC', fontSize: 14 }}>{r.d.eigenschappen?.afmeting || '—'}</td>
                <td style={{ padding: '10px 12px', borderBottom: '1px solid #E4E7EC', fontSize: 15, fontWeight: 700, textAlign: 'right', color: r.n ? '#101828' : '#B42318' }}>{r.n}</td>
                <td style={{ padding: '10px 12px', borderBottom: '1px solid #E4E7EC', fontSize: 13, color: '#344054' }}>{r.plekken.length ? r.plekken.slice(0, 4).map((p) => p.tekst).join(' · ') + (r.plekken.length > 4 ? ` · +${r.plekken.length - 4}` : '') : 'Hangt nergens'}</td>
                <td style={{ padding: '10px 12px', borderBottom: '1px solid #E4E7EC' }}>{r.plekken[0] && <button type="button" className="fm-link" onClick={() => { onKiesItem(r.plekken[0].it.id); onSluit(); }}>Kaart</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!lijst.length && <div className="fm-sub" style={{ padding: 16 }}>Niets in deze lijst.</div>}
      </div>
    </div>,
    document.body,
  );
}
