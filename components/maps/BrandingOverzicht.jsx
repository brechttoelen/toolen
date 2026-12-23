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
import { fichesVan, brandingFichesPdf, drukorderPdf, isKlaar } from './brandingfiche';

const KL = { concept: ['#FEF0C7', '#93370D'], grafisch: ['#D1E9FF', '#175CD3'], definitief: ['#DCFAE6', '#067647'] };
const veilig = (s) => String(s || 'plan').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').trim();

export default function BrandingOverzicht({ plan, items, elementenMap, doeken, lagen = [], schrijven, beheerder = false, onKiesItem = null, kop = null }) {
  // versie: na hernoemen of een statuswijziging opnieuw rekenen (namen en statussen zitten in de objecten zelf).
  const [versie, setVersie] = useState(0); const opnieuw = () => setVersie((v) => v + 1);
  const waar = useMemo(() => waarHangt(items, elementenMap), [items, elementenMap, versie]); // eslint-disable-line react-hooks/exhaustive-deps
  const [weergave, setWeergave] = useState('plek'); const [filter, setFilter] = useState('alle'); const [zoek, setZoek] = useState('');
  const [bezig, setBezig] = useState(''); const [fout, setFout] = useState(''); const [link, setLink] = useState(null); const [laag, setLaag] = useState('');
  const rijen = useMemo(() => {
    const inGebruik = [...waar.values()].map((r) => ({ d: elementenMap.get(r.id), n: r.n, plekken: r.plekken }));
    const ongebruikt = doeken.filter((d) => !waar.has(d.id) && (d.event_id || d.plan_id)).map((d) => ({ d, n: 0, plekken: [] }));
    return [...inGebruik, ...ongebruikt].filter((r) => r.d).map((r) => ({ ...r, st: ontwerpStatus(r.d) }));
  }, [waar, doeken, elementenMap, versie]); // eslint-disable-line react-hooks/exhaustive-deps
  const past = (r, k) => (k === 'alle' ? r.n > 0 : k === 'ongebruikt' ? !r.n : r.n > 0 && r.st === k);
  const lijst = rijen.filter((r) => past(r, filter)).filter((r) => !zoek || r.d.naam.toLowerCase().includes(zoek.toLowerCase()))
    .sort((a, b) => b.n - a.n || a.d.naam.localeCompare(b.d.naam, 'nl'));
  const fiches = useMemo(() => fichesVan(items, elementenMap), [items, elementenMap, versie]); // eslint-disable-line react-hooks/exhaustive-deps
  const ficheLagen = useMemo(() => { const ids = new Set(fiches.map((f) => f.it.laag_id).filter(Boolean)); return lagen.filter((l) => ids.has(l.id)); }, [fiches, lagen]);
  const aantal = (id) => waar.get(id)?.n || 0;
  const concepten = doeken.filter((d) => isConcept(d) && (aantal(d.id) > 0 || d.event_id || d.plan_id));

  const [gekopieerd, setGekopieerd] = useState(null);
  const doe = async (k, fn) => { setFout(''); setBezig(k); let r = null; try { r = await fn(); } catch (e) { setFout(e?.message ? foutTekst(e) : 'Mislukt.'); } setBezig(''); return r; };
  const ploegLink = () => doe('link', async () => {
    const b = await maps().from('deel_links').select('id, token').eq('plan_id', plan.id).eq('opties->>branding', 'true').is('ingetrokken_op', null).limit(1);
    let token = b.data?.[0]?.token;
    if (!token) {
      const r = await maps().from('deel_links').insert({ organisatie_id: plan.organisatie_id, plan_id: plan.id, naam: 'Opbouw branding', live: true, opties: { branding: true, taal: 'nl', ontvanger: { soort: 'Team' } } }).select('token').single();
      if (r.error) throw r.error; token = r.data.token;
    }
    const url = `${window.location.origin}/d/${token}`; setLink(url);
    try { await navigator.clipboard?.writeText(url); } catch { /* tonen volstaat */ }
    return url;
  });
  const ficheLink = async (f) => { const basis = link || await ploegLink(); if (!basis) return; const u = `${basis}#item=${f.it.id}`; try { await navigator.clipboard?.writeText(u); } catch { /* */ } setGekopieerd(f.it.id); setTimeout(() => setGekopieerd(null), 2500); };
  const fichePdf = (f) => doe(`pdf${f.it.id}`, () => brandingFichesPdf({ fiches: [f], items, elementenMap, plan, lagen, link: link || null, bestand: `Opbouwfiche ${veilig(f.titel)}.pdf` }));
  const fichesPdf = () => doe('fiches', async () => {
    const ln = lagen.find((l) => l.id === laag)?.naam;
    await brandingFichesPdf({ fiches: fichesVan(items, elementenMap, { laagId: laag || null }), items, elementenMap, plan, lagen, link, titel: `Opbouwfiches branding${ln ? ` · ${ln}` : ''}`, bestand: `Opbouwfiches ${veilig(`${plan.naam || 'plan'}${ln ? ` ${ln}` : ''}`)}.pdf` });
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
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <div role="tablist" aria-label="Weergave" style={{ display: 'flex', border: '1px solid #D0D5DD' }}>
          {[['plek', 'Per structuur of lijn'], ['ontwerp', 'Per ontwerp']].map(([k, t]) => <button key={k} type="button" role="tab" aria-selected={weergave === k} onClick={() => setWeergave(k)} style={{ height: 38, padding: '0 14px', border: 0, background: weergave === k ? '#101828' : '#fff', color: weergave === k ? '#fff' : '#101828', font: 'inherit', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>{t}</button>)}
        </div>
        <span style={{ flex: 1 }} />
        {schrijven && <button type="button" style={knop} disabled={!!bezig} onClick={ploegLink}>{bezig === 'link' ? 'Link maken…' : link ? 'Link gekopieerd' : 'Link voor de opbouwploeg'}</button>}
        {weergave === 'plek' && ficheLagen.length > 0 && <>
          <select value={laag} onChange={(e) => setLaag(e.target.value)} aria-label="Fiches van één laag" style={{ height: 40, font: 'inherit', fontSize: 14 }}>
            <option value="">Laag kiezen…</option>
            {ficheLagen.map((l) => <option key={l.id} value={l.id}>Laag {l.naam} · {fichesVan(items, elementenMap, { laagId: l.id }).length}</option>)}
          </select>
          {laag && <button type="button" style={knop} disabled={!!bezig} onClick={fichesPdf}>{bezig === 'fiches' ? 'PDF maken…' : 'Fiches van die laag · PDF'}</button>}
        </>}
      </div>
      {link && <input readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Link voor de opbouwploeg" style={{ height: 38, font: 'inherit', fontSize: 13, padding: '0 10px' }} />}
      {fout && <div role="alert" style={{ padding: 10, background: '#FEF3F2', color: '#B42318', fontSize: 14 }}>{fout}</div>}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        {weergave === 'ontwerp' && <>{chip('alle', 'Alle')}{chip('concept', 'Concept')}{chip('grafisch', 'Bij grafische dienst')}{chip('definitief', 'Definitief')}{chip('ongebruikt', 'Niet gebruikt')}</>}
        <span style={{ flex: 1 }} />
        <input type="search" value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder={weergave === 'plek' ? 'Zoek structuur of lijn' : 'Zoek ontwerp'} aria-label="Zoeken" style={{ width: 240, height: 36, font: 'inherit', fontSize: 14, padding: '0 10px', border: '1px solid #D0D5DD' }} />
      </div>
      {weergave === 'plek' && <PerPlek elementenMap={elementenMap} magOntwerp={(d) => schrijven && (!!(d?.event_id || d?.plan_id) || beheerder)} onWijzig={opnieuw} fiches={fiches.filter((f) => !zoek || `${f.titel} ${f.sub}`.toLowerCase().includes(zoek.toLowerCase()))} lagen={lagen} bezig={bezig} gekopieerd={gekopieerd} schrijven={schrijven} onPdf={fichePdf} onLink={ficheLink} kaart={(id) => (onKiesItem ? <button type="button" onClick={() => onKiesItem(id)} style={{ border: 0, background: 'none', color: '#175CD3', font: 'inherit', cursor: 'pointer', padding: 0 }}>Kaart</button> : <a href={`/maps/${plan.id}?item=${id}`} style={{ color: '#175CD3' }}>Kaart</a>)} />}
      {weergave === 'ontwerp' && <div style={{ overflowX: 'auto' }}>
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
                    <Naam d={r.d} mag={schrijven && (!!(r.d.event_id || r.d.plan_id) || beheerder)} onWijzig={opnieuw} />
                  </span>
                </th>
                <td style={td}><Status d={r.d} mag={schrijven && (!!(r.d.event_id || r.d.plan_id) || beheerder)} onWijzig={opnieuw} /></td>
                <td style={td}>{r.d.eigenschappen?.afmeting || '—'}</td>
                <td style={{ ...td, fontWeight: 700, textAlign: 'right', color: r.n ? '#101828' : '#B42318' }}>{r.n}</td>
                <td style={{ ...td, fontSize: 13, color: '#344054' }}>{r.plekken.length ? r.plekken.slice(0, 4).map((p) => p.tekst).join(' · ') + (r.plekken.length > 4 ? ` · +${r.plekken.length - 4}` : '') : 'Hangt nergens'}</td>
                <td style={td}>{kaartKnop(r)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!lijst.length && <div style={{ padding: 16, color: '#475467', fontSize: 14 }}>{waar.size ? 'Niets in deze lijst.' : 'Nog geen ontwerpen op het plan.'}</div>}
      </div>}
    </div>
  );
}

// Per structuur of lijn: wat erop hangt (de doeken groot genoeg om te herkennen), hoeveel gehangen, en export per stuk.
function PerPlek({ fiches, lagen, bezig, gekopieerd, schrijven, onPdf, onLink, kaart, elementenMap, magOntwerp, onWijzig }) {
  const laagNaam = new Map(lagen.map((l) => [l.id, l.naam]));
  const groepen = new Map();
  for (const f of fiches) { const k = laagNaam.get(f.it.laag_id) || 'Zonder laag'; if (!groepen.has(k)) groepen.set(k, []); groepen.get(k).push(f); }
  const knop = { height: 36, padding: '0 12px', border: '1px solid #D0D5DD', background: '#fff', color: '#101828', font: 'inherit', fontSize: 13, cursor: 'pointer' };
  if (!fiches.length) return <div style={{ padding: 16, color: '#475467', fontSize: 14 }}>Nog geen structuren of lijnen met een doek.</div>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {[...groepen.entries()].sort((a, b) => a[0].localeCompare(b[0], 'nl', { numeric: true })).map(([g, lst]) => (
        <section key={g} aria-label={g} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {groepen.size > 1 && <h3 style={{ margin: 0, fontSize: 15 }}>{g} · {lst.length}</h3>}
          {lst.map((f) => {
            const n = f.rijen.reduce((s, r) => s + r.n, 0); const klaar = f.rijen.filter((r) => isKlaar(f.it, r)).length;
            return (
              <div key={f.it.id} style={{ border: '1px solid #E4E7EC', background: '#fff', padding: 12, display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                  <ItemNaam it={f.it} titel={f.titel} mag={schrijven} onWijzig={onWijzig} />
                  <span style={{ fontSize: 13, color: '#475467' }}>{[f.sub !== f.titel ? f.sub : '', `${n} ${n === 1 ? 'doek' : 'doeken'}`, `${klaar} van ${f.rijen.length} gehangen`].filter(Boolean).join(' · ')}</span>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', flex: '2 1 360px' }}>
                  {f.rijen.slice(0, 6).map((r, i) => (
                    <span key={i} title={`${r.plek}${r.kant ? ` · ${r.kant}` : ''} · ${r.naam}`} style={{ width: 140, display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <span style={{ height: 64, background: r.beeld ? `center / contain no-repeat url("${publiekeUrl(r.beeld)}") #F2F4F7` : r.kleur }} />
                      <span style={{ fontSize: 12, color: '#475467', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.plek}{r.kant ? ` · ${r.kant}` : ''}</span>
                      {elementenMap.get(r.id) && <span style={{ fontSize: 13 }}><Naam d={elementenMap.get(r.id)} mag={magOntwerp(elementenMap.get(r.id))} onWijzig={onWijzig} klein /></span>}
                      {elementenMap.get(r.id) && <Status d={elementenMap.get(r.id)} mag={magOntwerp(elementenMap.get(r.id))} onWijzig={onWijzig} />}
                    </span>
                  ))}
                  {f.rijen.length > 6 && <span style={{ alignSelf: 'center', fontSize: 13, color: '#475467' }}>+{f.rijen.length - 6}</span>}
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <button type="button" style={knop} disabled={!!bezig} onClick={() => onPdf(f)}>{bezig === `pdf${f.it.id}` ? 'PDF maken…' : 'PDF'}</button>
                  {schrijven && <button type="button" style={knop} disabled={!!bezig} onClick={() => onLink(f)}>{gekopieerd === f.it.id ? 'Gekopieerd' : 'Link'}</button>}
                  {kaart(f.it.id)}
                </div>
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}

// Naam van een ontwerp, aanklikbaar om te hernoemen (event- en planontwerpen; bibliotheek enkel voor beheerders).
function Naam({ d, mag, onWijzig = null, klein = false }) {
  const [bewerk, setBewerk] = useState(false); const [naam, setNaam] = useState(d.naam); const [fout, setFout] = useState('');
  const bewaar = async () => {
    const n = naam.trim(); setBewerk(false);
    if (!n || n === d.naam) { setNaam(d.naam); return; }
    const { data, error } = await maps().from('bibliotheek').update({ naam: n }).eq('id', d.id).select().single();
    if (error) { setFout(foutTekst(error)); setNaam(d.naam); return; }
    setFout(''); d.naam = data.naam; window.dispatchEvent(new CustomEvent('fm-ontwerp-nieuw', { detail: data })); onWijzig?.();
  };
  if (bewerk) return <input autoFocus value={naam} aria-label="Naam van het ontwerp" onChange={(e) => setNaam(e.target.value)} onBlur={bewaar} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setNaam(d.naam); setBewerk(false); } }} style={{ flex: 1, minWidth: 0, height: 34, font: 'inherit', fontSize: 14, padding: '0 8px', border: '1px solid #175CD3' }} />;
  return (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
      {mag ? <button type="button" onClick={() => { setNaam(d.naam); setBewerk(true); }} title="Hernoemen" style={{ border: 0, background: 'none', padding: 0, font: 'inherit', fontSize: klein ? 13 : 14, textAlign: 'left', cursor: 'text', color: '#101828', textDecoration: 'underline dotted #98A2B3', textUnderlineOffset: 3 }}>{naam}</button> : <span>{naam}</span>}
      {fout && <span role="alert" style={{ fontSize: 12, color: '#B42318' }}>{fout}</span>}
    </span>
  );
}

// Status van een ontwerp. Enkel een concept (getekend in Toolen) kan naar de grafische dienst en terug;
// een opgeladen ontwerp is altijd definitief.
const STATUSSEN = [['concept', 'Concept'], ['grafisch', 'Bij grafische dienst'], ['definitief', 'Definitief']];
function Status({ d, mag, onWijzig = null }) {
  const [fout, setFout] = useState(''); const [bezig, setBezig] = useState(false);
  const st = ontwerpStatus(d); const kl = KL[st];
  const zet = async (nieuw) => {
    if (nieuw === st) return; setBezig(true);
    const { data, error } = await maps().from('bibliotheek').update({ eigenschappen: { ...(d.eigenschappen || {}), concept_status: nieuw } }).eq('id', d.id).select().single();
    setBezig(false);
    if (error) { setFout(foutTekst(error)); return; }
    setFout(''); d.eigenschappen = data.eigenschappen; window.dispatchEvent(new CustomEvent('fm-ontwerp-nieuw', { detail: data })); onWijzig?.();
  };
  if (!mag || !d.eigenschappen?.concept) return <span style={{ alignSelf: 'flex-start', padding: '3px 8px', fontSize: 12, fontWeight: 600, background: kl[0], color: kl[1] }}>{statusNaam(st)}</span>;
  return (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <select value={st} disabled={bezig} onChange={(e) => zet(e.target.value)} aria-label={`Status van ${d.naam}`} style={{ alignSelf: 'flex-start', maxWidth: '100%', height: 28, font: 'inherit', fontSize: 12, fontWeight: 600, border: `1px solid ${kl[1]}`, background: kl[0], color: kl[1], padding: '0 4px', cursor: 'pointer' }}>
        {STATUSSEN.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
      </select>
      {fout && <span role="alert" style={{ fontSize: 12, color: '#B42318' }}>{fout}</span>}
    </span>
  );
}

// Naam van een constructie of lijn op het plan (item), aanklikbaar om te hernoemen.
function ItemNaam({ it, titel, mag, onWijzig = null }) {
  const [bewerk, setBewerk] = useState(false); const [naam, setNaam] = useState(titel); const [fout, setFout] = useState('');
  const bewaar = async () => {
    const n = naam.trim(); setBewerk(false);
    if (!n || n === titel) { setNaam(titel); return; }
    const { error } = await maps().from('items').update({ naam: n }).eq('id', it.id);
    if (error) { setFout(foutTekst(error)); setNaam(titel); return; }
    setFout(''); it.naam = n; window.dispatchEvent(new CustomEvent('fm-item-hernoemd', { detail: { id: it.id, naam: n } })); onWijzig?.();
  };
  if (bewerk) return <input autoFocus value={naam} aria-label="Naam van de constructie" onChange={(e) => setNaam(e.target.value)} onBlur={bewaar} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setNaam(titel); setBewerk(false); } }} style={{ width: '100%', height: 34, font: 'inherit', fontSize: 15, fontWeight: 700, padding: '0 8px', border: '1px solid #175CD3', boxSizing: 'border-box' }} />;
  return (
    <span style={{ display: 'block' }}>
      {mag ? <button type="button" onClick={() => { setNaam(titel); setBewerk(true); }} title="Hernoemen" style={{ border: 0, background: 'none', padding: 0, font: 'inherit', fontSize: 15, fontWeight: 700, textAlign: 'left', cursor: 'text', color: '#101828', textDecoration: 'underline dotted #98A2B3', textUnderlineOffset: 3 }}>{naam}</button> : <b style={{ fontSize: 15 }}>{naam}</b>}
      {fout && <span role="alert" style={{ display: 'block', fontSize: 12, color: '#B42318' }}>{fout}</span>}
    </span>
  );
}
