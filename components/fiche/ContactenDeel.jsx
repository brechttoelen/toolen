'use client';

// Contactenlijst op een deellink (zonder login): altijd de actuele stand, enkel wat de link toont.
import { useEffect, useState } from 'react';
import { sb } from '../maps/db';
import './fiche.css';
import { SkeletRijen } from '../Skelet';

const telLink = (t) => `tel:${String(t).replace(/[^+\d]/g, '')}`;

export default function ContactenDeel({ token, deel = null }) {
  const [d, setD] = useState(undefined);
  const [zoek, setZoek] = useState('');
  useEffect(() => { sb().schema('maps').rpc('deel_link_contacten', deel ? { p_token: token, p_deel: deel } : { p_token: token }).then(({ data }) => setD(data || null), () => setD(null)); }, [token, deel]);
  if (d === undefined) return <main className="pf-lf"><SkeletRijen rijen={8} kolommen={['1fr', '20%', 120]} /></main>;
  if (!d) return <main className="pf-lf"><h1>Contacten</h1><p>Deze link bestaat niet of is ingetrokken.</p></main>;
  const q = zoek.trim().toLowerCase();
  const ps = (d.personen || []).filter((p) => !q || `${p.naam} ${p.rol || ''} ${p.org} ${p.cat}`.toLowerCase().includes(q));
  const volg = ['Sleutelcontacten', 'Ons team', ...(d.categorieen || [])];
  const groepen = [];
  const sleutel = ps.filter((p) => p.ster);
  if (sleutel.length && !d.enkel_sleutel) groepen.push(['Sleutelcontacten', sleutel]);
  if (d.enkel_sleutel) groepen.push(['Sleutelcontacten', ps]);
  else for (const c of [...new Set(ps.map((p) => p.cat))].sort((a, b) => (volg.indexOf(a) + 1 || 99) - (volg.indexOf(b) + 1 || 99))) groepen.push([c, ps.filter((p) => p.cat === c)]);
  return (
    <main className="pf-lf pf-cdeel">
      <div className="pf-rij"><h1 style={{ flex: 1 }}>Contacten · {d.plan}</h1><button className="t-knop klein pf-lf-geen-druk" onClick={() => window.print()}>Afdrukken of PDF</button></div>
      <p className="pf-stil">{[d.event, `stand van ${new Date().toLocaleDateString('nl-BE')}`].filter(Boolean).join(' · ')}</p>
      <input className="t-veld pf-lf-geen-druk" style={{ width: '100%', maxWidth: 360, margin: '6px 0 4px' }} value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoek naam, rol of firma" aria-label="Zoeken" />
      {!ps.length && <p>Geen contacten.</p>}
      {groepen.map(([c, rij]) => (
        <section key={c}>
          <h2>{c}</h2>
          <table>
            <thead><tr><th>Naam</th><th>Rol</th><th>Organisatie</th><th>Telefoon</th><th>E-mail</th></tr></thead>
            <tbody>{rij.map((p, i) => (
              <tr key={`${p.naam}${i}`}><td><b>{p.naam}</b></td><td>{p.rol || ''}</td><td>{p.org}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{p.telefoon && <a href={telLink(p.telefoon)}>{p.telefoon}</a>}</td>
                <td>{p.email && <a href={`mailto:${p.email}`}>{p.email}</a>}</td></tr>
            ))}</tbody>
          </table>
        </section>
      ))}
      <p className="pf-stil pf-klein">Deze pagina toont altijd de laatste stand van de contactenlijst.</p>
    </main>
  );
}
