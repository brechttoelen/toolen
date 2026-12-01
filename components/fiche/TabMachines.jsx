'use client';

// Machines van de site: één lijst van alle toestellen (per soort, met volgnummer) tegenover de dagen.
// Klik een eerste en een laatste dag in de rij van een toestel om het te plannen; klik daarna het blokje
// om het aan een taak te hangen. Machines die je in een taak zelf toevoegt, staan hier ook.
import { useEffect, useMemo, useRef, useState } from 'react';
import { machineSoorten, toewijzingen, isMachineRegel, machineNamen, beschikbaarOp, opSite, soortSleutel, dagRang, toestellen } from './machines';
import { momentKort, momentNaam, zetMoment, regelsVan } from './bestelling';
import { datumTekst, wedstrijd, dagLijst, dagNaam, isWeekend, canoniek, isoDag } from './dagen';
import { bevestig } from '../maps/dialoog';
import { Keuze, DagKiezer } from './gedeeld';

const KLEUREN = ['#185FA5', '#1D9E75', '#B04BC9', '#BA7517', '#D85A30', '#4B3FA8', '#2F6B2A', '#A32D2D', '#22A3C0', '#8A6A4B'];
const GRIJS = '#5F6B7A';

export default function TabMachines({ f, naar }) {
  const s = f.schrijven;
  const [start, setStart] = useState(null);   // { soort, nummer, i }: eerste klik in een rij
  const [gekozen, setGekozen] = useState(null); // id van het gekozen blokje
  const [soortOpen, setSoortOpen] = useState(null); // sleutel van de soort waarvan je aantal en periode aanpast
  const [nieuw, setNieuw] = useState(null);   // { sl, wat, aantal }: een machine toevoegen aan een bestelling
  const [sleep, setSleep] = useState(null);   // { id, soort: 'schuif'|'begin'|'einde', delta }: een blokje verslepen
  const sleepRef = useRef(null);
  const [zoek, setZoek] = useState('');
  const [instOpen, setInstOpen] = useState(false);
  const soorten = useMemo(() => machineSoorten(f), [f.d, f.items, f.elementen, f.plan]); // eslint-disable-line react-hooks/exhaustive-deps
  const echt = useMemo(() => toewijzingen(f), [f.d, f.plan]); // eslint-disable-line react-hooks/exhaustive-deps
  // Tijdens het slepen: het blokje staat al op zijn nieuwe plaats, bewaard wordt pas bij het loslaten.
  const verschoven = (x, sl0) => {
    const n0 = Math.max(1, Number(x.m.dagen) || 1);
    const start0 = sl0.soort === 'einde' ? 0 : sl0.soort === 'begin' ? Math.min(sl0.delta, n0 - 1) : sl0.delta;
    const n = sl0.soort === 'schuif' ? n0 : sl0.soort === 'begin' ? n0 - start0 : Math.max(1, n0 + sl0.delta);
    return { start0, n };
  };
  const alle = useMemo(() => (!sleep ? echt : echt.map((x) => {
    if (x.m.id !== sleep.id || x.m.dag == null) return x;
    const { start0, n } = verschoven(x, sleep); const r0 = dagRang(f.plan, x.m.anker || 'start', x.m.dag) + start0;
    return { ...x, dagen: Array.from({ length: n }, (_, i) => ({ rang: r0 + i, anker: x.m.anker || 'start', dag: Number(x.m.dag) + start0 + i, van: null, tot: null, eigen: true })) };
  })), [echt, sleep]); // eslint-disable-line react-hooks/exhaustive-deps
  // Slepen: het midden van een blokje verschuift het, de eerste of laatste dag maakt het korter of langer.
  useEffect(() => {
    const beweeg = (e) => { const d = sleepRef.current; if (!d) return; const delta = Math.round((e.clientX - d.x0) / d.breedte); if (delta !== d.delta) { d.delta = delta; setSleep({ id: d.id, soort: d.soort, delta }); } };
    const los = async () => {
      const d = sleepRef.current; if (!d) return; sleepRef.current = null; setSleep(null);
      if (!d.delta) { setStart(null); setGekozen(d.id); return; }
      const x = echt.find((y) => y.m.id === d.id); if (!x) return;
      const { start0, n } = verschoven(x, d);
      const c = canoniek(f.plan, x.m.anker || 'start', Number(x.m.dag) + start0);
      await f.wijzig('taak_machines', d.id, { anker: c.anker, dag: c.dag, dagen: n });
      setGekozen(d.id);
    };
    window.addEventListener('pointermove', beweeg); window.addEventListener('pointerup', los);
    return () => { window.removeEventListener('pointermove', beweeg); window.removeEventListener('pointerup', los); };
  }, [echt, f]); // eslint-disable-line react-hooks/exhaustive-deps
  const pakBlok = (e, x, eerste, laatste) => {
    if (!s || x.m.dag == null || e.button !== 0) return;
    const r = e.currentTarget.getBoundingClientRect(); const cel = e.currentTarget.parentElement.getBoundingClientRect().width || r.width;
    const soort = eerste && e.clientX - r.left < 9 ? 'begin' : laatste && r.right - e.clientX < 9 ? 'einde' : 'schuif';
    sleepRef.current = { id: x.m.id, soort, x0: e.clientX, breedte: cel, delta: 0 };
    e.preventDefault();
  };
  const cat = machineNamen(f);
  const lev = new Map((f.d.leveranciers || []).map((l) => [l.id, l])); const sl = new Map((f.d.site_leveranciers || []).map((x) => [x.id, x]));
  const regels = f.d.bestelregels || [];
  const uit = regels.filter((r) => r.machine === false);
  const mLev = (f.d.site_leveranciers || []).filter((x) => x.machines).sort((a, b) => (lev.get(a.leverancier_id)?.naam || '').localeCompare(lev.get(b.leverancier_id)?.naam || '', 'nl'));
  const andere = regels.filter((r) => r.machine == null && !isMachineRegel(f, r, cat)).sort((a, b) => String(a.wat).localeCompare(String(b.wat), 'nl'));

  // Kolommen: elke dag van de eerste levering of het eerste blokje tot de laatste ophaling, minstens de wedstrijd.
  const dagen = useMemo(() => {
    const gebruikt = [];
    for (const so of soorten) for (const x of so.regels) { if (x.levering) gebruikt.push(x.levering); if (x.ophaling) gebruikt.push(x.ophaling); }
    for (const x of alle) for (const d of x.dagen) gebruikt.push({ anker: d.anker, dag: d.dag });
    if (wedstrijd(f.plan)) { gebruikt.push({ anker: 'start', dag: -7 }, { anker: 'einde', dag: 2 }); }
    return dagLijst(f.plan, gebruikt).map((d) => ({ ...d, rang: dagRang(f.plan, d.anker, d.dag) }));
  }, [soorten, alle, f.plan]);
  const kleurVan = useMemo(() => { const m = new Map(); for (const x of alle) { const k = x.bij?.id || x.m.label || ''; if (k && !m.has(k)) m.set(k, KLEUREN[m.size % KLEUREN.length]); } return m; }, [alle]);
  const kleur = (x) => kleurVan.get(x.bij?.id || x.m.label || '') || GRIJS;
  const tekst = (x) => x.wie || x.bij?.titel || x.m.label || 'gepland';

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
  // Alles uit de planning: taken, en de regels van leveranciers (levering, ophaling, opbouw, afbraak).
  const taakOpties = [
    ...(f.d.taken || []).filter((t) => !t.voorbereiding).map((t) => ({ id: `t:${t.id}`, naam: t.titel, sub: lev.get(t.wie_leverancier_id)?.naam || t.wie_tekst || '', groep: 'Taken' })).sort((a, b) => a.naam.localeCompare(b.naam, 'nl')),
    ...(f.d.leveringen || []).map((l) => { const n = lev.get(sl.get(l.site_leverancier_id)?.leverancier_id)?.naam || ''; return { id: `l:${l.id}`, naam: l.naam || `${momentNaam(l)}${n ? ` · ${n}` : ''}`, sub: momentKort(f.plan, l), groep: 'Leveringen, opbouw en afbraak' }; }).sort((a, b) => a.naam.localeCompare(b.naam, 'nl')),
  ];
  const periode = (x) => { const d = x.dagen; if (!d.length) return 'nog geen dag'; const a = d.reduce((p, q) => (q.rang < p.rang ? q : p)); const b = d.reduce((p, q) => (q.rang > p.rang ? q : p)); return a.rang === b.rang ? dagNaam(f.plan, a.anker, a.dag) : `${dagNaam(f.plan, a.anker, a.dag)} t/m ${dagNaam(f.plan, b.anker, b.dag)}`; };
  const lijst = toestellen(soorten);
  const vandaag = isoDag(new Date());
  const zonderNummer = alle.filter((x) => !x.m.nummer);

  return (
    <div className="pf-romp">
      <section className="pf-kaart">
        <div className="pf-kaartkop"><h2>Machines</h2><span className="pf-stil">{lijst.length} toestellen · {soorten.length} soorten</span>
          <span className="pf-vul" />
          {soorten.length > 6 && <input className="t-veld" style={{ width: 200, height: 34 }} type="search" value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoek machine" aria-label="Zoek machine" />}
          {s && mLev.length > 0 && <button className="t-knop klein hoofd" onClick={() => { setNieuw({ sl: mLev[0].id, wat: '', aantal: '1' }); setSoortOpen(null); setGekozen(null); }}>+ Machine</button>}
          {s && <button className={`t-knop klein ${instOpen || !soorten.length ? 'aan' : ''}`} aria-expanded={instOpen || !soorten.length} onClick={() => setInstOpen((x) => !x)}>Leveranciers{uit.length ? ` · ${uit.length} uitgezet` : ''}</button>}
        </div>
        {(instOpen || !soorten.length) && (
          <div className="pf-mach-inst">
            <div className="pf-rij" style={{ gap: 6 }}><span className="pf-stil">Alle regels van deze leveranciers zijn machines:</span>
              {(f.d.site_leveranciers || []).filter((x) => x.machines || (s && regels.some((r) => r.site_leverancier_id === x.id))).sort((a, b) => (lev.get(a.leverancier_id)?.naam || '').localeCompare(lev.get(b.leverancier_id)?.naam || '', 'nl')).map((x) => (
                <button key={x.id} className={`t-knop klein ${x.machines ? 'aan' : ''}`} aria-pressed={!!x.machines} disabled={!s} onClick={() => f.wijzig('site_leveranciers', x.id, { machines: !x.machines })}>{lev.get(x.leverancier_id)?.naam || 'Leverancier'}</button>
              ))}
            </div>
            {s && andere.length > 0 && (
              <select className="t-veld" style={{ maxWidth: 340, height: 34 }} value="" aria-label="Eén losse regel als machine tellen" onChange={(e) => { if (e.target.value) f.wijzig('bestelregels', e.target.value, { machine: true }); }}>
                <option value="">+ Eén losse regel van een andere leverancier…</option>
                {andere.map((r) => <option key={r.id} value={r.id}>{r.wat} · {lev.get(sl.get(r.site_leverancier_id)?.leverancier_id)?.naam || ''}</option>)}
              </select>
            )}
            {uit.length > 0 && <div className="pf-rij pf-klein" style={{ gap: 8 }}><span className="pf-stil">Uitgezet:</span>
              {uit.map((r) => <span key={r.id}>{r.wat}{s && <> · <button className="pf-link" onClick={() => f.wijzig('bestelregels', r.id, { machine: null })}>terugzetten</button></>}</span>)}
            </div>}
          </div>
        )}
        {nieuw && (
          <div className="pf-mach-keuze" role="group" aria-label="Machine toevoegen aan een bestelling">
            <label className="pf-mach-veld"><span className="t-label">Leverancier</span><select className="t-veld" value={nieuw.sl} onChange={(e) => setNieuw({ ...nieuw, sl: e.target.value })}>{mLev.map((x) => <option key={x.id} value={x.id}>{lev.get(x.leverancier_id)?.naam}</option>)}</select></label>
            <label className="pf-mach-veld"><span className="t-label">Machine</span><input className="t-veld" value={nieuw.wat} placeholder="bv. Gator diesel met trekhaak" onChange={(e) => setNieuw({ ...nieuw, wat: e.target.value })} /></label>
            <label className="pf-mach-veld" style={{ minWidth: 90, flex: '0 0 90px' }}><span className="t-label">Aantal</span><input className="t-veld" inputMode="numeric" value={nieuw.aantal} onChange={(e) => setNieuw({ ...nieuw, aantal: e.target.value })} /></label>
            <button className="t-knop klein hoofd" disabled={!nieuw.wat.trim()} onClick={async () => { const x = sl.get(nieuw.sl); if (!x) return; await f.voegToe('bestelregels', { site_leverancier_id: x.id, wat: nieuw.wat.trim(), aantal: Math.max(1, Math.round(Number(nieuw.aantal) || 1)), eenheid: 'st', volgorde: regelsVan(f, x.id).length }); setSoortOpen(soortSleutel(nieuw.wat)); setNieuw(null); }}>Toevoegen</button>
            <button className="t-knop klein" onClick={() => setNieuw(null)}>Annuleren</button>
          </div>
        )}
        {soortOpen && (() => {
          const so = soorten.find((x) => x.sleutel === soortOpen); if (!so) return null;
          return (
            <div className="pf-mach-keuze" role="group" aria-label={`Aantal en periode van ${so.naam}`} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
              <div className="pf-rij"><b style={{ flex: 1 }}>{so.naam}</b><span className="pf-stil pf-klein">De bestelling en de leverfiche volgen.</span><button className="t-knop klein" onClick={() => setSoortOpen(null)}>Sluiten</button></div>
              {so.regels.filter((x) => x.r.id).map((x) => {
                const nrs = so.eenheden.filter((e) => e.regel === x).map((e) => e.nummer);
                return (
                  <div key={x.r.id} className="pf-rij" style={{ gap: 10, alignItems: 'flex-end' }}>
                    <label className="pf-mach-veld" style={{ minWidth: 80, flex: '0 0 80px' }}><span className="t-label">Aantal</span><input className="t-veld" inputMode="numeric" defaultValue={x.r.aantal == null ? '' : String(Math.round(Number(x.r.aantal)))} key={`${x.r.id}-${x.r.aantal}`} placeholder="1" onBlur={(e) => { const v = e.target.value.trim() === '' ? null : Math.max(0, Math.round(Number(e.target.value) || 0)); if (v !== (x.r.aantal == null ? null : Math.round(Number(x.r.aantal)))) f.wijzig('bestelregels', x.r.id, { aantal: v }); }} /></label>
                    <label className="pf-mach-veld" style={{ minWidth: 170, flex: '0 0 170px' }}><span className="t-label">Op de site vanaf</span><DagKiezer plan={f.plan} leeg anker={x.levering?.anker} dag={x.levering?.dag} metLabel={false} label={`Levering ${so.naam}`} onChange={(v) => zetMoment(f, x.sl, [x.r], 'levering', v ? { ...v, uur_van: x.levering?.uur_van, uur_tot: x.levering?.uur_tot } : null)} /></label>
                    <label className="pf-mach-veld" style={{ minWidth: 170, flex: '0 0 170px' }}><span className="t-label">Tot en met</span><DagKiezer plan={f.plan} leeg anker={x.ophaling?.anker} dag={x.ophaling?.dag} metLabel={false} label={`Ophaling ${so.naam}`} onChange={(v) => zetMoment(f, x.sl, [x.r], 'ophaling', v ? { ...v, uur_van: x.ophaling?.uur_van, uur_tot: x.ophaling?.uur_tot } : null)} /></label>
                    <span className="pf-stil pf-klein" style={{ flex: 1, alignSelf: 'center' }}>{x.lev?.naam}{nrs.length ? ` · ${nrs.length === 1 ? nrs[0] : `${nrs[0]}–${nrs[nrs.length - 1]}`}` : ''}</span>
                    {naar && <button className="pf-link" onClick={() => naar('leveranciers', { lev: x.sl.id })}>Bestelling</button>}
                    <button className="pf-link" onClick={() => f.wijzig('bestelregels', x.r.id, { machine: false })}>Geen machine</button>
                    <button className="pf-link" style={{ color: '#B4123A' }} onClick={async () => { if (await bevestig(`${so.naam} (${x.aantal} st.) uit de bestelling van ${x.lev?.naam || 'de leverancier'} halen?`, { ok: 'Weghalen', gevaar: true })) f.wis('bestelregels', x.r.id); }}>Wissen</button>
                  </div>
                );
              })}
              {(() => { const basis = so.regels.find((x) => x.r.id); return basis ? <div className="pf-rij"><button className="t-knop klein" title="Een extra toestel van dezelfde soort, met zijn eigen huurperiode" onClick={() => f.voegToe('bestelregels', { site_leverancier_id: basis.sl.id, wat: basis.r.wat, aantal: 1, eenheid: basis.r.eenheid || 'st', machine: basis.r.machine ?? null, volgorde: regelsVan(f, basis.sl.id).length })}>+ Zelfde machine, andere periode</button></div> : null; })()}
            </div>
          );
        })()}
        {!soorten.length && <div className="pf-leeg">Nog geen machines. Duid hierboven de machineleverancier aan.</div>}
        {start && <p className="pf-mach-hint" role="status">Klik nu de laatste dag in dezelfde rij.</p>}

        {blok && (
          <div className="pf-mach-keuze" role="group" aria-label="Gekozen blokje">
            <b>{blok.m.soort}{blok.m.nummer ? ` ${blok.m.nummer}` : ''}</b><span className="pf-stil">{periode(blok)}{blok.m.dag == null ? ' (volgt de dagen van de planning)' : ''}</span>
            <label className="pf-mach-veld"><span className="t-label">Hoort bij (uit de planning)</span>
              <Keuze waarde={blok.m.taak_id ? `t:${blok.m.taak_id}` : blok.m.levering_id ? `l:${blok.m.levering_id}` : null} opties={taakOpties} uit={!s} leeg="Nergens aan gekoppeld" label="Regel uit de planning" placeholder="Kies een taak, levering of opbouw" style={{ width: '100%' }}
                onChange={(v) => f.wijzig('taak_machines', blok.m.id, !v ? { taak_id: null, levering_id: null } : v.startsWith('t:') ? { taak_id: v.slice(2), levering_id: null } : { taak_id: null, levering_id: v.slice(2) })} /></label>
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
              <thead><tr><th className="vast">Toestel</th>{dagen.map((d) => <th key={d.k} className={`${d.datum && isWeekend(d.datum) ? 'weekend' : ''} ${d.datum && isoDag(d.datum) === vandaag ? 'vandaag' : ''}`}>{d.datum ? datumTekst(d.datum) : dagNaam(f.plan, d.anker, d.dag)}</th>)}</tr></thead>
              <tbody>
                {soorten.filter((so) => !zoek.trim() || so.naam.toLowerCase().includes(zoek.trim().toLowerCase())).map((so) => [
                  <tr key={`k-${so.sleutel}`} className="soort">
                    <th className="vast">{s && so.regels.some((x) => x.r.id) ? <button className="pf-link" style={{ fontWeight: 700 }} aria-expanded={soortOpen === so.sleutel} title="Aantal en huurperiode aanpassen (de bestelling volgt)" onClick={() => { setSoortOpen(soortOpen === so.sleutel ? null : so.sleutel); setGekozen(null); }}>{so.naam}</button> : <b>{so.naam}</b>}<small>{so.totaal} st.{[...new Set(so.regels.map((x) => x.lev?.naam).filter(Boolean))].map((n) => ` · ${n}`).join('')}{so.regels.length > 1 ? ` · ${so.regels.length} periodes` : ''}{so.weg ? ' · niet meer in een bestelling' : ''}</small></th>
                    {dagen.map((d) => { const b = beschikbaarOp(so, d.rang); const v = b - gebruiktOp(so, d.rang); return <td key={d.k}>{b > 0 || v < 0 ? <span className={`pf-mach-pil ${v < 0 ? 'fout' : v === 0 ? 'krap' : 'ok'}`}>{v < 0 ? `${-v} te kort` : `${v} vrij`}</span> : null}</td>; })}
                  </tr>,
                  ...so.nummers.map((n, idx) => (
                    <tr key={`${so.sleutel}-${n}`}>
                      <th className="vast nr">{n}{(() => { const e = so.eenheden[idx]; const l = e?.regel?.levering; const o = e?.regel?.ophaling; return l || o ? <small>{l ? dagNaam(f.plan, l.anker, l.dag) : '…'} – {o ? dagNaam(f.plan, o.anker, o.dag) : '…'}</small> : e?.extra ? <small>niet in een bestelling</small> : null; })()}</th>
                      {dagen.map((d, i) => {
                        const cel = cellen.get(`${so.sleutel}|${n}|${d.rang}`) || [];
                        const weg = !opSite(so.eenheden[idx], d.rang); // dit toestel is die dag (nog) niet op de site
                        const begin = start && start.soort === so.sleutel && start.nummer === n && start.i === i;
                        if (!cel.length) return <td key={d.k} className={`${weg ? 'weg' : ''} ${begin ? 'begin' : ''}`}>{s && <button className="pf-mach-leeg" aria-label={`${so.naam} ${n} plannen op ${d.datum ? datumTekst(d.datum) : dagNaam(f.plan, d.anker, d.dag)}`} onClick={() => klik(so, n, i)} />}</td>;
                        return <td key={d.k} className={cel.length > 1 ? 'bots' : ''}>{cel.map((x) => {
                          const eerste = !(cellen.get(`${so.sleutel}|${n}|${d.rang - 1}`) || []).includes(x); const laatste = !(cellen.get(`${so.sleutel}|${n}|${d.rang + 1}`) || []).includes(x);
                          const sleepbaar = s && x.m.dag != null;
                          return <button key={x.m.id} className={`pf-mach-blok ${gekozen === x.m.id ? 'aan' : ''} ${sleepbaar ? 'sleep' : ''} ${eerste ? 'eerste' : ''} ${laatste ? 'laatste' : ''}`} style={{ background: kleur(x) }}
                            title={`${tekst(x)}${x.bij ? ` · ${x.bij.titel}` : ' · nog nergens aan gekoppeld'} · ${periode(x)}${sleepbaar ? ' · sleep om te verschuiven, de rand om korter of langer te maken' : x.m.dag == null ? ' · volgt de dagen van de taak' : ''}`}
                            onPointerDown={(e) => pakBlok(e, x, eerste, laatste)} onClick={() => { if (!sleepbaar) { setStart(null); setGekozen(x.m.id); } }}
                            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setStart(null); setGekozen(x.m.id); } }}>{eerste ? tekst(x) : ' '}</button>;
                        })}</td>;
                      })}
                    </tr>
                  )),
                ])}
              </tbody>
            </table>
          </div>
        )}
        {s && soorten.length > 0 && <p className="pf-mach-hint">Klik twee dagen om te plannen · sleep een blokje of zijn rand · klik een blokje om te koppelen · klik een naam voor aantal en periode</p>}
        {zonderNummer.length > 0 && <div className="pf-rij pf-klein" style={{ gap: 8, marginTop: 8 }}><span className="pf-stil">Zonder volgnummer:</span>{zonderNummer.map((x) => <button key={x.m.id} className="pf-link" onClick={() => setGekozen(x.m.id)}>{x.m.soort} · {tekst(x)}</button>)}</div>}
      </section>
    </div>
  );
}
