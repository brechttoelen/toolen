'use client';

// Machines van de site: welke er zijn (uit de bestellingen), en per soort wie welk toestel wanneer heeft.
// Toewijzen doe je in de taak zelf (blok Machines); hier zie je het overzicht en wat er vrij is.
import { useMemo, useState } from 'react';
import { machineSoorten, toewijzingen, soortRooster, isMachineRegel, machineNamen, beschikbaarOp } from './machines';
import { momentKort } from './bestelling';
import { datumTekst, wedstrijd, dagNaam } from './dagen';

const KLEUREN = ['#185FA5', '#1D9E75', '#B04BC9', '#BA7517', '#D85A30', '#4B3FA8', '#2F6B2A', '#A32D2D', '#22A3C0', '#8A6A4B'];

export default function TabMachines({ f, naar }) {
  const s = f.schrijven;
  const [enkelBotsing, setEnkelBotsing] = useState(false);
  const soorten = useMemo(() => machineSoorten(f), [f.d, f.items, f.elementen, f.plan]); // eslint-disable-line react-hooks/exhaustive-deps
  const alle = useMemo(() => toewijzingen(f), [f.d, f.plan]); // eslint-disable-line react-hooks/exhaustive-deps
  const metDatum = !!wedstrijd(f.plan);
  // Elke taak een vaste kleur, zodat je ze over de soorten heen herkent.
  const kleurVan = useMemo(() => { const m = new Map(); for (const x of alle) if (!m.has(x.t.id)) m.set(x.t.id, KLEUREN[m.size % KLEUREN.length]); return m; }, [alle]);
  // Regels uit een bestelling die nog niet als machine tellen: zelf aan te duiden.
  const cat = machineNamen(f);
  const lev = new Map((f.d.leveranciers || []).map((l) => [l.id, l])); const sl = new Map((f.d.site_leveranciers || []).map((x) => [x.id, x]));
  const andere = (f.d.bestelregels || []).filter((r) => !isMachineRegel(f, r, cat)).sort((a, b) => String(a.wat).localeCompare(String(b.wat), 'nl'));
  const dagTekst = (rang, p) => (metDatum ? datumTekst(new Date(rang * 864e5 + 432e5)) : dagNaam(f.plan, p?.anker, p?.dag));

  const roosters = soorten.map((so) => ({ so, r: soortRooster(f, so, alle) }));
  const botst = (x) => [...x.r.perDag.values()].some((p) => p.vrij < 0) || [...x.r.perNummer].some(([k, m]) => k && [...m.values()].some((c) => c.length > 1));
  const getoond = enkelBotsing ? roosters.filter(botst) : roosters;
  const nBots = roosters.filter(botst).length;

  return (
    <div className="pf-romp">
      <section className="pf-kaart">
        <div className="pf-kaartkop"><h2>Machines op deze site</h2>
          <span className="pf-vul" />
          {nBots > 0 && <button className={`t-knop klein ${enkelBotsing ? 'aan' : ''}`} aria-pressed={enkelBotsing} onClick={() => setEnkelBotsing((x) => !x)}>Enkel botsingen ({nBots})</button>}
        </div>
        <p className="pf-stil" style={{ margin: '0 0 10px' }}>De lijst komt uit de bestellingen: elke regel uit de categorie Machines telt mee, van haar levering tot haar ophaling. Toewijzen doe je in een taak, in het blok Machines.</p>
        {/* Machineleverancier: al zijn regels tellen als machine, ook met eigen namen. */}
        {(f.d.site_leveranciers || []).length > 0 && (
          <div className="pf-rij" style={{ gap: 6, marginBottom: 8 }}><span className="pf-stil">Machineleveranciers</span>
            {(f.d.site_leveranciers || []).filter((x) => x.machines || (s && (f.d.bestelregels || []).some((r) => r.site_leverancier_id === x.id))).sort((a, b) => (lev.get(a.leverancier_id)?.naam || '').localeCompare(lev.get(b.leverancier_id)?.naam || '', 'nl')).map((x) => (
              <button key={x.id} className={`t-knop klein ${x.machines ? 'aan' : ''}`} aria-pressed={!!x.machines} disabled={!s} title={x.machines ? 'Alle regels van deze leverancier tellen als machine. Klik om dat uit te zetten.' : 'Alle regels van deze leverancier als machine tellen'} onClick={() => f.wijzig('site_leveranciers', x.id, { machines: !x.machines })}>{lev.get(x.leverancier_id)?.naam || 'Leverancier'}</button>
            ))}
          </div>
        )}
        {s && andere.length > 0 && (
          <label className="pf-rij" style={{ gap: 8 }}><span className="pf-stil">Eén losse regel van een andere leverancier:</span>
            <select className="t-veld" style={{ maxWidth: 380 }} value="" aria-label="Een regel uit een bestelling als machine tellen" onChange={(e) => { if (e.target.value) f.wijzig('bestelregels', e.target.value, { machine: true }); }}>
              <option value="">Kies een regel uit een bestelling…</option>
              {andere.map((r) => <option key={r.id} value={r.id}>{r.wat} · {lev.get(sl.get(r.site_leverancier_id)?.leverancier_id)?.naam || ''}</option>)}
            </select>
          </label>
        )}
        {!soorten.length && <div className="pf-leeg">Nog geen machines. Zet ze in de bestelling van een leverancier (tab Leveranciers); wat in de bibliotheek onder Machines staat, verschijnt hier vanzelf.</div>}
      </section>

      {getoond.map(({ so, r }) => {
        const nummers = [...so.nummers, ...(r.perNummer.has('') ? [''] : [])];
        // Kolommen: met een wedstrijddag elke dag van de eerste tot de laatste toewijzing, anders enkel de gebruikte dagen.
        const dagen = metDatum && r.dagen.length ? Array.from({ length: Math.min(60, r.dagen[r.dagen.length - 1] - r.dagen[0] + 1) }, (_, i) => r.dagen[0] + i) : r.dagen;
        return (
          <section key={so.sleutel} className="pf-kaart">
            <div className="pf-kaartkop"><h2>{so.naam}</h2><span className="pf-stil">{so.totaal} op de site</span></div>
            {so.weg && <div className="t-melding let-op">Deze machine staat niet meer in een bestelling, maar hangt nog aan een taak.</div>}
            {so.regels.map((x) => (
              <div key={x.r.id || `${x.sl.id}-${x.r.wat}`} className="pf-rij pf-klein" style={{ gap: 8 }}>
                <b>{x.aantal} ×</b>
                {naar ? <button className="pf-link" onClick={() => naar('leveranciers', { lev: x.sl.id })}>{x.lev?.naam || 'Leverancier'}</button> : <span>{x.lev?.naam}</span>}
                <span className="pf-stil">{x.levering ? `vanaf ${momentKort(f.plan, x.levering)}` : 'nog geen levering ingesteld'}{x.ophaling ? ` tot ${momentKort(f.plan, x.ophaling)}` : ''}</span>
                {s && x.r.id && (x.r.machine === true || x.sl.machines) && <button className="pf-link" onClick={() => f.wijzig('bestelregels', x.r.id, { machine: x.sl.machines ? false : null })}>niet als machine</button>}
              </div>
            ))}
            {!dagen.length
              ? <div className="pf-leeg">Nog aan geen enkele taak gekoppeld.</div>
              : (
                <div className="pf-mach-scroll">
                  <table className="pf-mach">
                    <thead><tr><th className="vast">Toestel</th>{dagen.map((d) => <th key={d}>{dagTekst(d, r.perDag.get(d))}</th>)}</tr></thead>
                    <tbody>
                      {nummers.map((n) => (
                        <tr key={n || 'geen'}>
                          <th className="vast">{n ? `${so.naam.split(' ')[0]} ${n}` : 'Zonder nummer'}</th>
                          {dagen.map((d) => {
                            const cel = r.perNummer.get(n)?.get(d) || [];
                            const dubbel = n && cel.length > 1;
                            return <td key={d} className={dubbel ? 'bots' : ''}>{cel.map((x) => (
                              <button key={x.m.id} className="pf-mach-blok" style={{ background: kleurVan.get(x.t.id) }} title={`${x.t.titel}${x.wie ? ` · ${x.wie}` : ''}`} onClick={() => naar?.('planning', { taak: x.t.id })}>{x.wie || x.t.titel}</button>
                            ))}{dubbel && <small className="pf-let">dubbel</small>}</td>;
                          })}
                        </tr>
                      ))}
                      <tr className="vrij"><th className="vast">Vrij</th>{dagen.map((d) => { const p = r.perDag.get(d); const b = p ? p.beschikbaar : beschikbaarOp(so, d); const v = p ? p.vrij : b; return <td key={d}><span className={`pf-mach-pil ${v < 0 ? 'fout' : v === 0 ? 'krap' : 'ok'}`}>{v < 0 ? `${-v} te kort` : `${v} van ${b}`}</span></td>; })}</tr>
                    </tbody>
                  </table>
                </div>
              )}
            {r.zonderDag.length > 0 && <div className="pf-stil pf-klein">Zonder dag (voorbereiding): {r.zonderDag.map((x) => x.t.titel).join(', ')}</div>}
          </section>
        );
      })}
    </div>
  );
}
