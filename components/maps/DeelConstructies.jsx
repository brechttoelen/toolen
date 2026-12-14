'use client';

// Onderdeel Constructies van een deellink: truss, tenten, stellingen en bruggen, units en wanden van de gekozen
// leveranciers. Links de lijst (soort, maten, 3D en plannen per constructie), rechts het kaartje met de nummers.
// Zelfde opbouw als het onderdeel Stroom.
import { useEffect, useMemo, useState } from 'react';
import { sb } from './db';
import { metTekeningen } from './tekeningen';
import { Kaart } from '../fiche/DeelStroom';
import { Groot3D, Mini3D } from './drie3d';
import { SkeletRijen } from '../Skelet';
import { constructiesVan, constructieMaten, constructiePdf, SOORTEN, TONEN_STD } from './constructies';
import '../fiche/fiche.css';

const midden = (g) => {
  if (!g) return null;
  const pts = g.type === 'Point' ? [g.coordinates] : g.type === 'LineString' ? g.coordinates : g.type === 'Polygon' ? g.coordinates[0] : [];
  if (!pts.length) return null; return [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
};

export default function DeelConstructies({ token, deel }) {
  const [d, setD] = useState(undefined);
  const [open3d, setOpen3d] = useState(null); const [gekozen, setGekozen] = useState(null);
  const [bezig, setBezig] = useState(null); const [fout, setFout] = useState(''); const [keuze, setKeuze] = useState(false);
  useEffect(() => { sb().schema('maps').rpc('deel_link_lezen', { p_token: token, p_deel: deel }).then(({ data }) => setD(data || null), () => setD(null)); }, [token, deel]);
  const elementenMap = useMemo(() => new Map(metTekeningen(d?.elementen || []).map((e) => [e.id, e])), [d]);
  const inst = d?.constructies || {}; const tonen = { ...TONEN_STD, ...(inst.tonen || {}) };
  const lijst = useMemo(() => {
    if (!d) return [];
    const soorten = Array.isArray(inst.soorten) && inst.soorten.length ? inst.soorten : null;
    // Een constructie in een binnenplan waarvan het gebouw weg is (prullenbak), hoort niet in de link.
    return constructiesVan(d.items || [], elementenMap, d.plan).filter((c) => (!soorten || soorten.includes(c.soort)) && (!c.it.velden?.binnen?.host || d.hosts?.[c.it.velden.binnen.host]));
  }, [d, elementenMap]); // eslint-disable-line react-hooks/exhaustive-deps
  // Een constructie in een binnenplan: de naam en de plaats van het gebouw (op de kaart staat het gebouw).
  const host = (c) => { const h = c.it.velden?.binnen?.host; return h ? d?.hosts?.[h] || null : null; };
  const plek = (c) => { const h = host(c); return midden(h ? h.geometrie : c.it.geometrie); };
  const vol = useMemo(() => (d ? { items: lijst.map((c) => c.it).filter((i) => !i.velden?.binnen), lagenMap: new Map((d.lagen || []).map((l) => [l.id, l])), elementenMap } : null), [d, lijst, elementenMap]);
  const punten = useMemo(() => lijst.map((c, i) => { const m = plek(c); return m ? { id: c.it.id, c: m, t: String(i + 1), titel: c.naam, groot: c.it.id === gekozen } : null; }).filter(Boolean), [lijst, gekozen]); // eslint-disable-line react-hooks/exhaustive-deps

  if (d === undefined) return <div className="dl-st"><div className="dl-stlinks"><SkeletRijen rijen={6} kolommen={[34, '1fr', 110]} /></div></div>;
  if (!d) return <div className="dl-st"><div className="dl-stlinks"><p className="dl-stleeg">Dit onderdeel is niet beschikbaar.</p></div></div>;

  const bestandNaam = (t) => String(t || '').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim() || 'Plannen';
  const bewaarBlob = (blob, naam) => { const u = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = u; a.download = naam; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); };
  // wijze: 'los' = één PDF per constructie (gewone download), 'een' = alles in één PDF, 'zip' = elk apart in een zip.
  const pdf = async (lijstPdf, wijze = 'los') => {
    if (bezig) return; setFout(''); setKeuze(false);
    const opt = { items: d.items || [], elementenMap }; const titel = bestandNaam(`${d.plan?.naam || 'Plan'} constructies`);
    try {
      let doc = null; const zip = wijze === 'zip' ? new (await import('jszip')).default() : null;
      for (let i = 0; i < lijstPdf.length; i++) {
        setBezig({ tekst: lijstPdf[i].naam, tel: `${i + 1} van ${lijstPdf.length}` });
        if (wijze === 'een') doc = await constructiePdf(lijstPdf[i], { ...opt, doc, bewaar: false });
        else if (zip) { const dd = await constructiePdf(lijstPdf[i], { ...opt, bewaar: false }); zip.file(`${String(i + 1).padStart(2, '0')} ${bestandNaam(lijstPdf[i].naam)}.pdf`, dd.output('arraybuffer')); }
        else await constructiePdf(lijstPdf[i], opt);
      }
      if (doc) doc.save(`${titel}.pdf`);
      if (zip) { setBezig({ tekst: 'Zip maken', tel: '' }); bewaarBlob(await zip.generateAsync({ type: 'blob' }), `${titel}.zip`); }
    } catch (e) { setFout(`De PDF lukte niet: ${e?.message || e}`); } finally { setBezig(null); }
  };
  // Naam met het gebouw erbij (in de PDF en de 3D), als de constructie in een binnenplan staat.
  const metHost = (c) => (host(c)?.naam ? { ...c, naam: `${c.naam} · ${host(c).naam}` } : c);
  const met3d = tonen.drie; const metPdf = tonen.plannen; const c3 = open3d ? lijst.find((c) => c.it.id === open3d) : null;
  const plannenVan = (id) => (d.stellingplannen || []).filter((x) => x.item_id === id);

  return (
    <div className="dl-st">
      <div className="dl-stlinks">
        <div className="dl-stkop">
          <div className="titel"><h1>Constructies</h1><span>{lijst.length} {lijst.length === 1 ? 'constructie' : 'constructies'}</span></div>
          {metPdf && lijst.length > 0 && <div className="knoppen"><span style={{ flex: 1 }} /><button type="button" className={`dl-stknop${keuze ? ' aan' : ''}`} aria-expanded={keuze} disabled={!!bezig} onClick={() => setKeuze((k) => !k)}>Alle plannen (PDF)</button></div>}
          {keuze && metPdf && (
            <div className="dl-cs-keuze" role="group" aria-label="Alle plannen downloaden">
              <button type="button" className="dl-stknop" onClick={() => pdf(lijst.map(metHost), 'een')}>Alles in één PDF</button>
              <button type="button" className="dl-stknop" onClick={() => pdf(lijst.map(metHost), 'zip')}>Elk apart, in een zip</button>
            </div>
          )}
          {bezig && <div className="dl-stlaad" role="status" aria-live="polite"><div className="regel"><b>PDF maken</b><span className="wat">{bezig.tekst}</span><span className="u">{bezig.tel}</span></div></div>}
          {fout && <div className="dl-stbewaar" role="alert">{fout}</div>}
        </div>
        {!lijst.length && <p className="dl-stleeg">Er zijn (nog) geen constructies in deze link.</p>}
        {lijst.map((c, i) => (
          <div key={c.it.id} className={`dl-cs-rij${gekozen === c.it.id ? ' aan' : ''}`} onClick={() => setGekozen(c.it.id)}>
            <button type="button" className="nr" aria-label={`${c.naam} op de kaart`} onClick={() => setGekozen(c.it.id)}>{i + 1}</button>
            <div className="beeld" aria-hidden="true"><Mini3D it={c.it} el={c.el} elementenMap={elementenMap} items={d.items || []} /></div>
            <div className="midden">
              <b>{c.naam}</b>
              {host(c)?.naam && <span>In {host(c).naam}</span>}
              <span>{[SOORTEN.find((s) => s[0] === c.soort)?.[1], c.el?.naam !== c.naam ? c.el?.naam : null, constructieMaten(c)].filter(Boolean).join(' · ')}</span>
              {Array.isArray(c.it.velden?.truss?.doeken) && c.it.velden.truss.doeken.length > 0 && <span>{c.it.velden.truss.doeken.length} {c.it.velden.truss.doeken.length === 1 ? 'doek' : 'doeken'}</span>}
            </div>
            <div className="knoppen">
              {met3d && <button type="button" className="dl-stknop" onClick={(e) => { e.stopPropagation(); setOpen3d(c.it.id); }}>3D</button>}
              {metPdf && <button type="button" className="dl-stknop" disabled={!!bezig} onClick={(e) => { e.stopPropagation(); pdf([metHost(c)]); }}>Plannen</button>}
            </div>
          </div>
        ))}
        <p className="dl-stleeg" style={{ fontSize: 12 }}>Indicatief · de plannen van de leverancier zijn bindend.</p>
      </div>
      {tonen.kaart && <div className="dl-strechts"><Kaart plan={d.plan} punten={punten} vol={vol} onKies={(id) => setGekozen(id)} naar={gekozen ? punten.find((p) => p.id === gekozen)?.c || null : null} sleutel={String(lijst.length)} leegTekst="Geen constructies op de kaart." /></div>}
      {c3 && <Groot3D it={c3.it} el={c3.el} elementenMap={elementenMap} items={d.items || []} naam={metHost(c3).naam} plannen={plannenVan(c3.it.id)} onSluit={() => setOpen3d(null)} />}
    </div>
  );
}
