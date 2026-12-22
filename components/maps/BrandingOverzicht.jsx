'use client';

// Branding · Waar hangt wat: per ontwerp status, maat, aantal en plekken, met alle exports
// (grafische dienst, opbouwfiches PDF en link, drukorder PDF en Excel). Zelfde inhoud in de projectfiche
// (tab Branding) en als volledig scherm vanuit de werkplek Branding.
import { useMemo, useState } from 'react';
import { maps, publiekeUrl, foutTekst } from './db';
import { doekKleur } from './stijl';
import { waarHangt, ontwerpStatus } from './branding';
import { statusNaam, conceptenPdf } from './conceptdoek';
import { isConcept } from './conceptvenster';
import { fichesVan, brandingFichesPdf, drukorderPdf } from './brandingfiche';

const KL = { concept: ['#FEF0C7', '#93370D'], grafisch: ['#D1E9FF', '#175CD3'], definitief: ['#DCFAE6', '#067647'] };
const veilig = (s) => String(s || 'plan').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').trim();

export default function BrandingOverzicht({ plan, items, elementenMap, doeken, lagen = [], schrijven, onKiesItem = null, kop = null }) {
  const waar = useMemo(() => waarHangt(items, elementenMap), [items, elementenMap]);
  const [filter, setFilter] = useState('alle'); const [zoek, setZoek] = useState('');
  const [bezig, setBezig] = useState(''); const [fout, setFout] = useState(''); const [link, setLink] = useState(null); const [laag, setLaag] = useState('');
  const rijen = useMemo(() => {
    const inGebruik = [...waar.values()].map((r) => ({ d: elementenMap.get(r.id), n: r.n, plekken: r.plekken }));
    const ongebruikt = doeken.filter((d) => !waar.has(d.id) && (d.event_id || d.plan_id)).map((d) => ({ d, n: 0, plekken: [] }));
    return [...inGebruik, ...ongebruikt].filter((r) => r.d).map((r) => ({ ...r, st: ontwerpStatus(r.d) }));
  }, [waar, doeken, elementenMap]);
  const past = (r, k) => (k === 'alle' ? r.n > 0 : k === 'ongebruikt' ? !r.n : r.n > 0 && r.st === k);
  const lijst = rijen.filter((r) => past(r, filter)).filter((r) => !zoek || r.d.naam.toLowerCase().includes(zoek.toLowerCase()))
    .sort((a, b) => b.n - a.n || a.d.naam.localeCompare(b.d.naam, 'nl'));
  const fiches = useMemo(() => fichesVan(items, elementenMap), [items, elementenMap]);
  const ficheLagen = useMemo(() => { const ids = new Set(fiches.map((f) => f.it.laag_id).filter(Boolean)); return lagen.filter((l) => ids.has(l.id)); }, [fiches, lagen]);
  const aantal = (id) => waar.get(id)?.n || 0;
  const concepten = doeken.filter((d) => isConcept(d) && (aantal(d.id) > 0 || d.event_id || d.plan_id));

  const doe = async (k, fn) => { setFout(''); setBezig(k); try { await fn(); } catch (e) { setFout(e?.message ? foutTekst(e) : 'Mislukt.'); } setBezig(''); };
  const ploegLink = () => doe('link', async () => {
    const b = await maps().from('deel_links').select('id, token').eq('plan_id', plan.id).eq('opties->>branding', 'true').is('ingetrokken_op', null).limit(1);
    let token = b.data?.[0]?.token;
    if (!token) {
      const r = await maps().from('deel_links').insert({ organisatie_id: plan.organisatie_id, plan_id: plan.id, naam: 'Opbouw branding', live: true, opties: { branding: true, taal: 'nl', ontvanger: { soort: 'Team' } } }).select('token').single();
      if (r.error) throw r.error; token = r.data.token;
    }
    const url = `${window.location.origin}/d/${token}`; setLink(url);
    try { await navigator.clipboard?.writeText(url); } catch { /* tonen volstaat */ }
  });
  const fichesPdf = () => doe('fiches', async () => {
    const ln = lagen.find((l) => l.id === laag)?.naam;
    await brandingFichesPdf({ fiches: fichesVan(items, elementenMap, { laagId: laag || null }), items, elementenMap, plan, link, titel: `Opbouwfiches branding${ln ? ` · ${ln}` : ''}`, bestand: `Opbouwfiches ${veilig(`${plan.naam || 'plan'}${ln ? ` ${ln}` : ''}`)}.pdf` });
  });
  const naarGrafisch = () => doe('grafisch', () => conceptenPdf(concepten.map((d) => ({ naam: d.naam, concept: d.eigenschappen.concept, aantal: aantal(d.id), status: d.eigenschappen.concept_status })), { titel: `Concepten · ${plan.naam || 'Plan'}`, bestand: `Concepten ${veilig(plan.naam)}.pdf` }));
  const drukRijen = () => [...waar.values()].map((r) => { const d = elementenMap.get(r.id); return { naam: d?.naam || '?', status: statusNaam(ontwerpStatus(d)), maat: d?.eigenschappen?.afmeting || '', n: r.n, waar: r.plekken.map((p) => p.tekst), beeld: d?.eigenschappen?.beeld || null, kleur: d ? doekKleur(d) : '#98A2B3' }; }).sort((a, b) => b.n - a.n);
  const drukPdf = () => doe('drukpdf', () => drukorderPdf({ rijen: drukRijen(), plan, bestand: `Drukorder ${veilig(plan.naam)}.pdf` }));
  const drukCsv = () => {
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const r = drukRijen().map((x) => [x.naam, x.status, x.maat, x.n, x.waar.join(' | ')].map(q).join(';'));
    const blob = new Blob([`\uFEFF${['Ontwerp;Status;Maat;Aantal doeken;Waar', ...r].join('\n')}`], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `Drukorder ${veilig(plan.naam)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  const knop = { height: 40, padding: '0 14px', border: '1px solid #D0D5DD', background: '#fff', color: '#101828', font: 'inherit', fontSize: 14, cursor: 'pointer' };
  const zwart = { ...knop, border: 0, background: '#101828', color: '#fff', fontWeight: 600 };
  const chip = (k, t) => <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} style={{ height: 34, padding: '0 12px', border: `1px solid ${filter === k ? '#101828' : k === 'ongebruikt' ? '#FDA29B' : '#D0D5DD'}`, background: filter === k ? '#101828' : '#fff', color: filter === k ? '#fff' : k === 'ongebruikt' ? '#B42318' : '#101828', font: 'inherit', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>{t} · {rijen.filter((r) => past(r, k)).length}</button>;
  const td = { padding: '10px 12px', borderBottom: '1px solid #E4E7EC', fontSize: 14, verticalAlign: 'middle' };
  const kaartKnop = (r) => {
    const id = r.plekken[0]?.it?.id; if (!id) return null;
    return onKiesItem ? <button type="button" onClick={() => onKiesItem(id)} style={{ border: 0, background: 'none', color: '#175CD3', font: 'inherit', cursor: 'pointer', padding: 0 }}>Kaart</button>
      : <a href={`/maps/${plan.id}?item=${id}`} style={{ color: '#175CD3' }}>Kaart</a>;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 220 }}>{kop}</div>
        {concepten.length > 0 && <button type="button" style={knop} disabled={!!bezig} onClick={naarGrafisch}>{bezig === 'grafisch' ? 'PDF maken…' : 'Naar grafische dienst · PDF 1:10'}</button>}
        <button type="button" style={knop} disabled={!!bezig || !waar.size} onClick={drukPdf}>{bezig === 'drukpdf' ? 'PDF maken…' : 'Drukorder · PDF'}</button>
        <button type="button" style={zwart} disabled={!waar.size} onClick={drukCsv}>Drukorder · Excel</button>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: 12, border: '1px solid #E4E7EC', background: '#F9FAFB' }}>
        <b style={{ fontSize: 14, marginRight: 4 }}>Opbouwfiches</b>
        <select value={laag} onChange={(e) => setLaag(e.target.value)} aria-label="Welke fiches" style={{ height: 40, font: 'inherit', fontSize: 14, minWidth: 220 }}>
          <option value="">Alle structuren en lijnen · {fiches.length}</option>
          {ficheLagen.map((l) => <option key={l.id} value={l.id}>Laag {l.naam} · {fichesVan(items, elementenMap, { laagId: l.id }).length}</option>)}
        </select>
        <button type="button" style={knop} disabled={!!bezig || !fiches.length} onClick={fichesPdf}>{bezig === 'fiches' ? 'PDF maken…' : 'PDF'}</button>
        {schrijven && <button type="button" style={knop} disabled={!!bezig} onClick={ploegLink}>{bezig === 'link' ? 'Link maken…' : link ? 'Link gekopieerd' : 'Link voor de opbouwploeg'}</button>}
        {link && <input readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Link voor de opbouwploeg" style={{ flex: 1, minWidth: 220, height: 38, font: 'inherit', fontSize: 13 }} />}
      </div>
      {fout && <div role="alert" style={{ padding: 10, background: '#FEF3F2', color: '#B42318', fontSize: 14 }}>{fout}</div>}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        {chip('alle', 'Alle')}{chip('concept', 'Concept')}{chip('grafisch', 'Bij grafische dienst')}{chip('definitief', 'Definitief')}{chip('ongebruikt', 'Niet gebruikt')}
        <span style={{ flex: 1 }} />
        <input type="search" value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoek ontwerp" aria-label="Zoek ontwerp" style={{ width: 240, height: 36, font: 'inherit', fontSize: 14, padding: '0 10px', border: '1px solid #D0D5DD' }} />
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', minWidth: 760, borderCollapse: 'separate', borderSpacing: 0, border: '1px solid #E4E7EC', background: '#fff' }}>
          <thead><tr>
            {[['Ontwerp', '32%'], ['Status', '14%'], ['Maat', '12%'], ['Aantal', '7%'], ['Waar', '29%'], ['', '6%']].map(([t, w]) => <th key={t || 'k'} scope="col" style={{ width: w, textAlign: t === 'Aantal' ? 'right' : 'left', padding: '10px 12px', background: '#F9FAFB', fontSize: 13, color: '#475467', fontWeight: 600, borderBottom: '1px solid #E4E7EC' }}>{t}</th>)}
          </tr></thead>
          <tbody>
            {lijst.map((r) => (
              <tr key={r.d.id}>
                <th scope="row" style={{ ...td, textAlign: 'left', fontWeight: 500 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span style={{ width: 84, height: 46, flex: 'none', background: r.d.eigenschappen?.beeld ? `center / contain no-repeat url("${publiekeUrl(r.d.eigenschappen.beeld)}") #F2F4F7` : doekKleur(r.d) }} />
                    <span>{r.d.naam}</span>
                  </span>
                </th>
                <td style={td}><span style={{ padding: '3px 8px', fontSize: 12, fontWeight: 600, background: KL[r.st][0], color: KL[r.st][1] }}>{statusNaam(r.st)}</span></td>
                <td style={td}>{r.d.eigenschappen?.afmeting || '—'}</td>
                <td style={{ ...td, fontWeight: 700, textAlign: 'right', color: r.n ? '#101828' : '#B42318' }}>{r.n}</td>
                <td style={{ ...td, fontSize: 13, color: '#344054' }}>{r.plekken.length ? r.plekken.slice(0, 4).map((p) => p.tekst).join(' · ') + (r.plekken.length > 4 ? ` · +${r.plekken.length - 4}` : '') : 'Hangt nergens'}</td>
                <td style={td}>{kaartKnop(r)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!lijst.length && <div style={{ padding: 16, color: '#475467', fontSize: 14 }}>{waar.size ? 'Niets in deze lijst.' : 'Nog geen ontwerpen op het plan.'}</div>}
      </div>
    </div>
  );
}
