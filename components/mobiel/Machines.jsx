'use client';

// Machines op de gsm: per dag welke toestellen op de site staan, wie ze heeft (taak, uur, wie) en wat vrij is.
// Dezelfde berekening als het tabblad Machines van de fiche (volgnummers, accessoires onder hun machine).
// Inplannen en verschuiven gebeurt op de computer; hier kijk je en tik je door naar de taak.
import { useMemo } from 'react';
import { useFiche } from '../fiche/data';
import { machineSoorten, toewijzingen, beschikbaarOp, opSite, soortSleutel, dagRang } from '../fiche/machines';
import { uitSleutel, datumVan } from '../fiche/dagen';
import { Icoon } from '../maps/iconen';
import Dagstrook from './Dagstrook';
import { useScrollGeheugen } from './geheugen';
import './eventdag.css';

const KORT = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];
const MAAND = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const DAG = ['Zondag', 'Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag'];
const kort = (plan, rang) => { if (rang == null) return ''; const d = new Date(rang * 864e5); return `${KORT[d.getDay()]} ${d.getDate()} ${MAAND[d.getMonth()]}`; };
const uur = (m) => (m == null ? '' : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);

/** Per soort voor één dag: { soort, beschikbaar, gebruikt, rijen: [{ nummer, eenheid, op, wie: [toewijzing] }], zonderNr: [toewijzing] }. */
export function machinesOpDag(f, rang) {
  const soorten = machineSoorten(f);
  const alle = toewijzingen(f);
  return soorten.map((so) => {
    const vandaag = alle.filter((x) => soortSleutel(x.m.soort) === so.sleutel && x.dagen.some((d) => d.rang === rang));
    const rijen = (so.eenheden || []).map((e) => ({ nummer: e.nummer, eenheid: e, op: opSite(e, rang), wie: vandaag.filter((x) => x.m.nummer === e.nummer) }));
    const beschikbaar = beschikbaarOp(so, rang);
    return { soort: so, beschikbaar, gebruikt: vandaag.length, rijen, zonderNr: vandaag.filter((x) => !x.m.nummer) };
  }).filter((g) => g.beschikbaar > 0 || g.gebruikt > 0);
}

// Eén reservatie onder een toestel: de taak (of levering) met uur en wie. Tikken opent de taak.
function Toewijzing({ x, rang, onTaak }) {
  const d = x.dagen.find((y) => y.rang === rang);
  const tijd = d && (d.van != null || d.tot != null) ? `${uur(d.van)}${d.tot != null ? `–${uur(d.tot)}` : ''}` : '';
  const tekst = [x.bij?.titel || x.m.label || 'Gereserveerd', tijd, x.wie].filter(Boolean).join(' · ');
  return x.t && onTaak
    ? <button type="button" className="ed-mwie" onClick={() => onTaak(x.t.id)}><Icoon naam="taak" maat={15} /><span className="tt">{tekst}</span><span className="p"><Icoon naam="chevronrechts" maat={14} /></span></button>
    : <span className="ed-mwie"><Icoon naam="taak" maat={15} /><span className="tt">{tekst}</span></span>;
}

export default function Machines({ planId, opties, k, onDag, onTerug, onTaak }) {
  const f = useFiche(planId);
  const plan = f.plan || {};
  const x = k ? uitSleutel(k) : null;
  const rang = x ? dagRang(plan, x.anker, x.dag) : null;
  const rompRef = useScrollGeheugen(k ? `machines|${planId}|${k}` : null, !f.laden);
  const groepen = useMemo(() => (f.plan && rang != null ? machinesOpDag(f, rang) : []), [f.plan, f.d, f.items, f.elementen, rang]); // eslint-disable-line react-hooks/exhaustive-deps
  const datum = x ? datumVan(plan, x.anker, x.dag) : null;
  const titel = datum ? `${DAG[datum.getDay()]} ${datum.getDate()} ${MAAND[datum.getMonth()]}` : '';
  const totaal = groepen.reduce((n, g) => n + g.beschikbaar, 0);
  const gebruikt = groepen.reduce((n, g) => n + g.gebruikt, 0);

  return (
    <div className="ed">
      <header className="ed-balk"><button type="button" className="ed-terug" onClick={onTerug}><Icoon naam="chevronlinks" maat={24} />Terug</button><span className="vul" /></header>
      <main className="ed-romp" ref={rompRef}>
        <h1 className="ed-h1" style={{ marginTop: 0 }}>Machines</h1>
        {opties.length > 0 && <Dagstrook opties={opties} k={k} plan={plan} onDag={onDag} />}
        {f.fout && <div className="ed-melding">{f.fout}</div>}
        {f.laden && <><div className="ed-skelet" /><div className="ed-skelet" style={{ height: 200 }} /></>}
        {!f.laden && (
          <>
            <div className="ed-dagkop">
              <div><b>{titel}</b><small>{groepen.length ? `${gebruikt} in gebruik · ${Math.max(0, totaal - gebruikt)} vrij · ${totaal} op de site` : 'Geen machines op deze dag'}</small></div>
            </div>
            {groepen.length > 0 && (
              <div className="ed-mchips">
                {groepen.filter((g) => !g.soort.bij).map((g) => {
                  const vrij = g.beschikbaar - g.gebruikt;
                  return <a key={g.soort.sleutel} href={`#m-${g.soort.sleutel}`} className={vrij < 0 ? 'te' : vrij === 0 ? 'vol' : ''}><b>{g.soort.naam}</b><span>{vrij < 0 ? `${-vrij} te weinig` : `${vrij} vrij`}</span></a>;
                })}
              </div>
            )}
            {groepen.map((g) => {
              const vrij = g.beschikbaar - g.gebruikt;
              return (
                <section key={g.soort.sleutel} id={`m-${g.soort.sleutel}`} className={`ed-kaart${g.soort.bij ? ' ed-macc' : ''}`}>
                  <div className="ed-plaatskop" style={{ borderTop: 0, paddingTop: 0 }}>
                    <b className="n">{g.soort.bij && <span className="ed-stil" style={{ fontWeight: 400 }}>bij {g.soort.bijNaam} · </span>}{g.soort.naam}</b>
                    <span className={`ed-mtel${vrij < 0 ? ' te' : vrij === 0 ? ' vol' : ''}`}>{g.gebruikt}/{g.beschikbaar}</span>
                  </div>
                  {g.rijen.map((r) => (
                    <div key={r.nummer} className={`ed-mrij${!r.op && !r.wie.length ? ' weg' : ''}`}>
                      <span className="t">
                        <span className="kop"><b>{g.soort.naam} {r.nummer}</b>{!r.wie.length && (r.op ? <span className="vrij">Vrij</span> : <span className="niet">Niet op de site</span>)}</span>
                        {r.wie.map((w) => <Toewijzing key={w.m.id} x={w} rang={rang} onTaak={onTaak} />)}
                        {!r.op && !r.wie.length && (r.eenheid.van != null && rang < r.eenheid.van ? <small>komt {kort(plan, r.eenheid.van)}</small> : r.eenheid.tot != null && rang > r.eenheid.tot ? <small>weg sinds {kort(plan, r.eenheid.tot + 1)}</small> : null)}
                        {r.wie.length > 0 && !r.op && <small className="let">Volgens de bestelling niet op de site deze dag</small>}
                        {r.eenheid.regel?.lev?.naam && (r.op || r.wie.length > 0) && <small>{r.eenheid.regel.lev.naam}{r.eenheid.van != null || r.eenheid.tot != null ? ` · ${r.eenheid.van != null ? kort(plan, r.eenheid.van) : '…'} – ${r.eenheid.tot != null ? kort(plan, r.eenheid.tot) : '…'}` : ''}</small>}
                      </span>
                    </div>
                  ))}
                  {g.zonderNr.length > 0 && (
                    <div className="ed-mrij">
                      <span className="t"><span className="kop"><b>{g.soort.naam}</b><span className="niet">{g.zonderNr.length} zonder toestel</span></span>{g.zonderNr.map((w) => <Toewijzing key={w.m.id} x={w} rang={rang} onTaak={onTaak} />)}</span>
                    </div>
                  )}
                </section>
              );
            })}
            {!groepen.length && <p className="ed-leeg">Geen machines op de site op deze dag.</p>}
            <p className="ed-stil" style={{ fontSize: 13, textAlign: 'center', margin: '4px 0 0' }}>Machines inplannen of verschuiven doe je op de computer, in de projectfiche.</p>
          </>
        )}
      </main>
    </div>
  );
}

