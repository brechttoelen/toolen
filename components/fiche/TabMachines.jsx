'use client';

// Machines van de site: één lijst van alle toestellen (per soort, met volgnummer) tegenover de dagen.
// Klik een eerste en een laatste dag in de rij van een toestel om het te plannen; klik daarna het blokje
// om het aan een taak te hangen. Machines die je in een taak zelf toevoegt, staan hier ook.
import { useMemo, useState } from 'react';
import { machineSoorten, toewijzingen, isMachineRegel, machineNamen, beschikbaarOp, soortSleutel, dagRang, toestellen } from './machines';
import { momentKort } from './bestelling';
import { datumTekst, wedstrijd, dagLijst, dagNaam, isWeekend, canoniek } from './dagen';
import { Keuze } from './gedeeld';

const KLEUREN = ['#185FA5', '#1D9E75', '#B04BC9', '#BA7517', '#D85A30', '#4B3FA8', '#2F6B2A', '#A32D2D', '#22A3C0', '#8A6A4B'];
const GRIJS = '#5F6B7A';

export default function TabMachines({ f, naar }) {
  const s = f.schrijven;
  const [start, setStart] = useState(null);   // { soort, nummer, i }: eerste klik in een rij
  const [gekozen, setGekozen] = useState(null); // id van het gekozen blokje
  const soorten = useMemo(() => machineSoorten(f), [f.d, f.items, f.elementen, f.plan]); // eslint-disable-line react-hooks/exhaustive-deps
  const alle = useMemo(() => toewijzingen(f), [f.d, f.plan]); // eslint-disable-line react-hooks/exhaustive-deps
  const cat = machineNamen(f);
  const lev = new Map((f.d.leveranciers || []).map((l) => [l.id, l])); const sl = new Map((f.d.site_leveranciers || []).map((x) => [x.id, x]));
  const regels = f.d.bestelregels || [];
  const uit = regels.filter((r) => r.machine === false);
  const andere = regels.filter((r) => r.machine == null && !isMachineRegel(f, r, cat)).sort((a, b) => String(a.wat).localeCompare(String(b.wat), 'nl'));

  // Kolommen: elke dag van de eerste levering of het eerste blokje tot de laatste ophaling, minstens de wedstrijd.
  const dagen = useMemo(() => {
    const gebruikt = [];
    for (const so of soorten) for (const x of so.regels) { if (x.levering) gebruikt.push(x.levering); if (x.ophaling) gebruikt.push(x.ophaling); }
    for (const x of alle) for (const d of x.dagen) gebruikt.push({ anker: d.anker, dag: d.dag });
    if (wedstrijd(f.plan)) { gebruikt.push({ anker: 'start', dag: -7 }, { anker: 'einde', dag: 2 }); }
    return dagLijst(f.plan, gebruikt).map((d) => ({ ...d, rang: dagRang(f.plan, d.anker, d.dag) }));
  }, [soorten, alle, f.plan]);
  const kleurVan = useMemo(() => { const m = new Map(); for (const x of alle) { const k = x.t?.id || x.m.label || ''; if (k && !m.has(k)) m.set(k, KLEUREN[m.size % KLEUREN.length]); } return m; }, [alle]);
  const kleur = (x) => kleurVan.get(x.t?.id || x.m.label || '') || GRIJS;
  const tekst = (x) => x.wie || x.t?.titel || x.m.label || 'gepland';

  // Per toestel en per dag wat er staat.
  const cellen = useMemo(() => {
    const m = new Map();
    for (const x of alle) for (const d of x.dagen) { const k = `${soortSleutel(x.m.soort)}|${x.m.nummer || ''}|${d.rang}`; if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
    return m;
  }, [alle]);
  const gebruiktOp = (so, rang) => alle.filter((x) => soortSleutel(x.m.soort) === so.sleutel && x.dagen.some((d) => d.rang === rang)).length;

  const klik = async (so, nummer, i) => {
    if (!s) return;
    setGekozen(null);
    if (!start || start.soort !== so.sleutel || start.nummer !== nummer) { setStart({ soort: so.sleutel, nummer, i }); return; }
    const a = Math.min(start.i, i); const b = Math.max(start.i, i); setStart(null);
    const d0 = dagen[a]; const c = canoniek(f.plan, d0.anker, d0.dag);
    const n = await f.voegToe('taak_machines', { soort: so.naam, nummer, anker: c.anker, dag: c.dag, dagen: b - a + 1 });
    if (n?.id) setGekozen(n.id);
  };

  const blok = gekozen ? alle.find((x) => x.m.id === gekozen) : null;
  const taakOpties = (f.d.taken || []).filter((t) => !t.voorbereiding).map((t) => ({ id: t.id, naam: t.titel, sub: lev.get(t.wie_leverancier_id)?.naam || t.wie_tekst || '' })).sort((a, b) => a.naam.localeCompare(b.naam, 'nl'));
  const periode = (x) => { const d = x.dagen; if (!d.length) return 'nog geen dag'; const a = d.reduce((p, q) => (q.rang < p.rang ? q : p)); const b = d.reduce((p, q) => (q.rang > p.rang ? q : p)); return a.rang === b.rang ? dagNaam(f.plan, a.anker, a.dag) : `${dagNaam(f.plan, a.anker, a.dag)} t/m ${dagNaam(f.plan, b.anker, b.dag)}`; };
  const lijst = toestellen(soorten);
  const zonderNummer = alle.filter((x) => !x.m.nummer);

  return (
    <div className="pf-romp">
      <section className="pf-kaart">
        <div className="pf-kaartkop"><h2>Machines</h2><span className="pf-stil">{lijst.length} toestellen · {soorten.length} soorten</span></div>
        <div className="pf-rij" style={{ gap: 6, marginBottom: 8 }}><span className="pf-stil">Machineleveranciers</span>
          {(f.d.site_leveranciers || []).filter((x) => x.machines || (s && regels.some((r) => r.site_leverancier_id === x.id))).sort((a, b) => (lev.get(a.leverancier_id)?.naam || '').localeCompare(lev.get(b.leverancier_id)?.naam || '', 'nl')).map((x) => (
            <button key={x.id} className={`t-knop klein ${x.machines ? 'aan' : ''}`} aria-pressed={!!x.machines} disabled={!s} title={x.machines ? 'Alle regels van deze leverancier tellen als machine. Klik om dat uit te zetten.' : 'Alle regels van deze leverancier als machine tellen'} onClick={() => f.wijzig('site_leveranciers', x.id, { machines: !x.machines })}>{lev.get(x.leverancier_id)?.naam || 'Leverancier'}</button>
          ))}
          {s && andere.length > 0 && (
            <select className="t-veld" style={{ maxWidth: 300, height: 32 }} value="" aria-label="Eén losse regel als machine tellen" onChange={(e) => { if (e.target.value) f.wijzig('bestelregels', e.target.value, { machine: true }); }}>
              <option value="">+ Eén losse regel als machine…</option>
              {andere.map((r) => <option key={r.id} value={r.id}>{r.wat} · {lev.get(sl.get(r.site_leverancier_id)?.leverancier_id)?.naam || ''}</option>)}
            </select>
          )}
        </div>
        {/* Uitgezette regels blijven hier staan, zodat je ze kan terugzetten. */}
        {uit.length > 0 && <div className="pf-rij pf-klein" style={{ gap: 8, marginBottom: 8 }}><span className="pf-stil">Uitgezet (telt niet als machine):</span>
          {uit.map((r) => <span key={r.id}>{r.wat}{s && <> · <button className="pf-link" onClick={() => f.wijzig('bestelregels', r.id, { machine: null })}>terugzetten</button></>}</span>)}
        </div>}
        {!soorten.length
          ? <div className="pf-leeg">Nog geen machines. Duid hierboven de machineleverancier aan; al zijn bestelregels komen dan hier te staan.</div>
          : <p className="pf-stil" style={{ margin: '0 0 8px' }}>{s ? (start ? 'Klik nu de laatste dag in dezelfde rij (of dezelfde dag opnieuw voor één dag). Esc of een andere rij begint opnieuw.' : 'Plannen: klik in de rij van een toestel de eerste dag, dan de laatste. Klik een blokje om het aan een taak te hangen of weg te halen.') : 'Per toestel wie het wanneer heeft.'}</p>}

        {blok && (
          <div className="pf-mach-keuze" role="group" aria-label="Gekozen blokje">
            <b>{blok.m.soort}{blok.m.nummer ? ` ${blok.m.nummer}` : ''}</b><span className="pf-stil">{periode(blok)}{blok.m.dag == null ? ' (volgt de dagen van de taak)' : ''}</span>
            <label className="pf-mach-veld"><span className="t-label">Taak</span>
              <Keuze waarde={blok.m.taak_id} opties={taakOpties} uit={!s} leeg="Geen taak" label="Taak van dit blokje" placeholder="Kies een taak" style={{ width: '100%' }} onChange={(v) => f.wijzig('taak_machines', blok.m.id, { taak_id: v || null })} /></label>
            <label className="pf-mach-veld"><span className="t-label">Voor wie (vrij)</span>
              <input className="t-veld" defaultValue={blok.m.label || ''} key={blok.m.id} disabled={!s} placeholder="bv. Gigant" onBlur={(e) => { const v = e.target.value.trim() || null; if (v !== (blok.m.label || null)) f.wijzig('taak_machines', blok.m.id, { label: v }); }} /></label>
            {blok.t && naar && <button className="t-knop klein" onClick={() => naar('planning', { taak: blok.t.id })}>Open de taak</button>}
            {s && <button className="t-knop klein gevaar" onClick={async () => { await f.wis('taak_machines', blok.m.id); setGekozen(null); }}>Weghalen</button>}
            <button className="t-knop klein" onClick={() => setGekozen(null)}>Sluiten</button>
          </div>
        )}

        {soorten.length > 0 && (
          <div className="pf-mach-scroll" onKeyDown={(e) => { if (e.key === 'Escape') setStart(null); }}>
            <table className="pf-mach">
              <thead><tr><th className="vast">Toestel</th>{dagen.map((d) => <th key={d.k} className={d.datum && isWeekend(d.datum) ? 'weekend' : ''}>{d.datum ? datumTekst(d.datum) : dagNaam(f.plan, d.anker, d.dag)}</th>)}</tr></thead>
              <tbody>
                {soorten.map((so) => [
                  <tr key={`k-${so.sleutel}`} className="soort">
                    <th className="vast"><b>{so.naam}</b><small>{so.totaal} st.{so.regels.map((x) => `${x.lev?.naam ? ` · ${x.lev.naam}` : ''}${x.levering ? ` vanaf ${momentKort(f.plan, x.levering)}` : ''}`).filter((v, i, a) => a.indexOf(v) === i).join('')}{so.weg ? ' · niet meer in een bestelling' : ''}</small></th>
                    {dagen.map((d) => { const b = beschikbaarOp(so, d.rang); const v = b - gebruiktOp(so, d.rang); return <td key={d.k}>{b > 0 || v < 0 ? <span className={`pf-mach-pil ${v < 0 ? 'fout' : v === 0 ? 'krap' : 'ok'}`}>{v < 0 ? `${-v} te kort` : `${v} vrij`}</span> : null}</td>; })}
                  </tr>,
                  ...so.nummers.map((n, idx) => (
                    <tr key={`${so.sleutel}-${n}`}>
                      <th className="vast nr">{n}</th>
                      {dagen.map((d, i) => {
                        const cel = cellen.get(`${so.sleutel}|${n}|${d.rang}`) || [];
                        const weg = beschikbaarOp(so, d.rang) < idx + 1; // dit toestel is die dag (nog) niet op de site
                        const begin = start && start.soort === so.sleutel && start.nummer === n && start.i === i;
                        if (!cel.length) return <td key={d.k} className={`${weg ? 'weg' : ''} ${begin ? 'begin' : ''}`}>{s && <button className="pf-mach-leeg" aria-label={`${so.naam} ${n} plannen op ${d.datum ? datumTekst(d.datum) : dagNaam(f.plan, d.anker, d.dag)}`} onClick={() => klik(so, n, i)} />}</td>;
                        return <td key={d.k} className={cel.length > 1 ? 'bots' : ''}>{cel.map((x) => { const eerste = !(cellen.get(`${so.sleutel}|${n}|${d.rang - 1}`) || []).includes(x); return <button key={x.m.id} className={`pf-mach-blok ${gekozen === x.m.id ? 'aan' : ''}`} style={{ background: kleur(x) }} title={`${tekst(x)}${x.t ? ` · ${x.t.titel}` : ' · nog geen taak'} · ${periode(x)}`} onClick={() => { setStart(null); setGekozen(x.m.id); }}>{eerste ? tekst(x) : ' '}</button>; })}</td>;
                      })}
                    </tr>
                  )),
                ])}
              </tbody>
            </table>
          </div>
        )}
        {zonderNummer.length > 0 && <div className="pf-rij pf-klein" style={{ gap: 8, marginTop: 8 }}><span className="pf-stil">Zonder volgnummer:</span>{zonderNummer.map((x) => <button key={x.m.id} className="pf-link" onClick={() => setGekozen(x.m.id)}>{x.m.soort} · {tekst(x)}</button>)}</div>}
      </section>
    </div>
  );
}
