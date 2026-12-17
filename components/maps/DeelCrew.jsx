'use client';

// Onderdeel Crew van een deellink: de posten die een externe partij (bv. een securityfirma) bemant. Links de lijst,
// per post of per dag, met zone, rol, tijdvakken en instructie; rechts het kaartje met de nummers in de kleur van de
// partij. Zelfde opbouw als Constructies en Stroom. De PDF is dezelfde als vanuit de fiche. Geen namen uit Crewdesk.
import { useEffect, useMemo, useState } from 'react';
import { sb } from './db';
import { Kaart } from '../fiche/DeelStroom';
import { SkeletRijen } from '../Skelet';
import { urenTekst } from './crew';
import { metTekeningen } from './tekeningen';
import { CREW_T, crewLijst, crewDagen, dagLang } from './crewPdf';
import '../fiche/fiche.css';

const EXTRA = {
  nl: { perPost: 'Per post', perDag: 'Per dag', alle: 'Alle dagen', pdf: 'PDF', bezig: 'PDF maken', mis: 'De PDF lukte niet', weg: 'Dit onderdeel is niet beschikbaar.', geenKaart: 'Geen posten met een plek op de kaart.', stand: 'Stand van de planning van de organisator op dit moment.' },
  fr: { perPost: 'Par poste', perDag: 'Par jour', alle: 'Tous les jours', pdf: 'PDF', bezig: 'Création du PDF', mis: 'Le PDF a échoué', weg: "Cette partie n'est pas disponible.", geenKaart: 'Aucun poste avec un emplacement sur la carte.', stand: "État actuel du planning de l'organisateur." },
  en: { perPost: 'Per post', perDag: 'Per day', alle: 'All days', pdf: 'PDF', bezig: 'Making the PDF', mis: 'The PDF failed', weg: 'This part is not available.', geenKaart: 'No posts with a place on the map.', stand: "Current state of the organiser's planning." },
};

export default function DeelCrew({ token, deel, taal = 'nl' }) {
  const t = { ...(CREW_T[taal] || CREW_T.nl), ...(EXTRA[taal] || EXTRA.nl) };
  const [d, setD] = useState(undefined);
  const [dag, setDag] = useState(''); const [wijze, setWijze] = useState('post');
  const [gekozen, setGekozen] = useState(null);
  const [bezig, setBezig] = useState(''); const [fout, setFout] = useState('');
  useEffect(() => { sb().schema('maps').rpc('deel_link_crew', { p_token: token, p_deel: deel }).then(({ data }) => setD(data || null), () => setD(null)); }, [token, deel]);

  const dagen = useMemo(() => crewDagen(d?.posten), [d]);
  const gekozenDag = dagen.includes(dag) ? dag : '';
  const lijst = useMemo(() => crewLijst(d?.posten, gekozenDag), [d, gekozenDag]);
  const kleur = /^#[0-9a-f]{6}$/i.test(d?.partij?.kleur || '') ? d.partij.kleur : '#022056';
  const punten = useMemo(() => lijst.filter((p) => p.geometrie?.type === 'Point' && Array.isArray(p.geometrie.coordinates))
    .map((p) => ({ id: p.id, c: p.geometrie.coordinates, t: String(p.nr), titel: p.naam || `${t.post} ${p.nr}`, groot: p.id === gekozen, kleur })), [lijst, gekozen, kleur]); // eslint-disable-line react-hooks/exhaustive-deps

  // Extra lagen die de organisator erbij zette (zoals bij Mobiliteit): mee op het kaartje.
  const vol = useMemo(() => (d?.items?.length ? { items: d.items, lagenMap: new Map((d.lagen || []).map((l) => [l.id, l])), elementenMap: new Map(metTekeningen(d.elementen || []).map((e) => [e.id, e])) } : null), [d]);

  if (d === undefined) return <div className="dl-st"><div className="dl-stlinks"><SkeletRijen rijen={6} kolommen={[34, '1fr', 110]} /></div></div>;
  if (!d) return <div className="dl-st"><div className="dl-stlinks"><p className="dl-stleeg">{t.weg}</p></div></div>;

  const plaatsen = lijst.reduce((n, p) => n + p.op.reduce((m, s) => m + (Number(s.aantal) || 0), 0), 0);
  const plek = (p) => [p.zone?.naam, p.algemeen ? t.zonderPlek : null].filter(Boolean).join(' · ');
  const uren = (s) => (!s.van || !s.tot ? t.geenUren : urenTekst(s));
  const perDag = (gekozenDag ? [gekozenDag] : dagen).map((x) => ({
    dag: x,
    regels: lijst.flatMap((p) => p.op.filter((s) => s.dag === x).map((s, i) => ({ k: `${p.id}:${i}`, p, s }))).sort((a, b) => String(a.s.van || '99').localeCompare(String(b.s.van || '99')) || a.p.nr - b.p.nr),
  }));
  const kies = (id) => { setGekozen(id); };
  const pdf = async () => {
    if (bezig) return; setFout(''); setBezig(t.bezig);
    try { const { crewPdf } = await import('./crewPdf'); await crewPdf(d, { dag: gekozenDag, taal, voortgang: (x) => setBezig(`${t.bezig} · ${x}`) }); } catch (e) { setFout(`${t.mis}: ${e?.message || e}`); } finally { setBezig(''); }
  };
  const nr = (p) => <button type="button" className="nr" style={{ background: kleur }} aria-label={`${p.naam || t.post} op de kaart`} onClick={(e) => { e.stopPropagation(); kies(p.id); }}>{p.nr}</button>;

  return (
    <div className="dl-st dl-crew">
      <div className="dl-stlinks">
        <div className="dl-stkop">
          <div className="titel"><h1>{d.partij?.naam || t.perPost}</h1><span>{[t.posten(lijst.length), t.plaatsen(plaatsen)].join(' · ')}</span></div>
          <div className="knoppen">
            <div className="dl-stseg" role="group" aria-label={t.perPost}>
              {[['post', t.perPost], ['dag', t.perDag]].map(([k, n]) => <button key={k} type="button" className={wijze === k ? 'aan' : ''} aria-pressed={wijze === k} onClick={() => setWijze(k)}>{n}</button>)}
            </div>
            {dagen.length > 1 && (
              <select className="dl-crewdag" value={gekozenDag} onChange={(e) => setDag(e.target.value)} aria-label={t.alle}>
                <option value="">{t.alle}</option>
                {dagen.map((x) => <option key={x} value={x}>{dagLang(x, t)}</option>)}
              </select>
            )}
            <span style={{ flex: 1 }} />
            {lijst.length > 0 && <button type="button" className="dl-stknop" disabled={!!bezig} onClick={pdf}>{t.pdf}</button>}
          </div>
          {bezig && <div className="dl-stlaad" role="status" aria-live="polite"><div className="regel"><b>{bezig}</b></div></div>}
          {fout && <div className="dl-stbewaar" role="alert">{fout}</div>}
        </div>

        {!lijst.length && <p className="dl-stleeg">{t.leeg}</p>}

        {wijze === 'post' && lijst.map((p) => (
          <div key={p.id} className={`dl-cs-rij dl-crewrij${gekozen === p.id ? ' aan' : ''}`} onClick={() => kies(p.id)}>
            {nr(p)}
            <div className="midden">
              <b>{p.naam || `${t.post} ${p.nr}`}</b>
              <span>{[plek(p), p.rol].filter(Boolean).join(' · ')}</span>
              <div className="dl-crewslots">
                {p.op.map((s, i) => <div key={i}><span>{dagLang(s.dag, t)}</span><span className="u">{uren(s)}</span><b className="u">{Number(s.aantal) || 0}</b></div>)}
                {!p.op.length && <div><span>{t.geenUren}</span></div>}
              </div>
              {p.instructie && <p className="dl-crewinstr">{p.instructie}</p>}
            </div>
          </div>
        ))}

        {wijze === 'dag' && perDag.map((g) => (
          <section key={g.dag} className="dl-crewdagblok">
            <h2><span>{dagLang(g.dag, t)}</span><small>{t.plaatsen(g.regels.reduce((n, r) => n + (Number(r.s.aantal) || 0), 0))}</small></h2>
            {g.regels.map((r) => (
              <div key={r.k} className={`dl-crewdagrij${gekozen === r.p.id ? ' aan' : ''}`} onClick={() => kies(r.p.id)}>
                <span className="u">{uren(r.s)}</span>
                {nr(r.p)}
                <span className="wat"><b>{r.p.naam || `${t.post} ${r.p.nr}`}</b><small>{[plek(r.p), r.p.rol].filter(Boolean).join(' · ')}</small></span>
                <b className="u">{Number(r.s.aantal) || 0}</b>
              </div>
            ))}
          </section>
        ))}
        <p className="dl-stleeg" style={{ fontSize: 12 }}>{lijst.some((p) => p.op.some((s) => s.van && s.tot && s.tot <= s.van)) ? `${t.plusEen}. ` : ''}{t.stand}</p>
      </div>
      <div className="dl-strechts"><Kaart plan={d.plan} punten={punten} vol={vol} onKies={kies} naar={gekozen ? punten.find((x) => x.id === gekozen)?.c || null : null} sleutel={`${punten.length}|${gekozenDag}`} leegTekst={t.geenKaart} /></div>
    </div>
  );
}
