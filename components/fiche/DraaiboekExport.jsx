'use client';

// Paneel "Draaiboek als PDF": profiel, periode, wat meegaat, wie, kolommen en opmaak.
import { useMemo, useState } from 'react';
import { Paneel, Seg, Keuze } from './gedeeld';
import { Schakelaar } from '../maps/paneelstijl';
import Info from '../maps/info';
import { draaiboekRegels, soortenVan, filter, draaiboekPdf, KOLOMMEN, STANDAARD_KEUZES } from './draaiboekPdf';
import { metExportLade } from './exportLade';
import { vraagTekst, bevestig } from '../maps/dialoog';

function ChipKeuze({ opties, aan, onWissel }) {
  return <div className="pf-chiprij">{opties.map(([k, n]) => <button key={k} type="button" className={`pf-chip ${aan.includes(k) ? 'aan' : ''}`} aria-pressed={aan.includes(k)} onClick={() => onWissel(k)}>{n}</button>)}</div>;
}

export default function DraaiboekExport({ f, onSluit }) {
  const { plan } = f;
  const inst = plan.instellingen?.draaiboek_pdf || {};
  const profielen = Array.isArray(inst.profielen) ? inst.profielen : [];
  const [profielId, setProfielId] = useState(inst.laatste && profielen.some((p) => p.id === inst.laatste) ? inst.laatste : null);
  const profiel = profielen.find((p) => p.id === profielId) || null;
  const [k, setK] = useState(() => ({ ...STANDAARD_KEUZES, ...(profiel?.keuzes || inst.keuzes || {}) }));
  const [bezig, setBezig] = useState(false);
  const zet = (patch) => setK((x) => ({ ...x, ...patch }));
  const alle = useMemo(() => draaiboekRegels(f), [f]);
  const soorten = useMemo(() => soortenVan(alle), [alle]);
  const aantal = filter(f, alle, k).length;
  const dagen = new Set(filter(f, alle, k).map((r) => r.k)).size;
  const levOpties = useMemo(() => (f.d.leveranciers || []).filter((l) => alle.some((r) => r.levIds.includes(l.id))).map((l) => ({ id: l.id, naam: l.naam })).sort((a, b) => a.naam.localeCompare(b.naam, 'nl')), [f.d.leveranciers, alle]);

  const bewaarInst = (patch) => f.planWijzig({ instellingen: { ...(plan.instellingen || {}), draaiboek_pdf: { ...inst, ...patch } } });
  const kiesProfiel = (id) => { setProfielId(id); const p = profielen.find((x) => x.id === id); setK({ ...STANDAARD_KEUZES, ...(p?.keuzes || {}) }); };
  const nieuwProfiel = async () => {
    const naam = (await vraagTekst('Naam van het profiel', '', { titel: 'Nieuw profiel', ok: 'Bewaren' }))?.trim(); if (!naam) return;
    const p = { id: `p${Date.now().toString(36)}`, naam, keuzes: k };
    await bewaarInst({ profielen: [...profielen, p], laatste: p.id }); setProfielId(p.id);
  };
  const wisProfiel = async () => { if (!(await bevestig(`Profiel ${profiel?.naam || ''} verwijderen?`, { ok: 'Verwijderen', gevaar: true }))) return; bewaarInst({ profielen: profielen.filter((p) => p.id !== profielId), laatste: null }); setProfielId(null); };
  const wisselSoort = (s) => { const nu = k.soorten || soorten; const n = nu.includes(s) ? nu.filter((x) => x !== s) : [...nu, s]; zet({ soorten: n.length === soorten.length ? null : n }); };
  const wisselKolom = (c) => { const n = k.kolommen.includes(c) ? k.kolommen.filter((x) => x !== c) : KOLOMMEN.map(([x]) => x).filter((x) => x === c || k.kolommen.includes(x)); if (n.length) zet({ kolommen: n }); };

  const maak = async () => {
    setBezig(true);
    try {
      if (f.schrijven) await bewaarInst(profiel ? { profielen: profielen.map((p) => (p.id === profiel.id ? { ...p, keuzes: k } : p)), laatste: profiel.id } : { keuzes: k, laatste: null });
      await metExportLade('Draaiboek', () => draaiboekPdf(f, k, { profielNaam: profiel?.naam || '' }));
    } catch (e) { f.meld(`Het draaiboek lukte niet: ${e.message || e}`); }
    setBezig(false);
  };

  return (
    <Paneel naast titel="Draaiboek als PDF" sub="Planning" onSluit={onSluit}
      voet={<div className="pf-dbvoet"><span className="pf-stil pf-klein">{aantal} regels over {dagen} {dagen === 1 ? 'dag' : 'dagen'}</span><button className="t-knop hoofd" disabled={bezig || !aantal} onClick={maak}>{bezig ? 'Bezig…' : 'PDF maken'}</button></div>}>
      <div className="pf-dbexport">
        <section>
          <span className="t-label">Profiel <Info>Een profiel bewaart alle keuzes hieronder. Volgende keer één klik.</Info></span>
          <ChipKeuze opties={[...profielen.map((p) => [p.id, p.naam])]} aan={profielId ? [profielId] : []} onWissel={(id) => kiesProfiel(id === profielId ? null : id)} />
          {f.schrijven && <div className="pf-dbrij"><button type="button" className="t-knop klein" onClick={nieuwProfiel}>Nieuw profiel</button>{profiel && <button type="button" className="pf-link pf-gevaarlink" onClick={wisProfiel}>Profiel verwijderen</button>}</div>}
        </section>
        <section>
          <span className="t-label">Periode</span>
          <Seg waarde={k.periode} label="Periode" onChange={(v) => zet({ periode: v })} opties={[['alles', 'Alles'], ['opbouw', 'Opbouw'], ['event', 'Event'], ['afbouw', 'Afbouw'], ['datum', 'Van–tot']]} />
          {k.periode === 'datum' && <div className="pf-velden">
            <label><span className="t-label">Van</span><input className="t-veld" type="date" value={k.van || ''} onChange={(e) => zet({ van: e.target.value || null })} /></label>
            <label><span className="t-label">Tot</span><input className="t-veld" type="date" value={k.tot || ''} min={k.van || undefined} onChange={(e) => zet({ tot: e.target.value || null })} /></label>
          </div>}
        </section>
        <section>
          <span className="t-label">Wat gaat mee</span>
          <ChipKeuze opties={soorten.map((s) => [s, s])} aan={k.soorten || soorten} onWissel={wisselSoort} />
        </section>
        <section>
          <span className="t-label">Enkel van</span>
          <Seg waarde={k.wie} label="Enkel van" onChange={(v) => zet({ wie: v })} opties={[['iedereen', 'Iedereen'], ['team', 'Ons team'], ['leverancier', 'Eén leverancier']]} />
          {k.wie === 'leverancier' && <Keuze waarde={k.leverancier} opties={levOpties} label="Leverancier" placeholder="Kies een leverancier" onChange={(id) => zet({ leverancier: id })} />}
        </section>
        <section>
          <span className="t-label">Kolommen</span>
          <ChipKeuze opties={KOLOMMEN.map(([c, n]) => [c, n])} aan={k.kolommen} onWissel={wisselKolom} />
        </section>
        <section>
          <span className="t-label">Opmaak</span>
          <Seg waarde={k.per} label="Indeling" onChange={(v) => zet({ per: v })} opties={[['dag', 'Per dag'], ['soort', 'Per soort'], ['wie', 'Per wie']]} />
          {k.per === 'dag' && <Schakelaar label="Elke dag op een nieuw blad" aan={k.dagBlad} onWissel={(v) => zet({ dagBlad: v })} />}
          <Schakelaar label="Overzicht in grote lijnen vooraan" aan={k.overzicht} onWissel={(v) => zet({ overzicht: v })} />
          <Schakelaar label="Enkel bevestigd" aan={k.bevestigd} onWissel={(v) => zet({ bevestigd: v })} />
          <Seg waarde={k.richting} label="Formaat" onChange={(v) => zet({ richting: v })} opties={[['l', 'A4 liggend'], ['p', 'A4 staand']]} />
        </section>
      </div>
    </Paneel>
  );
}
