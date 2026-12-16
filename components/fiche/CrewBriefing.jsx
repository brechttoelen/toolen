'use client';

// Briefing voor een externe partij (bv. een securityfirma), op een eigen link zonder login: haar posten met zone, rol,
// tijdvakken en instructie, per post of per dag, en de posten genummerd op de luchtfoto. Afdrukken geeft een PDF
// met de lijst. Geen namen of stand uit Crewdesk: die posten gaan niet naar Crewdesk.
import { useEffect, useMemo, useState } from 'react';
import { sb } from '../maps/db';
import { Kaart } from './DeelStroom';
import { SkeletRijen } from '../Skelet';
import { dagLabel, urenTekst } from '../maps/crew';
import '../maps/maps.css';
import './fiche.css';

const dagLang = (d) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '')) return 'Geen dag';
  const s = new Date(`${d}T12:00:00Z`).toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  return s[0].toUpperCase() + s.slice(1);
};
const opTijd = (a, b) => `${a.dag || ''}${a.van || ''}`.localeCompare(`${b.dag || ''}${b.van || ''}`);

export default function CrewBriefing({ token }) {
  const [d, setD] = useState(undefined);
  const [dag, setDag] = useState('');
  const [wijze, setWijze] = useState('post');
  const [gekozen, setGekozen] = useState(null);
  useEffect(() => { sb().schema('maps').rpc('crew_briefing', { p_token: token }).then(({ data }) => setD(data || null), () => setD(null)); }, [token]);

  const posten = useMemo(() => (d?.posten || []).map((p, i) => ({ ...p, nr: i + 1, slots: [...(p.slots || [])].sort(opTijd) })), [d]);
  const dagen = useMemo(() => [...new Set(posten.flatMap((p) => p.slots.map((s) => s.dag)).filter(Boolean))].sort(), [posten]);
  const gekozenDag = dagen.includes(dag) ? dag : '';
  const zicht = posten.map((p) => ({ ...p, op: p.slots.filter((s) => !gekozenDag || s.dag === gekozenDag) })).filter((p) => !gekozenDag || p.op.length);
  const kleur = /^#[0-9a-f]{6}$/i.test(d?.partij?.kleur || '') ? d.partij.kleur : '#101828';
  const punten = useMemo(() => zicht.filter((p) => p.geometrie?.type === 'Point' && Array.isArray(p.geometrie.coordinates)).map((p) => ({ id: p.id, c: p.geometrie.coordinates, t: String(p.nr), titel: p.naam || `Post ${p.nr}`, groot: p.id === gekozen, kleur })), [zicht, gekozen, kleur]); // eslint-disable-line react-hooks/exhaustive-deps

  if (d === undefined) return <main className="pf-lf"><SkeletRijen rijen={8} kolommen={[40, '1fr', 120]} /></main>;
  if (!d) return <main className="pf-lf"><h1>Briefing</h1><p>Deze link bestaat niet of is ingetrokken. Vraag de organisator om een nieuwe link.</p></main>;

  const plaatsen = zicht.reduce((t, p) => t + p.op.reduce((u, s) => u + (Number(s.aantal) || 0), 0), 0);
  const titel = d.event || d.plan?.editie_naam || d.plan?.naam || '';
  const perDag = dagen.filter((x) => !gekozenDag || x === gekozenDag).map((x) => ({
    dag: x,
    regels: posten.flatMap((p) => p.slots.filter((s) => s.dag === x).map((s, i) => ({ k: `${p.id}:${i}`, p, s }))).sort((a, b) => (a.s.van || '').localeCompare(b.s.van || '') || a.p.nr - b.p.nr),
  }));
  const plek = (p) => [p.zone?.naam, p.algemeen ? 'zonder vaste plek' : null].filter(Boolean).join(' · ');
  const naarPost = (id) => { setGekozen(id); const el = document.getElementById(`cb-post-${id}`); el?.scrollIntoView({ block: 'center', behavior: 'smooth' }); };

  return (
    <div className="cb">
      <div className="cb-links">
        <header className="cb-kop" style={{ borderLeftColor: kleur }}>
          <span className="pf-stil">{[titel, d.plan?.locatie].filter(Boolean).join(' · ')}</span>
          <h1>Briefing {d.partij?.naam || ''}</h1>
          <span className="pf-stil">{[d.organisatie ? `Van ${d.organisatie}` : null, `${zicht.length} ${zicht.length === 1 ? 'post' : 'posten'}`, `${plaatsen} ${plaatsen === 1 ? 'plaats' : 'plaatsen'}`].filter(Boolean).join(' · ')}</span>
        </header>
        <div className="cb-balk pf-lf-geen-druk">
          <div className="pf-seg" role="group" aria-label="Weergave">
            {[['post', 'Per post'], ['dag', 'Per dag']].map(([k, n]) => <button key={k} type="button" className={wijze === k ? 'aan' : ''} aria-pressed={wijze === k} onClick={() => setWijze(k)}>{n}</button>)}
          </div>
          {dagen.length > 1 && (
            <select className="t-veld" value={gekozenDag} onChange={(e) => setDag(e.target.value)} aria-label="Dag">
              <option value="">Alle dagen</option>
              {dagen.map((x) => <option key={x} value={x}>{dagLabel(x)}</option>)}
            </select>
          )}
          <span style={{ flex: 1 }} />
          <button type="button" className="t-knop" onClick={() => window.print()}>Afdrukken of PDF</button>
        </div>
        {gekozenDag && <h2 className="cb-druktitel">{dagLang(gekozenDag)}</h2>}

        {!zicht.length && <p className="pf-stil">Nog geen posten{gekozenDag ? ' op deze dag' : ''}.</p>}

        {wijze === 'post' ? zicht.map((p) => (
          <section key={p.id} id={`cb-post-${p.id}`} className={`cb-post${p.id === gekozen ? ' gekozen' : ''}`} onClick={() => setGekozen(p.id)}>
            <span className="cb-nr" style={{ background: kleur }}>{p.nr}</span>
            <div className="cb-inhoud">
              <div className="cb-naam"><b>{p.naam || `Post ${p.nr}`}</b>{p.rol && <span className="cb-rol" style={{ color: kleur, borderColor: kleur }}>{p.rol}</span>}</div>
              {plek(p) && <span className="pf-stil">{plek(p)}</span>}
              <ul className="cb-slots">
                {p.op.map((s, i) => <li key={i}><span>{dagLabel(s.dag)}</span><span className="u">{urenTekst(s)}</span><b>{Number(s.aantal) || 0} {Number(s.aantal) === 1 ? 'persoon' : 'personen'}</b></li>)}
                {!p.op.length && <li className="pf-stil">Nog geen uren</li>}
              </ul>
              {p.instructie && <p className="cb-instructie">{p.instructie}</p>}
            </div>
          </section>
        )) : perDag.map((g) => (
          <section key={g.dag} className="cb-dag">
            <h2>{dagLang(g.dag)}</h2>
            <table>
              <thead><tr><th>Uren</th><th>Post</th><th className="cb-rolkol">Rol</th><th className="getal">Aantal</th></tr></thead>
              <tbody>{g.regels.map((r) => (
                <tr key={r.k} onClick={() => setGekozen(r.p.id)}>
                  <td className="u">{urenTekst(r.s)}</td>
                  <td><span className="cb-nr klein" style={{ background: kleur }}>{r.p.nr}</span> {r.p.naam || `Post ${r.p.nr}`}{plek(r.p) && <small>{plek(r.p)}</small>}{r.p.rol && <small className="cb-gsm">{r.p.rol}</small>}</td>
                  <td className="cb-rolkol">{r.p.rol || ''}</td>
                  <td className="getal"><b>{Number(r.s.aantal) || 0}</b></td>
                </tr>
              ))}</tbody>
            </table>
          </section>
        ))}
        <p className="pf-stil pf-klein">(+1) = loopt door tot de volgende dag. Deze pagina toont de stand van de planning van de organisator op dit moment.</p>
      </div>
      <div className="cb-rechts pf-lf-geen-druk">
        <Kaart plan={d.plan} punten={punten} onKies={naarPost} sleutel={`${punten.length}|${gekozenDag}`} naar={gekozen ? punten.find((x) => x.id === gekozen)?.c || null : null} leegTekst="Geen posten met een plek op de kaart." />
      </div>
    </div>
  );
}
