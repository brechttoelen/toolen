'use client';

// Contactenlijst op een deellink (zonder login): altijd de actuele stand, enkel wat de link toont.
import { useEffect, useState } from 'react';
import { sb } from '../maps/db';
import './fiche.css';
import '../maps/maps.css';
import { SkeletRijen } from '../Skelet';
import { useGsm } from '../maps/gsm';

const telLink = (t) => `tel:${String(t).replace(/[^+\d]/g, '')}`;

export default function ContactenDeel({ token, deel = null }) {
  const [d, setD] = useState(undefined);
  const [zoek, setZoek] = useState('');
  const gsm = useGsm();
  const [groep, setGroep] = useState('');
  useEffect(() => { sb().schema('maps').rpc('deel_link_contacten', deel ? { p_token: token, p_deel: deel } : { p_token: token }).then(({ data }) => setD(data || null), () => setD(null)); }, [token, deel]);
  if (d === undefined) return <main className="dl-blad"><SkeletRijen rijen={8} kolommen={['1fr', '20%', 120]} /></main>;
  if (!d) return <main className="dl-blad"><p>Deze link bestaat niet of is ingetrokken.</p></main>;
  const q = zoek.trim().toLowerCase();
  const ps = (d.personen || []).filter((p) => !q || `${p.naam} ${p.rol || ''} ${p.org} ${p.wat || ''} ${p.cat}`.toLowerCase().includes(q));
  const volg = ['Sleutelcontacten', 'Ons team', ...(d.categorieen || [])];
  const groepen = [];
  const sleutel = ps.filter((p) => p.ster);
  if (sleutel.length && !d.enkel_sleutel) groepen.push(['Sleutelcontacten', sleutel]);
  if (d.enkel_sleutel) groepen.push(['Sleutelcontacten', ps]);
  else for (const c of [...new Set(ps.map((p) => p.cat))].sort((a, b) => (volg.indexOf(a) + 1 || 99) - (volg.indexOf(b) + 1 || 99))) groepen.push([c, ps.filter((p) => p.cat === c)]);
  if (gsm) return (
    <main className="dl-blad dl-m">
      <div className="dl-mvast">
        <input className="dl-mzoek" value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoek naam, rol, firma of functie" aria-label="Zoeken" />
        {groepen.length > 1 && <div className="dl-chips">
          <button className={!groep ? 'aan' : ''} aria-pressed={!groep} onClick={() => setGroep('')}>Alles</button>
          {groepen.map(([c]) => <button key={c} className={groep === c ? 'aan' : ''} aria-pressed={groep === c} onClick={() => setGroep(groep === c ? '' : c)}>{c}</button>)}
        </div>}
      </div>
      {!ps.length && <p className="dl-leeg">Geen contacten.</p>}
      {groepen.filter(([c]) => !groep || c === groep).map(([c, rij]) => (
        <section key={c} className="dl-mdag">
          <h2><b>{c}</b><span className="vul" /><span>{rij.length}</span></h2>
          {rij.map((p, i) => (
            <div key={`${p.naam}${i}`} className="dl-mcon"><span className="tekst"><b>{p.naam}</b><small>{[p.rol, p.org && p.wat ? `${p.org} (${p.wat})` : p.org].filter(Boolean).join(' · ')}</small></span>
              {p.email && <a className="licht" href={`mailto:${p.email}`}>Mail</a>}{p.telefoon && <a href={telLink(p.telefoon)}>Bellen</a>}</div>
          ))}
        </section>
      ))}
    </main>
  );
  return (
    <main className="dl-blad">
      {!deel && <div className="dl-kop"><h1>Contacten · {d.plan}</h1>{d.event && <span>{d.event}</span>}</div>}
      <div className="dl-planbalk">
        <input className="t-veld dl-zoek pf-lf-geen-druk" value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoek naam, rol, firma of functie" aria-label="Zoeken" />
        <span style={{ flex: 1 }} />
        <button className="t-knop pf-lf-geen-druk" onClick={() => window.print()}>Afdrukken of PDF</button>
      </div>
      <div className="pf-tabvak dl-planvak dl-stapel dl-contact">
        <table className="pf-tabel">
          <thead><tr><th>Naam</th><th style={{ width: '20%' }}>Rol</th><th style={{ width: '22%' }}>Organisatie</th><th style={{ width: 160 }}>Telefoon</th><th style={{ width: '22%' }}>E-mail</th></tr></thead>
          <tbody>
            {!ps.length && <tr><td colSpan={5} className="pf-leeg">Geen contacten.</td></tr>}
            {groepen.map(([c, rij], gi) => [
              gi > 0 && <tr key={`s${c}`} className="pf-dagruimte" aria-hidden="true"><td colSpan={5} /></tr>,
              <tr key={`g${c}`} className="groep dag"><td colSpan={5}><span className="pf-dagkop"><b>{c}</b><span>{rij.length}</span></span></td></tr>,
              ...rij.map((p, i) => (
                <tr key={`${c}${p.naam}${i}`}><td><b className="dl-wat">{p.naam}</b></td><td>{p.rol || ''}</td><td>{p.org}{p.wat && <small className="dl-firmawat">{p.wat}</small>}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{p.telefoon && <a className="dl-a" href={telLink(p.telefoon)}>{p.telefoon}</a>}</td>
                  <td>{p.email && <a className="dl-a" href={`mailto:${p.email}`}>{p.email}</a>}</td></tr>
              )),
            ])}
          </tbody>
        </table>
      </div>
    </main>
  );
}
