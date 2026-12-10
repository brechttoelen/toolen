'use client';

// Exporteren in een eigen tabblad: je kan verder werken in het plan terwijl de PDF gemaakt wordt.
// Een duidelijke voortgang per blad en per kaarttegel; tegels die al eens geladen werden komen uit de bewaarde
// tegels (service worker), zodat een tweede export veel sneller gaat.
import { useEffect, useRef, useState } from 'react';
import { heeftModule } from './merk';
import { laadPlanData, EXPORT_KANAAL } from './planLaden';
import { maps, sb, BUCKET } from './db';
import { berekenStroom } from './stroom';
import './maps.css';
import { metStempel } from './stempel';

const NAMEN = { mobpdf: 'Mobiliteitsplan', mobpdfcontact: 'Mobiliteitsplan met contactgegevens', stroomplan: 'Stroomdossier', veiligheidsplan: 'Veiligheidsplan', brandingplan: 'Brandingplan', pdf: 'PDF op schaal', uitsneden: 'PDF met profielen', ontvanger: 'PDF voor een ontvanger' };

export default function ExportScherm({ planId }) {
  const [opdracht, setOpdracht] = useState(null);
  const [plan, setPlan] = useState(null);
  const [stap, setStap] = useState({ nu: 0, totaal: 1, tekst: 'Plan laden…' });
  const [tegels, setTegels] = useState(null);
  const [tekst, setTekst] = useState('');
  const [klaar, setKlaar] = useState(false);
  const [fout, setFout] = useState('');
  const [meldingen, setMeldingen] = useState([]);
  const [start] = useState(() => Date.now());
  const [nu, setNu] = useState(Date.now());
  const gestart = useRef(false);

  // De teller stopt als de PDF klaar is (hij liep door tot je het tabblad sloot).
  useEffect(() => { if (klaar || fout) return undefined; const t = setInterval(() => setNu(Date.now()), 1000); return () => clearInterval(t); }, [klaar, fout]);
  useEffect(() => {
    if (gestart.current) return; gestart.current = true;
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/maps-sw.js', { scope: '/maps/' }).catch(() => {});
    const k = new URLSearchParams(window.location.search).get('k');
    let o = null; try { o = JSON.parse(localStorage.getItem(`fm-export-${k}`) || 'null'); } catch {}
    if (!o) { setFout('Deze export is niet (meer) gekend. Start ze opnieuw vanuit het plan.'); return; }
    setOpdracht(o);
    (async () => {
      try {
        const d = await laadPlanData(planId);
        setPlan(d.plan); document.title = `${NAMEN[o.soort === 'werkruimte' ? o.id : o.soort] || 'Export'} · ${d.plan.naam}`;
        const fase = d.fasen.find((f) => f.id === o.faseId) || null;
        const lagenMap = new Map(d.lagen.map((l) => [l.id, l]));
        const opTegels = (x) => setTegels({ ...x });
        const zetStap = (i, n, t) => { setStap({ nu: i, totaal: n, tekst: t }); setTegels(null); };
        let m = [];
        // Eén werkplek-PDF (stroomdossier, veiligheidsplan, brandingplan). Die bewaren zichzelf in de downloads.
        const werkplekPdf = async (id, f, i, n) => {
          const w = await import('./werkruimtePdf');
          const a = { plan: d.plan, lagen: d.lagen, items: d.items, elementenMap: d.elementenMap, lagenMap, fase: f, voortgang: setTekst, onTegels: opTegels };
          if (id === 'stroomplan') {
            const stroom = berekenStroom(d.items, d.elementenMap, { gelijktijdigheid: d.plan.instellingen?.stroom?.gelijktijdigheid ?? 0.8, fasen: d.fasen, vast: d.vast });
            return w.stroomplanPdf({ ...a, fasen: d.fasen, stroom, stap: n > 1 ? (j, t, x) => zetStap(i, n, x) : zetStap });
          }
          if (n === 1) zetStap(0, 1, 'Kaart');
          if (id === 'veiligheidsplan') return w.veiligheidsplanPdf(a);
          if (id === 'brandingplan') return w.brandingplanPdf(a);
          return [];
        };
        if (o.soort === 'ontvanger') {
          // Alles wat een ontvanger krijgt: zijn plannen samen in één PDF (ook bewaard bij de ontvanger), daarna de werkplekken.
          const { onderdelenVan, laagIdsVan, itemsVanOnderdeel, WERKPLEKKEN } = await import('./ontvangers');
          const { data: link, error } = await maps().from('deel_links').select('id, naam, opties, organisatie_id').eq('id', o.linkId).single();
          if (error || !link) throw new Error('Deze ontvanger bestaat niet meer.');
          const lijst = onderdelenVan(link);
          const plannen = lijst.filter((x) => x.soort === 'plan');
          const wp = lijst.filter((x) => x.soort === 'werkplek' && WERKPLEKKEN.some((w) => w.id === x.werkplek && heeftModule(w.module)));
          const n = plannen.length + wp.length;
          if (!n) throw new Error('Deze ontvanger krijgt nog geen plan of werkplek die in een PDF kan. 3D en binnenplannen staan enkel in de deellink.');
          const { maakPdf } = await import('./pdf');
          const basis = { papier: 'A3', orientatie: 'liggend', ondergrond: d.plan.basiskaart === 'stratenkaart' ? 'lijntekening' : (d.plan.basiskaart || 'luchtfoto'), dimmen: 0, dpi: 200, legende: true, stuklijst: true, titelblok: true, raster: { aan: false, kolommen: 12, index: true }, ...(d.plan.instellingen?.pdf || {}), centrum: undefined, schaal: null };
          const zonderBinnen = d.items.filter((x) => !x.velden?.binnen);
          let doc = null;
          for (let i = 0; i < plannen.length; i++) {
            const pd = plannen[i]; zetStap(i, n, pd.naam || 'Plan');
            const f = d.fasen.find((x) => x.id === pd.fase) || null;
            const inst = { ...basis, ...(pd.inst || {}), lagen: laagIdsVan(pd, d.lagen), revisie: null, revisies: [], onTegels: opTegels };
            if (!Array.isArray(inst.centrum)) inst.centrum = d.plan.centrum || [4.4, 50.9];
            const r = await maakPdf({ plan: d.plan, lagen: d.lagen, items: itemsVanOnderdeel(pd, zonderBinnen, d.lagen), elementenMap: d.elementenMap, fase: f, inst, voortgang: setTekst, doc, blad: plannen.length > 1 ? { label: pd.naam, laatste: i === plannen.length - 1 } : null });
            doc = r.doc; for (const x of r.meldingen) if (!m.includes(x)) m.push(x);
          }
          let pad = null;
          if (doc) {
            const blob = doc.output('blob');
            // Niet doc.save erachter: een tweede uitvoer van hetzelfde document komt bij jsPDF ongecomprimeerd buiten.
            { const adres = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = adres; a.download = metStempel(`${o.bestandsnaam || d.plan.naam}.pdf`); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(adres), 60000); }
            // Bewaren bij de ontvanger: hij kan ze downloaden vanuit zijn link, jij ziet of ze nog klopt.
            const p = `${link.organisatie_id}/ontvangers/${link.id}/${Date.now()}.pdf`;
            const up = await sb().storage.from(BUCKET).upload(p, blob, { contentType: 'application/pdf', cacheControl: '31536000' });
            if (up.error) m.push('De PDF staat in je downloads, maar kon niet bij de ontvanger bewaard worden.'); else pad = p;
          }
          const opties = { ...(link.opties || {}), laatste_pdf: { pad, versie: d.plan.versie, op: new Date().toISOString(), bladen: plannen.length, werkplekken: wp.length } };
          if (link.opties?.laatste_pdf?.pad) opties.vorige_pdf = link.opties.laatste_pdf;
          const upd = await maps().from('deel_links').update({ opties }).eq('id', link.id);
          if (upd.error) m.push('De stand van de PDF kon niet bij de ontvanger bewaard worden.');
          for (let j = 0; j < wp.length; j++) {
            const x = wp[j]; const i = plannen.length + j; zetStap(i, n, x.naam || WERKPLEKKEN.find((w) => w.id === x.werkplek)?.naam);
            const r = await werkplekPdf(x.werkplek, d.fasen.find((y) => y.id === x.fase) || null, i, n);
            for (const y of r || []) if (!m.includes(y)) m.push(y);
          }
        } else if (o.soort === 'werkruimte') {
          const w = await import('./werkruimtePdf');
          if (o.id === 'stroomplan') {
            const stroom = berekenStroom(d.items, d.elementenMap, { gelijktijdigheid: d.plan.instellingen?.stroom?.gelijktijdigheid ?? 0.8, fasen: d.fasen, vast: d.vast });
            m = await w.stroomplanPdf({ plan: d.plan, lagen: d.lagen, items: d.items, elementenMap: d.elementenMap, lagenMap, fase, fasen: d.fasen, stroom, voortgang: setTekst, stap: zetStap, onTegels: opTegels });
          } else if (o.id === 'veiligheidsplan') { zetStap(0, 1, 'Kaart'); m = await w.veiligheidsplanPdf({ plan: d.plan, lagen: d.lagen, items: d.items, elementenMap: d.elementenMap, lagenMap, fase, voortgang: setTekst, onTegels: opTegels }); }
          else if (String(o.id).startsWith('mobpdf')) {
            const { mobiliteitPdf } = await import('./mobPdf');
            const r = await mobiliteitPdf({ plan: d.plan, items: d.items, lagenMap, elementenMap: d.elementenMap, contact: o.id === 'mobpdfcontact' || /:.*c/.test(o.id), routes: /:.*r/.test(o.id), voortgang: setTekst, stap: zetStap });
            r.doc.save(`Mobiliteit - ${d.plan.naam}.pdf`.replace(/[\\/:*?"<>|]/g, ''));
            m = r.meldingen;
          }
          else if (o.id === 'brandingplan') { zetStap(0, 1, 'Kaart'); m = await w.brandingplanPdf({ plan: d.plan, lagen: d.lagen, items: d.items, elementenMap: d.elementenMap, lagenMap, fase, voortgang: setTekst, onTegels: opTegels }); }
        } else {
          const { maakPdf, maakBladen } = await import('./pdf');
          const items = d.items.filter((x) => !x.velden?.binnen);
          let revisie = null;
          if (o.revisieVan) { const { data } = await maps().from('versies').select('versie, momentopname').eq('id', o.revisieVan).single(); if (data) revisie = { versie: data.versie, items: data.momentopname?.items || [] }; }
          const inst = { ...o.inst, revisie, revisies: o.revisies || [], onTegels: opTegels };
          // Zonder vast midden (passend): het midden van het plan.
          if (!Array.isArray(inst.centrum)) inst.centrum = d.plan.centrum || [4.4, 50.9];
          if (!Array.isArray(inst.lagen)) inst.lagen = d.lagen.filter((l) => l.printbaar !== false && l.zichtbaar !== false).map((l) => l.id);
          let doc = null;
          if (o.soort === 'uitsneden') {
            for (let i = 0; i < o.lijst.length; i++) {
              const u = o.lijst[i]; zetStap(i, o.lijst.length, u.naam);
              const r = await maakPdf({ plan: d.plan, lagen: d.lagen, items, elementenMap: d.elementenMap, fase, inst: { ...inst, ...(u.inst || {}), papier: u.papier || inst.papier, orientatie: u.orientatie || inst.orientatie, vrijB: u.vrijB ?? inst.vrijB, vrijH: u.vrijH ?? inst.vrijH, schaal: u.schaal, centrum: u.centrum }, voortgang: setTekst, doc, blad: { label: u.naam, laatste: i === o.lijst.length - 1 } });
              doc = r.doc; for (const x of r.meldingen) if (!m.includes(x)) m.push(x);
            }
          } else {
            zetStap(0, 1, 'Kaart');
            const args = { plan: d.plan, lagen: d.lagen, items, elementenMap: d.elementenMap, fase, inst, voortgang: setTekst, stap: zetStap };
            const r = inst.bladen && heeftModule('groot') ? await maakBladen(args) : await maakPdf(args);
            doc = r.doc; m = r.meldingen;
          }
          doc.save(`${o.bestandsnaam || d.plan.naam}.pdf`);
        }
        setMeldingen(m || []); setKlaar(true); setStap((s) => ({ ...s, nu: s.totaal, tekst: 'Klaar' }));
        try { localStorage.removeItem(`fm-export-${k}`); } catch {}
      } catch (e) { setFout(e?.message || String(e)); }
    })();
  }, [planId]);

  const naam = opdracht ? opdracht.naam || NAMEN[opdracht.soort === 'werkruimte' ? opdracht.id : opdracht.soort] || 'Export' : 'Export';
  const tegelDeel = tegels && tegels.gevraagd ? Math.min(1, (tegels.binnen + tegels.fout) / tegels.gevraagd) : 0;
  const pct = klaar ? 100 : Math.round(((stap.nu + tegelDeel * 0.9) / Math.max(1, stap.totaal)) * 100);
  const sec = Math.round((nu - start) / 1000);
  // Voortgang naar de editor, zodat je daar verder werkt en toch ziet hoe ver de PDF staat.
  const kanaal = useRef(null);
  useEffect(() => { try { kanaal.current = new BroadcastChannel(EXPORT_KANAAL); } catch {} return () => kanaal.current?.close(); }, []);
  useEffect(() => {
    const k = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('k') : null;
    if (!k || !kanaal.current) return;
    try { kanaal.current.postMessage({ k, naam, pct, tekst: fout ? '' : klaar ? 'Klaar' : `${stap.totaal > 1 ? `Blad ${Math.min(stap.nu + 1, stap.totaal)} van ${stap.totaal} · ` : ''}${stap.tekst}`, klaar, fout, meldingen }); } catch {}
  }, [pct, klaar, fout, stap.tekst, naam]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="fm fm-export">
      <div className="fm-export-kaart">
        <div className="fm-export-kop"><span className="blok" /> <div><h1>{naam}</h1><div className="fm-sub">{plan?.naam || ''}</div></div></div>
        {fout ? <div className="fm-melding fout">{fout}</div> : (
          <>
            <div className="fm-export-balk" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%` }} /></div>
            <div className="fm-export-regel"><b>{klaar ? 'Klaar' : stap.totaal > 1 ? `Blad ${Math.min(stap.nu + 1, stap.totaal)} van ${stap.totaal}` : 'Bezig'}</b><span>{pct} % · {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, '0')}</span></div>
            {!klaar && <div className="fm-sub">{stap.tekst}{tekst && tekst !== stap.tekst ? ` · ${tekst}` : ''}</div>}
            {!klaar && tegels && tegels.gevraagd > 0 && (
              <div className="fm-export-tegels">
                <div className="fm-export-balk klein"><i style={{ width: `${Math.round(tegelDeel * 100)}%` }} /></div>
                <span>Kaarttegels {tegels.binnen} van {tegels.gevraagd}{tegels.fout ? ` · ${tegels.fout} niet bereikbaar` : ''}</span>
              </div>
            )}
            {klaar && <p>De PDF staat in je downloads. Je mag dit tabblad sluiten.</p>}
            {meldingen.length > 0 && <div className="fm-export-meld">{meldingen.map((x, i) => <div key={i}>· {x}</div>)}</div>}
            {!klaar && <p className="fm-sub">Je kan intussen verder werken in het andere tabblad. Laat dit tabblad open tot de PDF klaar is.</p>}
          </>
        )}
        {(klaar || fout) && <div style={{ display: 'flex', gap: 8, marginTop: 12 }}><button className="fm-knop zwart" onClick={() => window.close()}>Tabblad sluiten</button><a className="fm-knop" href={`/maps/${planId}`}>Naar het plan</a></div>}
      </div>
    </div>
  );
}
