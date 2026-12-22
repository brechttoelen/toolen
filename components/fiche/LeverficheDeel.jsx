'use client';

// Leverfiche op een deellink (zonder login): de lijst regels van één leverancier op één site, zoals ze laatst in de
// fiche stond (wat, aantal, levering, ophaling, leverpunt, locatie, opmerking). Oude links zonder lijst tonen nog de
// vastgezette bestelling.
import { useEffect, useState } from 'react';
import { sb } from '../maps/db';
import { leverficheGroepen, eindeTekst, aantalTekst } from './bestelling';
import './fiche.css';
import { SkeletRijen } from '../Skelet';
import { itBerekening, isIt } from '../maps/it';

// Nog geen lijst in de fiche: wat van de leverancier op het plan staat. IT per netwerkbox, de rest per soort.
export function lijstUitPlan(items = []) {
  const rijen = [];
  const it = items.filter(isIt);
  const r = itBerekening(it);
  r.boxen.forEach((b, i) => {
    const nr = b.nr != null && b.nr !== '' ? b.nr : i + 1;
    const plek = `${nr} · ${b.naam}`;
    rijen.push({ wat: 'Netwerkbox', aantal: 1, locatie: plek, opmerking: [b.status === 'optie' ? 'Optie' : '', b.opmerking].filter(Boolean).join(' · ') });
    if (b.aps) rijen.push({ wat: 'Access point', aantal: b.aps, locatie: plek, opmerking: '' });
    const cams = b.cams.length - b.camOptie;
    if (cams || b.camOptie) rijen.push({ wat: 'Camera', aantal: cams, locatie: plek, opmerking: b.camOptie ? `+ ${b.camOptie} optie` : '' });
    if (b.kabel) rijen.push({ wat: 'Netwerkkabel (m)', aantal: b.kabel, locatie: plek, opmerking: '' });
  });
  if (r.zonder.aps) rijen.push({ wat: 'Access point', aantal: r.zonder.aps, locatie: 'Zonder netwerkbox', opmerking: '' });
  if (r.zonder.cams.length) rijen.push({ wat: 'Camera', aantal: r.zonder.cams.length, locatie: 'Zonder netwerkbox', opmerking: '' });
  const per = new Map();
  for (const x of items.filter((y) => !isIt(y))) { const k = x.element || x.naam || 'Materiaal'; per.set(k, (per.get(k) || 0) + 1); }
  for (const [wat, aantal] of [...per].sort((a, b) => a[0].localeCompare(b[0], 'nl'))) rijen.push({ wat, aantal, locatie: '', opmerking: '' });
  return rijen;
}


export default function LeverficheDeel({ token }) {
  const [d, setD] = useState(undefined);
  useEffect(() => { sb().schema('maps').rpc('leverfiche', { p_token: token }).then(({ data }) => setD(data || null), () => setD(null)); }, [token]);
  if (d === undefined) return <main className="pf-lf"><SkeletRijen rijen={8} kolommen={['1fr', '20%', 80]} /></main>;
  if (!d) return <main className="pf-lf"><h1>Leverfiche</h1><p>Deze link bestaat niet of is ingetrokken.</p></main>;
  return <LeverficheInhoud d={d} />;
}

// Onderdeel Materiaallijst van een gedeelde link: dezelfde lijst, voor de leverancier van het onderdeel of van de link.
export function DeelLijst({ token, deel }) {
  const [d, setD] = useState(undefined);
  useEffect(() => { sb().schema('maps').rpc('deel_link_lijst', { p_token: token, p_deel: deel }).then(({ data }) => setD(data || null), () => setD(null)); }, [token, deel]);
  if (d === undefined) return <main className="pf-lf"><SkeletRijen rijen={8} kolommen={['1fr', '20%', 80]} /></main>;
  if (!d) return <main className="pf-lf"><p>Dit onderdeel is niet beschikbaar.</p></main>;
  if (!d.leverancier) return <main className="pf-lf"><p>Er is nog geen leverancier gekozen voor deze lijst.</p></main>;
  const leeg = !Array.isArray(d.lijst) || !d.lijst.length;
  if (leeg && Array.isArray(d.uit_plan) && d.uit_plan.length) return <LeverficheInhoud d={{ ...d, lijst: lijstUitPlan(d.uit_plan), lijst_op: null }} titel="Materiaallijst" uitPlan />;
  return <LeverficheInhoud d={d} titel="Materiaallijst" />;
}

export function LeverficheInhoud({ d, titel = 'Leverfiche', uitPlan = false }) {
  const plan = { naam: d.plan, wedstrijd_van: d.wedstrijd_van, wedstrijd_tot: d.wedstrijd_tot };
  const van = d.wedstrijd_van ? new Date(`${d.wedstrijd_van}T12:00:00`).toLocaleDateString('nl-BE', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const stand = d.lijst_op ? new Date(d.lijst_op).toLocaleDateString('nl-BE', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const lijst = Array.isArray(d.lijst) ? d.lijst : null;
  const groepen = lijst ? [] : leverficheGroepen(plan, d.regels || []);
  return (
    <main className="pf-lf" style={lijst ? { maxWidth: 1200 } : undefined}>
      <div className="pf-rij"><h1 style={{ flex: 1 }}>{titel} · {d.plan}</h1><button className="t-knop klein pf-lf-geen-druk" onClick={() => window.print()}>Afdrukken of PDF</button></div>
      <p className="pf-stil">{[d.editie, van && `Wedstrijd ${van}`, d.locatie, lijst && stand && `stand van ${stand}`].filter(Boolean).join(' · ')}</p>
      <div className="pf-lf-band"><b>{String(d.leverancier || '').toUpperCase()}{d.organisatie ? ` · via ${d.organisatie}` : ''}</b><span>{d.wat || ''}</span></div>
      {lijst ? (
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead><tr><th>Omschrijving</th><th className="getal">Aantal</th><th>Levering</th><th>Ophaling</th><th>Locatie</th><th>Opmerking</th></tr></thead>
            <tbody>{lijst.map((r, i) => (
              <tr key={i}>
                <td>{r.wat}</td><td className="getal"><b>{r.aantal}</b></td><td>{r.levering}{r.leveringUur && <small>{r.leveringUur}</small>}</td><td>{r.ophaling}{r.ophalingUur && <small>{r.ophalingUur}</small>}</td>
                <td>{r.locatie}</td><td>{r.opmerking}</td>
              </tr>
            ))}</tbody>
          </table>
          {!lijst.length && <p>Nog geen regels.</p>}
        </div>
      ) : (<>
        {!d.vastgezet_op && <p>De bestelling staat nog niet vast. Zodra ze vastgezet is, staat ze hier.</p>}
        {groepen.map((g) => (
          <section key={g.titel}>
            <h2>{g.titel}</h2>
            <table>
              <thead><tr><th className="getal">Aantal</th><th>Omschrijving</th><th>Groep</th><th>Locatie</th><th>Ophaling of afbraak</th></tr></thead>
              <tbody>{g.rijen.map((r, i) => (
                <tr key={i}><td className="getal"><b>{aantalTekst(r)}</b></td><td>{r.wat}{r.opmerking && <small>{r.opmerking}</small>}</td><td>{r.groep}</td><td>{r.locatie}</td><td>{eindeTekst(plan, r.oph)}</td></tr>
              ))}</tbody>
            </table>
          </section>
        ))}
      </>)}
      <p className="pf-stil pf-klein">{uitPlan ? 'Deze lijst volgt uit wat op het plan staat.' : 'Deze pagina toont de lijst zoals ze laatst in de fiche van de organisator stond.'}</p>
    </main>
  );
}
