'use client';

// Werkruimte Branding, paneel links: ontwerpen per soort drager (Heras, totem, vlag, truss),
// event-eigen ontwerpen uploaden, penseel kiezen, en wat nog leeg is.
import { useId, useMemo, useState } from 'react';
import { maps, sb, BUCKET, publiekeUrl, foutTekst } from './db';
import { NieuwDoekKnop, usePlanEvent } from './doekkiezer';
import { DRAGERS, dragerOp, ontwerpDrager, ontwerpDrager as ontwerpDragerVan, brandingTelling, plekNaam, voorbeeldVan, waarHangt, ontwerpStatus } from './branding';
import Info from './info';
import { ConceptBewerkKnop, isConcept } from './conceptvenster';
import { statusNaam, conceptenPdf } from './conceptdoek';
import { fichesVan, brandingFichesPdf, drukorderPdf } from './brandingfiche';
import WaarHangtScherm from './WaarHangtScherm';
import { doekKleur } from './stijl';

const pad = (map, ext) => `ontwerpen/${map}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;

export default function BrandingPaneel({ plan, items, doeken, elementenMap, schrijven, beheerder, penseel, onPenseel, onOntwerp, onKiesItem, onTool, lagen = [] }) {
  const [soort, setSoort] = useState(penseel?.drager || 'hek');
  const [zoek, setZoek] = useState('');
  const [nieuw, setNieuw] = useState(null); // { naam, afmeting, bestand, voorbeeld, kleur }
  const [bezig, setBezig] = useState('');
  const [fout, setFout] = useState('');
  const telling = useMemo(() => brandingTelling(items, elementenMap), [items, elementenMap]);
  const waar = useMemo(() => waarHangt(items, elementenMap), [items, elementenMap]);
  const [tab, setTab] = useState('waar'); const [open, setOpen] = useState(null); const [zoekW, setZoekW] = useState('');
  const [ficheLaag, setFicheLaag] = useState(''); const [link, setLink] = useState(null); const [groot, setGroot] = useState(false);
  const ficheLagen = useMemo(() => { const ids = new Set(fichesVan(items, elementenMap).map((f) => f.it.laag_id).filter(Boolean)); return lagen.filter((l) => ids.has(l.id)); }, [items, elementenMap, lagen]);
  // De deellink voor de opbouwploeg (één per plan): bestaat hij al, dan die.
  const ploegLink = async () => {
    setFout(''); setBezig('link');
    try {
      const b = await maps().from('deel_links').select('id, token, ingetrokken_op').eq('plan_id', plan.id).eq('opties->>branding', 'true').is('ingetrokken_op', null).limit(1);
      let token = b.data?.[0]?.token;
      if (!token) {
        const r = await maps().from('deel_links').insert({ organisatie_id: plan.organisatie_id, plan_id: plan.id, naam: 'Opbouw branding', live: true, opties: { branding: true, taal: 'nl', ontvanger: { soort: 'Team' } } }).select('token').single();
        if (r.error) throw r.error; token = r.data.token;
      }
      const url = `${window.location.origin}/d/${token}`; setLink(url);
      try { await navigator.clipboard?.writeText(url); } catch { /* tonen volstaat */ }
      return url;
    } catch (e) { setFout(foutTekst(e)); return null; } finally { setBezig(''); }
  };
  const fichesPdf = async () => {
    setFout(''); setBezig('fiches');
    try {
      const f = fichesVan(items, elementenMap, { laagId: ficheLaag || null });
      const ln = lagen.find((l) => l.id === ficheLaag)?.naam;
      await brandingFichesPdf({ fiches: f, items, elementenMap, plan, link: link || null, titel: `Opbouwfiches branding${ln ? ` · ${ln}` : ''}`, bestand: `Opbouwfiches ${String(`${plan.naam || 'plan'}${ln ? ` ${ln}` : ''}`).replace(/[^\p{L}\p{N} ._-]+/gu, ' ').trim()}.pdf` });
    } catch (e) { setFout(e?.message || 'PDF maken mislukt.'); }
    setBezig('');
  };
  const dr = dragerOp(soort);
  const lijst = doeken.filter((d) => ontwerpDrager(d) === soort && (!zoek || d.naam.toLowerCase().includes(zoek.toLowerCase())));
  const ev = usePlanEvent(plan.id);
  const eigen = lijst.filter((d) => d.event_id || d.plan_id);
  const vast = lijst.filter((d) => !d.event_id && !d.plan_id);
  const aantal = (id) => waar.get(id)?.n || 0;

  const kies = (d) => {
    const id = d ? d.id : null;
    if (penseel && penseel.id === id && penseel.drager === soort) onPenseel(null);
    else onPenseel({ id, drager: soort });
  };

  const bestandGekozen = async (f) => {
    if (!f) return;
    setFout(''); setBezig('Voorbeeld maken…');
    try {
      const v = await voorbeeldVan(f);
      setNieuw((n) => ({ ...(n || {}), naam: n?.naam || f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '), afmeting: n?.afmeting || dr.afmeting, bestand: f, voorbeeld: v, kleur: v.kleur, url: URL.createObjectURL(v.blob) }));
    } catch (e) { setFout(e?.message || 'Dit bestand kan niet gelezen worden.'); }
    setBezig('');
  };

  const bewaarNieuw = async () => {
    if (!nieuw?.naam?.trim()) { setFout('Geef het ontwerp een naam.'); return; }
    if (!nieuw.bestand) { setFout('Kies een jpg, png of pdf.'); return; }
    setFout(''); setBezig('Uploaden…');
    try {
      const ext = (nieuw.bestand.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
      const origineel = pad(plan.id, ext);
      const beeld = pad(plan.id, 'jpg');
      const a = await sb().storage.from(BUCKET).upload(origineel, nieuw.bestand, { contentType: nieuw.bestand.type || undefined });
      if (a.error) throw a.error;
      const b = await sb().storage.from(BUCKET).upload(beeld, nieuw.voorbeeld.blob, { contentType: 'image/jpeg' });
      if (b.error) throw b.error;
      const rij = {
        naam: nieuw.naam.trim(), categorie: soort === 'vlag' ? 'Vlaggen' : 'Doeken en drukwerk', tekenwijze: 'doek', stijl: {}, actief: true, plan_id: plan.id,
        eigenschappen: { kleur: nieuw.kleur, afmeting: nieuw.afmeting || dr.afmeting, beeld, bestand: origineel, bestandsnaam: nieuw.bestand.name, ...(soort !== 'hek' ? { drager: soort } : {}) },
      };
      const { data, error } = await maps().from('bibliotheek').insert(rij).select().single();
      if (error) throw error;
      onOntwerp(data, 'nieuw');
      if (nieuw.url) URL.revokeObjectURL(nieuw.url);
      setNieuw(null);
      onPenseel({ id: data.id, drager: soort });
    } catch (e) { setFout(foutTekst(e)); }
    setBezig('');
  };

  const naarBibliotheek = async (d) => {
    const { data, error } = await maps().from('bibliotheek').update({ plan_id: null, event_id: null }).eq('id', d.id).select().single();
    if (error) { setFout(foutTekst(error)); return; }
    onOntwerp(data, 'wijzig');
  };

  // Het drukbestand van de grafische dienst bij een concept: wordt het beeld op alle doeken, status definitief.
  const definitief = async (d, f) => {
    if (!f) return; setFout(''); setBezig(`def${d.id}`);
    try {
      const v = await voorbeeldVan(f);
      const ext = (f.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
      const origineel = pad(plan.id, ext); const beeld = pad(plan.id, 'jpg');
      const a = await sb().storage.from(BUCKET).upload(origineel, f, { contentType: f.type || undefined }); if (a.error) throw a.error;
      const b = await sb().storage.from(BUCKET).upload(beeld, v.blob, { contentType: 'image/jpeg' }); if (b.error) throw b.error;
      const { data, error } = await maps().from('bibliotheek').update({ eigenschappen: { ...d.eigenschappen, beeld, bestand: origineel, bestandsnaam: f.name, kleur: v.kleur, concept_status: 'definitief' } }).eq('id', d.id).select().single();
      if (error) throw error;
      onOntwerp(data, 'wijzig'); window.dispatchEvent(new CustomEvent('fm-ontwerp-nieuw', { detail: data }));
    } catch (e) { setFout(e?.message ? foutTekst(e) : 'Opladen mislukt.'); }
    setBezig('');
  };
  // Alle concepten die op dit plan staan (of bij dit event horen) in één PDF voor de grafische dienst.
  const concepten = doeken.filter((d) => isConcept(d) && (aantal(d.id) > 0 || d.event_id || d.plan_id));
  const naarGrafisch = async () => {
    setFout(''); setBezig('pdf');
    try {
      await conceptenPdf(concepten.map((d) => ({ naam: d.naam, concept: d.eigenschappen.concept, aantal: aantal(d.id), status: d.eigenschappen.concept_status })),
        { titel: `Concepten · ${plan.naam || 'Plan'}`, bestand: `Concepten ${String(plan.naam || 'plan').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').trim()}.pdf` });
    } catch (e) { setFout(e?.message || 'PDF maken mislukt.'); }
    setBezig('');
  };

  const kaart = (d) => {
    const aan = penseel && penseel.id === d.id;
    const n = aantal(d.id);
    return (
      <div key={d.id} className={`fm-ontwerp ${aan ? 'aan' : ''}`}>
        <button className="fm-ontwerp-knop" onClick={() => kies(d)} disabled={!schrijven} title={schrijven ? (aan ? 'Penseel uitzetten' : 'Met dit ontwerp hekken, zijden of vlaggen aanklikken') : d.naam}>
          {soort === 'vlag' ? (
            <span className="beeld vlag"><Beachvlag src={d.eigenschappen?.beeld ? publiekeUrl(d.eigenschappen.beeld) : null} kleur={d.eigenschappen?.kleur} hoogte={64} /></span>
          ) : (
            <span className={`beeld${soort === 'frame' || soort === 'totem' ? ' staand' : ''}`} style={{ background: d.eigenschappen?.kleur || dr.kleur }}>
              {d.eigenschappen?.beeld && <img src={publiekeUrl(d.eigenschappen.beeld)} alt="" loading="lazy" />}
            </span>
          )}
          <span className="tekst">
            <b>{d.naam}</b>
            <small>{[d.eigenschappen?.afmeting, n ? `${n}× op plan` : 'niet gebruikt'].filter(Boolean).join(' · ')}</small>
            {aan && <em>Penseel actief</em>}
          </span>
        </button>
        {isConcept(d) && (
          <span className="fm-ontwerp-extra">
            <span className="fm-sub">{statusNaam(d.eigenschappen.concept_status)}</span>
            <ConceptBewerkKnop d={d} schrijven={schrijven} metKopie onKlaar={(r) => onOntwerp(r, 'wijzig')} />
            {schrijven && <label className="fm-knop klein" title="Het drukbestand van de grafische dienst: het vervangt het concept op alle doeken">{bezig === `def${d.id}` ? 'Opladen…' : 'Definitief opladen'}<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf,.pdf" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; definitief(d, f); }} /></label>}
          </span>
        )}
        {(d.eigenschappen?.bestand || ((d.event_id || d.plan_id) && beheerder)) && (
          <span className="fm-ontwerp-extra">
            {d.eigenschappen?.bestand && <a href={publiekeUrl(d.eigenschappen.bestand)} target="_blank" rel="noreferrer">Drukbestand</a>}
            {(d.event_id || d.plan_id) && beheerder && <button className="fm-link" onClick={() => naarBibliotheek(d)} title="Ook beschikbaar maken voor andere events">Naar de organisatiebibliotheek</button>}
          </span>
        )}
      </div>
    );
  };

  const statusKl = { concept: ['#FEF0C7', '#93370D'], grafisch: ['#D1E9FF', '#175CD3'], definitief: ['#DCFAE6', '#067647'] };
  const waarLijst = [...waar.values()].map((r) => ({ ...r, d: elementenMap.get(r.id) })).filter((r) => !zoekW || `${r.d?.naam || ''}`.toLowerCase().includes(zoekW.toLowerCase())).sort((a, b) => b.n - a.n || String(a.d?.naam).localeCompare(String(b.d?.naam), 'nl'));
  const drukCsv = () => {
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rijen = [...waar.values()].map((r) => { const d = elementenMap.get(r.id); return [d?.naam || '?', statusNaam(ontwerpStatus(d)), d?.eigenschappen?.afmeting || '', r.n, r.plekken.map((p) => p.tekst).join(' | ')].map(q).join(';'); });
    const blob = new Blob([`\uFEFF${['Ontwerp;Status;Maat;Aantal doeken;Waar', ...rijen].join('\n')}`], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `Drukorder ${String(plan.naam || 'plan').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').trim()}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const drukPdf = async () => {
    setFout(''); setBezig('drukpdf');
    try {
      const rijen = [...waar.values()].map((r) => { const d = elementenMap.get(r.id); return { naam: d?.naam || '?', status: statusNaam(ontwerpStatus(d)), maat: d?.eigenschappen?.afmeting || '', n: r.n, waar: r.plekken.map((p) => p.tekst), beeld: d?.eigenschappen?.beeld || null, kleur: d ? doekKleur(d) : '#98A2B3' }; }).sort((a, b) => b.n - a.n);
      await drukorderPdf({ rijen, plan, bestand: `Drukorder ${String(plan.naam || 'plan').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').trim()}.pdf` });
    } catch (e) { setFout(e?.message || 'PDF maken mislukt.'); }
    setBezig('');
  };
  const exportKnoppen = (
    <>
      {concepten.length > 0 && <button type="button" className="fm-knop" disabled={bezig === 'pdf'} onClick={naarGrafisch}>{bezig === 'pdf' ? 'PDF maken…' : 'Naar grafische dienst · PDF 1:10'}</button>}
      <button type="button" className="fm-knop" disabled={bezig === 'fiches' || !waar.size} onClick={fichesPdf}>{bezig === 'fiches' ? 'PDF maken…' : 'Opbouwfiches · PDF'}</button>
      {schrijven && <button type="button" className="fm-knop" disabled={bezig === 'link'} onClick={ploegLink}>{bezig === 'link' ? 'Link maken…' : link ? 'Link gekopieerd' : 'Opbouwfiches · link'}</button>}
      <button type="button" className="fm-knop" disabled={bezig === 'drukpdf' || !waar.size} onClick={drukPdf}>{bezig === 'drukpdf' ? 'PDF maken…' : 'Drukorder · PDF'}</button>
      <button type="button" className="fm-knop zwart" disabled={!waar.size} onClick={drukCsv}>Drukorder · Excel</button>
    </>
  );
  const tabs = (
    <div className="fm-segment" role="tablist" style={{ marginBottom: 4, width: '100%', display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
      {[['waar', 'Waar hangt wat'], ['ontwerpen', 'Ontwerpen']].map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'aan' : ''} onClick={() => setTab(k)}>{t}</button>)}
    </div>
  );
  if (tab === 'waar') return (
    <div className="fm-branding">
      <div className="fm-sectie">
        {tabs}
        <button type="button" className="fm-knop zwart" onClick={() => setGroot(true)}>Overzicht · Waar hangt wat</button>
        {groot && <WaarHangtScherm waar={waar} doeken={doeken} elementenMap={elementenMap} onSluit={() => setGroot(false)} onKiesItem={onKiesItem} acties={exportKnoppen} />}
        <div className="fm-sub">Per ontwerp hoeveel doeken en waar ze hangen. Klik een plek: het item wordt gekozen op de kaart.</div>
        <input className="fm-ontwerpzoek" value={zoekW} onChange={(e) => setZoekW(e.target.value)} placeholder="Zoek ontwerp…" aria-label="Zoek ontwerp" />
        {!waarLijst.length && <div className="fm-sub">{zoekW ? 'Niets gevonden.' : 'Nog geen ontwerpen op het plan.'}</div>}
        {waarLijst.map((r) => { const st = ontwerpStatus(r.d); const isOpen = open === r.id; return (
          <div key={r.id} style={{ border: '1px solid #E4E7EC', background: '#fff' }}>
            <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.id)} style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: 8, border: 0, background: 'transparent', textAlign: 'left', font: 'inherit', cursor: 'pointer' }}>
              <span style={{ width: 56, height: 32, flex: 'none', background: r.d?.eigenschappen?.beeld ? `center / contain no-repeat url("${publiekeUrl(r.d.eigenschappen.beeld)}") #F2F4F7` : (r.d ? doekKleur(r.d) : '#D0D5DD') }} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <b style={{ display: 'block', fontSize: 13, lineHeight: 1.25 }}>{r.d?.naam || 'Onbekend ontwerp'}</b>
                <span style={{ display: 'inline-block', marginTop: 3, fontSize: 11, fontWeight: 600, padding: '1px 6px', background: statusKl[st][0], color: statusKl[st][1] }}>{statusNaam(st)}</span>
                <span className="fm-sub" style={{ marginLeft: 6 }}>{r.plekken.length} {r.plekken.length === 1 ? 'plek' : 'plekken'}</span>
              </span>
              <b style={{ fontSize: 15 }}>{r.n}×</b>
            </button>
            {isOpen && (
              <div style={{ display: 'flex', flexDirection: 'column', borderTop: '1px solid #E4E7EC' }}>
                {r.plekken.map((p, k) => <button key={k} type="button" className="fm-lijstknop" onClick={() => onKiesItem(p.it.id)} style={{ borderRadius: 0 }}><small style={{ textAlign: 'left' }}>{p.tekst}{p.n > 1 ? ` · ${p.n} doeken` : ''}</small></button>)}
                {r.d && isConcept(r.d) && <div style={{ padding: 8, display: 'flex', gap: 6 }}><ConceptBewerkKnop d={r.d} schrijven={schrijven} onKlaar={(x) => onOntwerp(x, 'wijzig')} /></div>}
              </div>
            )}
          </div>
        ); })}
      </div>
      <div className="fm-sectie">
        <div className="fm-kop">Opbouwfiches<Info>Voor de ploeg die de doeken hangt: per structuur of lijn een A4 met waar het staat (schets, coördinaten) en welk doek op welke plek en kant. Met de link ziet de ploeg hetzelfde live op de gsm; maak eerst de link, dan krijgt de PDF een QR-code naar elke fiche.</Info></div>
        <select value={ficheLaag} onChange={(e) => setFicheLaag(e.target.value)} aria-label="Welke fiches">
          <option value="">Alle structuren en lijnen · {fichesVan(items, elementenMap).length}</option>
          {ficheLagen.map((l) => <option key={l.id} value={l.id}>Laag {l.naam} · {fichesVan(items, elementenMap, { laagId: l.id }).length}</option>)}
        </select>
        <button className="fm-knop zwart" disabled={bezig === 'fiches' || !waar.size} onClick={fichesPdf}>{bezig === 'fiches' ? 'PDF maken…' : 'Opbouwfiches (PDF)'}</button>
        {schrijven && <button className="fm-knop" disabled={bezig === 'link'} onClick={ploegLink}>{bezig === 'link' ? 'Link maken…' : link ? 'Link gekopieerd' : 'Link voor de opbouwploeg'}</button>}
        {link && <input readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Link voor de opbouwploeg" />}
        <div className="fm-kop" style={{ marginTop: 6 }}>Drukker en grafische dienst</div>
        <button className="fm-knop" disabled={!waar.size} onClick={drukCsv}>Drukorder · Excel</button>
        <button className="fm-knop" disabled={bezig === 'drukpdf' || !waar.size} onClick={drukPdf}>{bezig === 'drukpdf' ? 'PDF maken…' : 'Drukorder · PDF'}</button>
        {concepten.length > 0 && <button className="fm-knop" disabled={bezig === 'pdf'} onClick={naarGrafisch}>{bezig === 'pdf' ? 'PDF maken…' : `Naar grafische dienst · ${concepten.length} ${concepten.length === 1 ? 'concept' : 'concepten'} (PDF 1:10)`}</button>}
        {fout && <div className="fm-melding fout">{fout}</div>}
      </div>
    </div>
  );
  return (
    <div className="fm-branding">
      <div className="fm-sectie">
        {tabs}
        <div className="fm-kop">Ontwerpen<Info>Kies een ontwerp: het penseel staat aan. Klik of sleep op de kaart over hekken, totemzijden of vlaggen. Op hekken kies je in de gele balk Een stuk (eerste en laatste hek) of Losse hekken. Weghalen doe je met de Gom. Esc of Klaar zet het penseel uit.</Info></div>
        <div className="fm-segment" role="tablist">
          {DRAGERS.filter((d) => !d.bouwer).map((d) => (
            <button key={d.id} title={d.naam} role="tab" aria-selected={soort === d.id} className={soort === d.id ? 'aan' : ''} onClick={() => { setSoort(d.id); setNieuw(null); if (penseel && penseel.drager !== d.id) onPenseel(null); }}>
              <span className="lbl">{d.kort || d.naam.split(/[- ]/)[0]}</span><small>{doeken.filter((x) => ontwerpDrager(x) === d.id).length}</small>
            </button>
          ))}
        </div>
        <input className="fm-ontwerpzoek" value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoek ontwerp of sponsor…" aria-label="Zoek ontwerp" />
        {soort === 'vlag' && <div className="fm-sub">Klik met het penseel op een Heras-hek: de vlag komt aan de staander van dat hek. Een losse vlag op kruisvoet plaats je met Beachvlag.</div>}
        {fout && <div className="fm-melding fout">{fout}</div>}

        <div className="fm-ctxkop">{ev ? `Dit event · ${ev.naam}` : 'Dit event'}</div>
        {schrijven && <NieuwDoekKnop planId={plan.id} drager={soort} tekst={`Nieuw ${dr.enkel === 'vlag' ? 'vlagontwerp' : dr.enkel === 'paneel' ? 'paneel' : 'doek'}`} onNieuw={(d) => onPenseel({ id: d.id, drager: ontwerpDragerVan(d) })} />}
        {nieuw && (
          <div className="fm-upload-vorm">
            <div className="beeld" style={{ background: soort === 'vlag' ? '#F4F4F5' : nieuw.kleur || '#F4F4F5' }}>{nieuw.url ? (soort === 'vlag' ? <Beachvlag src={nieuw.url} kleur={nieuw.kleur} hoogte={110} /> : <img src={nieuw.url} alt="Voorbeeld" />) : <span className="fm-sub">{bezig || 'Bestand kiezen…'}</span>}</div>
            <label className="fm-veld">Naam<input value={nieuw.naam || ''} onChange={(e) => setNieuw({ ...nieuw, naam: e.target.value })} placeholder="bv. Sponsor X · Koppenberg" /></label>
            <label className="fm-veld">Afmeting<input value={nieuw.afmeting || ''} onChange={(e) => setNieuw({ ...nieuw, afmeting: e.target.value })} placeholder={dr.afmeting} /></label>
            <label className="fm-veld">Kleur op de kaart<input type="color" value={nieuw.kleur || dr.kleur} onChange={(e) => setNieuw({ ...nieuw, kleur: e.target.value })} /></label>
            <div className="fm-vinkrij" style={{ gap: 6 }}>
              <button className="fm-knop rood" disabled={!!bezig || !nieuw.bestand} onClick={bewaarNieuw}>{bezig || 'Toevoegen'}</button>
              <label className="fm-knop">Ander bestand<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf,.pdf" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; bestandGekozen(f); }} /></label>
              <button className="fm-knop" onClick={() => { if (nieuw.url) URL.revokeObjectURL(nieuw.url); setNieuw(null); setFout(''); }}>Annuleren</button>
            </div>
          </div>
        )}
        {eigen.map(kaart)}
        {!eigen.length && !nieuw && <div className="fm-sub">{ev ? 'Nog geen eigen ontwerpen voor dit event.' : 'Dit plan hoort bij geen event: nieuwe doeken gaan naar de organisatie.'}</div>}

        <div className="fm-ctxkop">Organisatiebibliotheek</div>
        {vast.map(kaart)}
        {!vast.length && <div className="fm-sub">{zoek ? 'Niets gevonden.' : 'Nog niets in de bibliotheek.'}</div>}

        {schrijven && (
          <button className={`fm-knop ${penseel && penseel.id === null ? 'zwart' : ''}`} onClick={() => kies(null)}>
            {penseel && penseel.id === null ? 'Gom actief: klik om te stoppen' : `Gom: ${dr.enkel === 'vlag' ? 'ontwerp weghalen' : `geen ${dr.enkel}`}`}
          </button>
        )}
      </div>

      {concepten.length > 0 && (
        <div className="fm-sectie">
          <div className="fm-kop">Grafische dienst<Info>Eén PDF met alle concepten op schaal 1:10, als vectoren: per concept een pagina om te drukken (met bleed en snijtekens) en een met de maatlijnen. Opent in Illustrator.</Info></div>
          <div className="fm-sub">{concepten.length} {concepten.length === 1 ? 'concept' : 'concepten'} · {concepten.reduce((s, d) => s + aantal(d.id), 0)} doeken op dit plan</div>
          <button className="fm-knop zwart" disabled={bezig === 'pdf'} onClick={naarGrafisch}>{bezig === 'pdf' ? 'PDF maken…' : 'Naar grafische dienst (PDF 1:10)'}</button>
        </div>
      )}
      <div className="fm-sectie">
        {schrijven && !telling[soort].items && soort !== 'vlag' && (
          <button className="fm-knop" onClick={() => onTool(soort === 'hek' ? 'heras' : soort === 'totem' ? 'totem' : soort === 'truss' ? 'truss' : soort === 'frame' ? 'frame' : soort === 'drape' ? 'drape' : 'beachvlag')}>{soort === 'hek' ? 'Hekkenlijn tekenen' : soort === 'totem' ? 'Totem plaatsen' : soort === 'truss' ? 'Truss plaatsen' : soort === 'frame' ? 'Frame plaatsen' : soort === 'drape' ? 'Pipe & drape tekenen' : 'Beachvlag plaatsen'}</button>
        )}
      </div>
    </div>
  );
}

function plekkenLeeg(it) {
  const z = [1, 2, 3, 4].filter((k) => !it.velden?.[`paneel_${k}`]);
  return z.length === 4 ? 'alle zijden' : z.map((k) => plekNaam('totem', k - 1)).join(', ');
}

// Voorbeeld van een vlagontwerp in de vorm van onze beachvlaggen (feather): de mast zit in de
// koker aan de linkerkant en volgt de bolle bovenkant; onder de vlag loopt hij door tot de kruisvoet.
export function Beachvlag({ src, kleur = '#94A3B8', hoogte = 70 }) {
  const id = `fm-vlag-${useId().replace(/:/g, '')}`;
  const doek = 'M1.6 22 C1.6 10 12 3 28.6 1.2 L28.6 98 L1.6 98 Z';
  return (
    <svg width={hoogte * 0.27} height={hoogte} viewBox="0 0 30 120" aria-hidden="true" style={{ flex: 'none', overflow: 'visible' }}>
      <defs><clipPath id={id}><path d={doek} /></clipPath></defs>
      <path d={doek} fill={kleur} />
      {src && <image href={src} x="1.6" y="1.2" width="27" height="96.8" preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id})`} />}
      <path d={doek} fill="none" stroke="rgba(0,0,0,.25)" strokeWidth="0.5" />
      {/* koker met de mast erin: linkerrand en bolle bovenkant */}
      <path d="M2.6 98 L2.6 22 C2.6 11 12.5 4.2 27 2.4" fill="none" stroke="rgba(0,0,0,.28)" strokeWidth="1.6" />
      <rect x="1.7" y="97" width="1.8" height="19" rx="0.9" fill="#2B2D31" />
      <path d="M-4 119 L2.6 114 L9.2 119 M-0.8 117.5 L2.6 114 L6 117.5" fill="none" stroke="#2B2D31" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
