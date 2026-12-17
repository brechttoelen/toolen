'use client';

// Huisstijl PDF per event: kop en voet van elke PDF (plan.instellingen.pdf_stijl).
import { useRef, useState } from 'react';
import { jsPDF } from 'jspdf';
import '../maps/pdfNaam';
import { sb, BUCKET, publiekeUrl, foutTekst } from '../maps/db';
import { Schakelaar } from '../maps/paneelstijl';
import Info from '../maps/info';
import { Seg } from './gedeeld';
import { stijlVan, laadPdfStijl, kop, voet, tabel, sectie } from '../maps/pdfStijl';

const BEELDEN = [['logo', 'Logo links boven'], ['rechtsboven', 'Beeld rechts boven'], ['linksonder', 'Beeld links onder']];

function BeeldVeld({ label, pad, uit, onKies, onWeg }) {
  const ref = useRef(null);
  return (
    <div className="pf-pdfbeeld">
      <span className="t-label">{label}</span>
      <div className="pf-pdfbeeld-rij">
        <span className="pf-pdfbeeld-vak">{pad ? <img src={/^(https?:|\/)/.test(pad) ? pad : publiekeUrl(pad)} alt={label} /> : <small className="pf-stil">Geen</small>}</span>
        {!uit && <button type="button" className="t-knop klein" onClick={() => ref.current?.click()}>{pad ? 'Vervangen' : 'Opladen'}</button>}
        {!uit && pad && <button type="button" className="pf-link" onClick={onWeg}>Weg</button>}
        <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { const b = e.target.files?.[0]; e.target.value = ''; if (b) onKies(b); }} />
      </div>
    </div>
  );
}

export default function PdfStijlInstellen({ f }) {
  const { plan } = f; const s = f.schrijven;
  const st = stijlVan(plan);
  const [bezig, setBezig] = useState('');
  const letterRef = useRef(null);
  const klok = useRef(null);
  const zetLater = (patch) => { clearTimeout(klok.current); klok.current = setTimeout(() => zet(patch), 600); };
  const zet = (patch) => f.planWijzig({ instellingen: { ...(plan.instellingen || {}), pdf_stijl: { ...(plan.instellingen?.pdf_stijl || {}), ...patch } } });

  const oplaad = async (bestand, naam) => {
    const ext = (bestand.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '') || 'png';
    const p = `pdfstijl/${plan.id}/${naam}-${Date.now()}.${ext}`;
    const r = await sb().storage.from(BUCKET).upload(p, bestand, { contentType: bestand.type || undefined, cacheControl: '31536000' });
    if (r.error) throw r.error;
    return p;
  };
  const kiesBeeld = async (k, b) => { setBezig(k); try { zet({ [k]: await oplaad(b, k) }); } catch (e) { f.meld(foutTekst(e)); } setBezig(''); };
  const kiesLetters = async (lijst) => {
    const ttf = [...lijst].filter((b) => /\.(ttf|otf)$/i.test(b.name));
    if (!ttf.length) { f.meld('Kies een .ttf-bestand (gewoon, en eventueel vet).'); return; }
    const vetB = ttf.find((b) => /bold|vet|black|semibold/i.test(b.name)); const gewoon = ttf.find((b) => b !== vetB) || ttf[0];
    setBezig('letters');
    try {
      const normaal = await oplaad(gewoon, 'letter'); const vet = vetB ? await oplaad(vetB, 'letter-vet') : null;
      const naam = gewoon.name.replace(/\.(ttf|otf)$/i, '').replace(/[-_ ]?(regular|normal|gewoon)$/i, '');
      zet({ lettertype: { naam, normaal, vet } });
    } catch (e) { f.meld(foutTekst(e)); }
    setBezig('');
  };

  const voorbeeld = async () => {
    setBezig('voorbeeld');
    try {
      const S = await laadPdfStijl(plan);
      const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
      let y = kop(doc, S, { titel: 'Voorbeeld van de huisstijl', sub: `${plan.editie_naam || plan.naam} · zo zien de kop en de voet eruit` });
      y = sectie(doc, S, y, 'Tabel');
      tabel(doc, S, y, [{ titel: 'Uur', breedte: 1.2, vet: true }, { titel: 'Wat', breedte: 4 }, { titel: 'Waar', breedte: 3 }], [['08:00', 'Opening terrein', ''], ['10:00–19:00', 'Media Centre open', ''], ['18:00–23:00', 'Afbouw', '']]);
      doc.addPage(); kop(doc, S, { titel: 'Tweede blad' });
      voet(doc, S);
      doc.save(`${plan.naam} - voorbeeld huisstijl.pdf`);
    } catch (e) { f.meld(`De PDF lukte niet: ${e.message || e}`); }
    setBezig('');
  };

  return (
    <section className="pf-kaart">
      <div className="pf-kaartkop"><h2>Huisstijl PDF</h2><Info>Kop en voet van elke PDF van dit event. Op kaarten op schaal en drukbestanden komt enkel het logo, in het titelblok.</Info></div>
      <div className="pf-velden">
        {BEELDEN.map(([k, n]) => <BeeldVeld key={k} label={bezig === k ? 'Opladen…' : n} pad={st[k]} uit={!s} onKies={(b) => kiesBeeld(k, b)} onWeg={() => zet({ [k]: null })} />)}
      </div>
      <Schakelaar label="Datum en uur van de export" aan={st.datum} uit={!s} onWissel={(v) => zet({ datum: v })} />
      <div className="pf-velden">
        <label><span className="t-label">Titelbalk</span><input type="color" className="pf-kleurveld" key={st.balk} defaultValue={st.balk} disabled={!s} aria-label="Kleur van de titelbalk" onChange={(e) => zetLater({ balk: e.target.value })} /></label>
        <label><span className="t-label">Tekst in de balk</span><input type="color" className="pf-kleurveld" key={st.balkTekst} defaultValue={st.balkTekst} disabled={!s} aria-label="Kleur van de tekst in de titelbalk" onChange={(e) => zetLater({ balkTekst: e.target.value })} /></label>
      </div>
      <span className="t-label">Lettertype</span>
      <Seg waarde={st.lettertype ? 'eigen' : 'helvetica'} label="Lettertype" opties={[['helvetica', 'Helvetica'], ...(st.lettertype ? [['eigen', st.lettertype.naam || 'Eigen']] : [])]} onChange={(k) => s && k === 'helvetica' && zet({ lettertype: null })} />
      {s && <button type="button" className="t-knop" onClick={() => letterRef.current?.click()} disabled={bezig === 'letters'}>{bezig === 'letters' ? 'Opladen…' : 'Lettertype opladen'}</button>}
      <input ref={letterRef} type="file" accept=".ttf,.otf" multiple hidden onChange={(e) => { const l = e.target.files; if (l?.length) kiesLetters(l); e.target.value = ''; }} />
      <span className="t-label">Bladnummer</span>
      <Seg waarde={st.bladnummer} label="Bladnummer" opties={[['nr', '1'], ['blad', 'Blad 1 / 4'], ['geen', 'Geen']]} onChange={(k) => s && zet({ bladnummer: k })} />
      <Schakelaar label="Bronregel onderaan" aan={st.bron} uit={!s} onWissel={(v) => zet({ bron: v })} />
      <Schakelaar label="Logo in het titelblok van kaarten en drukbestanden" aan={st.kaartLogo} uit={!s} onWissel={(v) => zet({ kaartLogo: v })} />
      <button type="button" className="t-knop hoofd" onClick={voorbeeld} disabled={!!bezig}>{bezig === 'voorbeeld' ? 'Bezig…' : 'Voorbeeld als PDF'}</button>
    </section>
  );
}
