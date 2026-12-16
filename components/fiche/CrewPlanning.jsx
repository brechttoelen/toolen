'use client';

// Vrijwilligers uit Crewdesk in de tab Planning: de keuze welke taken, de regel per dag en "Met wie" bij een taak.
// Rekenwerk: crewPlanning.js.
import { useEffect, useRef, useState } from 'react';
import { Icoon } from '../maps/iconen';
import { CREWDESK_URL } from '../maps/crew';
import { crewVan, crewTaken, gekozenTaken, shiftenPerTaak, crewVanDag, mensenOpDag, pastIn, urenOpDag, plaatsenOpDag } from './crewPlanning';
import { datumTekst } from './dagen';

const MENS = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20v-.5A6.5 6.5 0 0 1 15.5 19.5v.5" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7" /><path d="M18.5 14.5a6.5 6.5 0 0 1 3 5.5v.5" /></svg>
);
const kort = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return datumTekst(new Date(y, m - 1, d)); };
const telMensen = (l) => l.reduce((t, m) => t + (m.groep ? m.aantal || 1 : 1), 0);
export const persoonTekst = (m) => (m.groep ? `${m.n} · ${m.aantal}` : m.n);

function useBuiten(open, ref, sluit) {
  useEffect(() => {
    if (!open) return undefined;
    const weg = (e) => { if (ref.current && !ref.current.contains(e.target)) sluit(); };
    const esc = (e) => { if (e.key === 'Escape') sluit(); };
    document.addEventListener('mousedown', weg); window.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', weg); window.removeEventListener('keydown', esc); };
  }, [open, ref, sluit]);
}

/** Werkbalk: welke taken uit Crewdesk de planning toont. */
export function CrewKeuze({ f }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const sluit = () => setOpen(false);
  useBuiten(open, ref, sluit);
  const plan = f.plan;
  const taken = crewTaken(plan);
  const kies = gekozenTaken(plan);
  const { aantal, dagen } = shiftenPerTaak(plan);
  const naam = new Map(taken.map((t) => [t.id, t.naam]));
  const tekst = kies.length ? kies.map((id) => naam.get(id)).filter(Boolean).join(', ') : '';
  // Enkel hoofdtaken met shiften zonder post (en wat al gekozen is).
  const lijst = taken.filter((t) => !t.ouder && (aantal.get(t.id) || kies.includes(t.id)));
  const zet = (id) => {
    const n = kies.includes(id) ? kies.filter((x) => x !== id) : [...kies, id];
    const inst = plan?.instellingen || {};
    f.planWijzig({ instellingen: { ...inst, crew_planning: { ...(inst.crew_planning || {}), taken: n } } });
  };
  const periode = (id) => {
    const l = [...new Set(dagen.get(id) || [])].sort();
    if (!l.length) return 'Geen shiften zonder post';
    return l.length === 1 ? kort(l[0]) : `${kort(l[0])} tot ${kort(l[l.length - 1])}`;
  };
  return (
    <span className="pf-filterwrap" ref={ref}>
      <button className={`t-knop ${kies.length ? 'aan' : ''}`} aria-expanded={open} onClick={() => setOpen(!open)} title="Vrijwilligers uit Crewdesk in de planning">
        <span className="pf-crewik">{MENS}</span>{tekst ? `Vrijwilligers: ${tekst.length > 28 ? `${tekst.slice(0, 26)}…` : tekst}` : 'Vrijwilligers'}
      </button>
      {open && (
        <div className="pf-filterpop pf-crewkeuze" role="dialog" aria-label="Vrijwilligers in de planning" style={{ width: 380 }}>
          <b>Vrijwilligers in de planning</b>
          <span className="pf-stil pf-klein">Kies van welke taken in Crewdesk je de shiften wil zien. Per dag komt er één regel bij, die je openklikt. Stewardposten van de kaart staan in de tab Crew.</span>
          {!lijst.length && <span className="pf-stil">Crewdesk stuurde nog geen shiften zonder post voor {crewVan(plan)?.event_naam || 'dit event'}.</span>}
          <div className="pf-crewopties">
            {lijst.map((t) => (
              <label key={t.id}>
                <input type="checkbox" checked={kies.includes(t.id)} disabled={!f.schrijven} onChange={() => zet(t.id)} />
                <span><b>{t.naam}</b><small>{periode(t.id)}</small></span>
                <small>{aantal.get(t.id) || 0} {aantal.get(t.id) === 1 ? 'shift' : 'shiften'}</small>
              </label>
            ))}
          </div>
          <span className="pf-stil pf-klein">Een deeltaak volgt zijn hoofdtaak. De keuze geldt voor iedereen op deze site.</span>
        </div>
      )}
    </span>
  );
}

/** Knop in de dagkop: "12 vrijwilligers · 7 aan een taak · 5 vrij". */
export function CrewDagKnop({ stand, plaatsen, open, onKlik }) {
  if (!stand.totaal && !plaatsen.nodig) return null;
  return (
    <button type="button" className={`pf-crewknop ${open ? 'aan' : ''}`} aria-expanded={open} onClick={onKlik}>
      <span className="pf-crewik">{MENS}</span>
      <b>{stand.totaal} {stand.totaal === 1 ? 'vrijwilliger' : 'vrijwilligers'}</b>
      {stand.totaal > 0 && <span>{stand.gekoppeld} aan een taak</span>}
      {stand.totaal > 0 && <b className={stand.nVrij ? 'let' : 'ok'}>{stand.nVrij} vrij</b>}
      {plaatsen.open > 0 && <span className="fout">{plaatsen.open} nog niet ingepland</span>}
      <Icoon naam={open ? 'chevronomhoog' : 'chevronomlaag'} maat={12} />
    </button>
  );
}

/** Opengeklapte regel onder de dagkop. */
export function CrewDagStrook({ f, iso, shiften, stand, onTaak }) {
  const uren = urenOpDag(shiften, iso);
  const ev = crewVan(f.plan)?.event_id;
  return (
    <div className="pf-crewstrook">
      <div className="kop">
        <b>Uit Crewdesk</b>
        {uren.map((u) => <span key={u.uren}>{u.uren} · {u.nodig} {u.nodig === 1 ? 'plaats' : 'plaatsen'}, {u.bezet} ingepland</span>)}
        <span className="pf-vul" />
        {ev && <a className="pf-link" href={`${CREWDESK_URL}/admin/events/${ev}/planning`} target="_blank" rel="noreferrer">Openen in Crewdesk</a>}
      </div>
      {stand.totaal === 0 && <span className="pf-stil">Nog niemand ingepland op deze shiften.</span>}
      {stand.vrij.length > 0 && (
        <div className="blok">
          <span className="lbl let">Nog vrij ({telMensen(stand.vrij)}) · open een taak en kies ze bij Met wie</span>
          <div className="chips">{stand.vrij.map((m) => <span key={m.k} className="pf-crewchip"><b>{persoonTekst(m)}</b><span>{m.van}-{m.tot}</span></span>)}</div>
        </div>
      )}
      {stand.perTaak.length > 0 && (
        <div className="blok">
          <span className="lbl">Aan een taak</span>
          <ul className="pf-crewtaken">
            {stand.perTaak.map((x) => (
              <li key={x.d.id}>
                <button type="button" className="pf-rijknop wat" onClick={() => onTaak(x.t.id)}>{x.t.titel}</button>
                <span>{x.aantal ? `${x.aantal} ${x.aantal === 1 ? 'vrijwilliger' : 'vrijwilligers'}, namen nog niet gekozen` : x.mensen.map((m) => (m.weg ? `${m.n} (niet meer ingepland)` : persoonTekst(m))).join(', ')}</span>
                <small>{x.d.uur_van ? `${String(x.d.uur_van).slice(0, 5)}-${String(x.d.uur_tot || '').slice(0, 5)}` : ''}</small>
              </li>
            ))}
          </ul>
        </div>
      )}
      <span className="pf-stil pf-klein">Enkel voor jullie overzicht. De vrijwilliger ziet in Crewdesk alleen zijn shift, niet de taak.</span>
    </div>
  );
}

/**
 * "Met wie" bij een taak: per dag van de taak de vrijwilligers uit Crewdesk kiezen, of een aantal.
 * dagen: [{ d, iso, naam }] van de taak; shiften: de zichtbare shiften; andere: k → [titels van andere taken] per iso.
 */
export function CrewMetWie({ f, dagen, shiften, andereOp, begin = null }) {
  const [open, setOpen] = useState(begin);
  const [zoek, setZoek] = useState('');
  const metShiften = dagen.filter((x) => x.iso && (shiften.some((s) => s.dag === x.iso) || crewVanDag(x.d).mensen.length || crewVanDag(x.d).aantal));
  if (!metShiften.length) return null;
  const s = f.schrijven;
  const bewaar = (d, crew) => f.wijzig('taak_dagen', d.id, { crew: crew.mensen.length || crew.aantal ? crew : null });
  return (
    <div className="pf-crewmetwie">
      <span className="t-label">Vrijwilligers uit Crewdesk</span>
      {metShiften.map(({ d, iso, naam }) => {
        const c = crewVanDag(d);
        const opDag = mensenOpDag(shiften, iso);
        const per = new Map(opDag.map((m) => [m.k, m]));
        const plaatsen = plaatsenOpDag(shiften, iso);
        const isOpen = open === d.id;
        const andere = andereOp(iso, d.id);
        const kies = (m) => {
          const in_ = c.mensen.some((x) => x.k === m.k);
          const mensen = in_ ? c.mensen.filter((x) => x.k !== m.k) : [...c.mensen, { k: m.k, n: m.n }];
          bewaar(d, { mensen, aantal: mensen.length ? null : c.aantal });
        };
        const q = zoek.trim().toLowerCase();
        const kandidaten = opDag.filter((m) => m.koppelbaar && (!q || m.n.toLowerCase().includes(q)));
        const groepen = [
          ['ok', 'Vrij en past in de uren', kandidaten.filter((m) => !andere.has(m.k) && pastIn(m, d).ok)],
          ['let', 'Vrij, maar niet de hele taak', kandidaten.filter((m) => !andere.has(m.k) && !pastIn(m, d).ok)],
          ['', 'Al aan een andere taak', kandidaten.filter((m) => andere.has(m.k))],
        ];
        const totaal = opDag.reduce((t, m) => t + (m.groep ? m.aantal || 1 : 1), 0);
        return (
          <div key={d.id} className="pf-crewdag">
            <div className="kop"><b>{naam}</b>{d.uur_van && <span>{String(d.uur_van).slice(0, 5)}{d.uur_tot ? `-${String(d.uur_tot).slice(0, 5)}` : ''}</span>}<span className="pf-vul" /><small>{totaal} ingepland{plaatsen.open ? `, ${plaatsen.open} open` : ''}</small></div>
            {c.mensen.length > 0 && (
              <div className="chips">
                {c.mensen.map((m) => {
                  const nu = per.get(m.k);
                  return (
                    <span key={m.k} className={`pf-crewchip gekozen ${nu ? '' : 'weg'}`} title={nu ? undefined : 'Staat die dag niet meer ingepland in Crewdesk'}>
                      <b>{nu ? persoonTekst(nu) : m.n}</b>{nu ? <span>{nu.van}-{nu.tot}</span> : <span>niet meer ingepland</span>}
                      {s && <button type="button" aria-label={`${m.n} weghalen`} onClick={() => kies(m)}><Icoon naam="sluit" maat={12} /></button>}
                    </span>
                  );
                })}
              </div>
            )}
            {s && (
              <div className="acties">
                <button type="button" className="t-knop klein" aria-expanded={isOpen} onClick={() => { setZoek(''); setOpen(isOpen ? null : d.id); }}>{isOpen ? 'Klaar' : 'Vrijwilligers kiezen'}</button>
                {!c.mensen.length && (
                  <label className="aantal">
                    <span>of een aantal</span>
                    <input type="number" min="0" max="999" inputMode="numeric" aria-label="Aantal vrijwilligers" defaultValue={c.aantal || ''} key={`${d.id}-${c.aantal || 0}`}
                      onBlur={(e) => { const n = Math.max(0, Math.round(Number(e.target.value) || 0)); if (n !== (c.aantal || 0)) bewaar(d, { mensen: [], aantal: n || null }); }} />
                    {totaal > 0 && <span>van {totaal}</span>}
                  </label>
                )}
              </div>
            )}
            {!s && !c.mensen.length && c.aantal ? <span className="pf-stil">{c.aantal} vrijwilligers, namen nog niet gekozen</span> : null}
            {isOpen && (
              <div className="pf-crewlijst">
                {opDag.length > 6 && <input className="t-veld" placeholder="Zoek een vrijwilliger" aria-label="Zoek een vrijwilliger" value={zoek} onChange={(e) => setZoek(e.target.value)} />}
                {!kandidaten.length && <span className="pf-stil">{opDag.length ? 'Niemand gevonden.' : 'Nog niemand ingepland op de shiften van deze dag.'}</span>}
                {groepen.map(([kl, titel, l]) => l.length > 0 && (
                  <div key={titel} className="groep">
                    <span className={`lbl ${kl}`}>{titel}</span>
                    {l.map((m) => {
                      const p = pastIn(m, d);
                      const aan = c.mensen.some((x) => x.k === m.k);
                      return (
                        <label key={m.k}>
                          <input type="checkbox" checked={aan} onChange={() => kies(m)} />
                          <span><b>{persoonTekst(m)}</b>{andere.has(m.k) ? <small>{andere.get(m.k).join(', ')}</small> : !p.ok ? <small className="let">{p.reden}</small> : null}</span>
                          <small>{m.van}-{m.tot}</small>
                        </label>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
      <span className="pf-stil pf-klein">Dit blijft in Toolen. De vrijwilliger ziet in Crewdesk alleen zijn shift.</span>
    </div>
  );
}
