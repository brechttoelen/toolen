'use client';

import { Icoon } from '../maps/iconen';
// Machines van de site: één lijst van alle toestellen (per soort, met volgnummer) tegenover de dagen.
// Het scherm heeft drie vaste delen, zodat je nooit hoeft te scrollen om iets aan te passen:
//   bovenaan de balk (legende, zoeken, knoppen), in het midden de kalender (scrolt binnen zijn kader),
//   onderaan de band waarin je het gekozen blokje of de gekozen machine aanpast.
// Plannen: sleep over de dagen van een toestel (of klik de eerste en de laatste dag). Een blokje versleep je
// naar andere dagen of een ander toestel van dezelfde soort; zijn rand maakt het korter of langer.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useExportVraag } from './exportVraag';
import { machineSoorten, toewijzingen, isMachineRegel, machineNamen, beschikbaarOp, opSite, soortSleutel, dagRang, nummersTeBewaren } from './machines';
import { momentKort, momentCel, momentNaam, zetMoment, regelsVan } from './bestelling';
import { wedstrijd, dagLijst, dagNaam, datumVan, isWeekend, canoniek, isoDag, isoWeek, label as dagLabel } from './dagen';
import { Keuze, DagKiezer } from './gedeeld';
import { bevestig } from '../maps/dialoog';
import { maakXlsx, bewaarBestand } from '../maps/tabelExport';

const KLEUREN = ['#185FA5', '#1D9E75', '#B04BC9', '#BA7517', '#D85A30', '#4B3FA8', '#2F6B2A', '#A32D2D', '#22A3C0', '#8A6A4B', '#C2410C', '#0F766E'];
const GRIJS = '#5F6B7A';
const DAG = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];
const MAAND = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const KOL = 46;   // breedte van een dag
const NAAM = 230; // breedte van de kolom met toestellen

export default function TabMachines({ f, naar }) {
  const s = f.schrijven;
  const [start, setStart] = useState(null);     // { soort, nummer, i }: eerste klik in een rij
  const [gekozen, setGekozen] = useState(null); // id van het gekozen blokje
  const [soortOpen, setSoortOpen] = useState(null);
  const [toestelOpen, setToestelOpen] = useState(null); // { sleutel, nummer }: één volgnummer aanpassen
  const werkRef = useRef(null); const [hoogte, setHoogte] = useState(null);
  const [nieuw, setNieuw] = useState(null);     // { sl, wat, aantal }
  const [sleep, setSleep] = useState(null);     // blokje: { id, soort, delta, nummer } · nieuw: { nieuw: true, sleutel, nummer, i0, i1 }
  const sleepRef = useRef(null);
  const roosterRef = useRef(null);
  const [zoek, setZoek] = useState('');
  const [instOpen, setInstOpen] = useState(false);
  const [enkelBots, setEnkelBots] = useState(false);
  const [focusWie, setFocusWie] = useState(null);

  const soorten = useMemo(() => machineSoorten(f), [f.d, f.items, f.elementen, f.plan]); // eslint-disable-line react-hooks/exhaustive-deps
  const echt = useMemo(() => toewijzingen(f), [f.d, f.plan]); // eslint-disable-line react-hooks/exhaustive-deps
  const cat = machineNamen(f);
  const lev = new Map((f.d.leveranciers || []).map((l) => [l.id, l])); const sl = new Map((f.d.site_leveranciers || []).map((x) => [x.id, x]));
  const regels = f.d.bestelregels || [];
  const uit = regels.filter((r) => r.machine === false);
  const mLev = (f.d.site_leveranciers || []).filter((x) => x.machines).sort((a, b) => (lev.get(a.leverancier_id)?.naam || '').localeCompare(lev.get(b.leverancier_id)?.naam || '', 'nl'));
  const andere = regels.filter((r) => r.machine == null && !isMachineRegel(f, r, cat)).sort((a, b) => String(a.wat).localeCompare(String(b.wat), 'nl'));

  // Volgnummers vastleggen op de bestelregel, zodat ze niet verschuiven als een andere regel wijzigt.
  const bewaardRef = useRef('');
  useEffect(() => {
    if (!s) return;
    const l = nummersTeBewaren(soorten); const k = JSON.stringify(l);
    if (!l.length || bewaardRef.current === k) return;
    bewaardRef.current = k;
    (async () => { for (const x of l) await f.wijzig('bestelregels', x.id, { machine_nummers: x.machine_nummers }); })();
  }, [soorten]); // eslint-disable-line react-hooks/exhaustive-deps

  // Tijdens het slepen staat het blokje al op zijn nieuwe plaats; bewaard wordt pas bij het loslaten.
  const verschoven = (x, d) => {
    const n0 = Math.max(1, Number(x.m.dagen) || 1);
    const start0 = d.soort === 'einde' ? 0 : d.soort === 'begin' ? Math.min(d.delta, n0 - 1) : d.delta;
    const n = d.soort === 'schuif' ? n0 : d.soort === 'begin' ? n0 - start0 : Math.max(1, n0 + d.delta);
    return { start0, n };
  };
  const alle = useMemo(() => (!sleep || sleep.nieuw ? echt : echt.map((x) => {
    if (x.m.id !== sleep.id || x.m.dag == null) return x;
    const { start0, n } = verschoven(x, sleep); const r0 = dagRang(f.plan, x.m.anker || 'start', x.m.dag) + start0;
    return { ...x, m: sleep.nummer && sleep.nummer !== x.m.nummer ? { ...x.m, nummer: sleep.nummer } : x.m,
      dagen: Array.from({ length: n }, (_, i) => ({ rang: r0 + i, anker: x.m.anker || 'start', dag: Number(x.m.dag) + start0 + i, van: null, tot: null, eigen: true })) };
  })), [echt, sleep]); // eslint-disable-line react-hooks/exhaustive-deps

  // Kolommen: elke dag van de eerste levering of het eerste blokje tot de laatste ophaling, minstens rond de wedstrijd.
  const dagen = useMemo(() => {
    const gebruikt = [];
    for (const so of soorten) for (const x of so.regels) { if (x.levering) gebruikt.push(x.levering); if (x.ophaling) gebruikt.push(x.ophaling); }
    for (const x of echt) for (const d of x.dagen) gebruikt.push({ anker: d.anker, dag: d.dag });
    if (wedstrijd(f.plan)) gebruikt.push({ anker: 'start', dag: -7 }, { anker: 'einde', dag: 2 });
    return dagLijst(f.plan, gebruikt).map((d) => ({ ...d, rang: dagRang(f.plan, d.anker, d.dag) }));
  }, [soorten, echt, f.plan]);
  const vandaag = isoDag(new Date());
  // Weken boven de dagen: [{ naam, n }].
  const weken = useMemo(() => {
    const u = [];
    for (const d of dagen) { const k = d.datum ? `Week ${isoWeek(d.datum)} · ${MAAND[d.datum.getMonth()]}` : ''; if (u.length && u[u.length - 1].naam === k) u[u.length - 1].n += 1; else u.push({ naam: k, n: 1 }); }
    return u;
  }, [dagen]);

  // Kleur per uitvoerder (voor wie), zodat je alles van één ploeg herkent, ook over de soorten heen.
  const wieVan = (x) => x.wie || x.bij?.titel || '';
  const kleurVan = useMemo(() => { const m = new Map(); for (const x of echt) { const k = wieVan(x); if (k && !m.has(k)) m.set(k, KLEUREN[m.size % KLEUREN.length]); } return m; }, [echt]); // eslint-disable-line react-hooks/exhaustive-deps
  const kleur = (x) => kleurVan.get(wieVan(x)) || GRIJS;
  const tekst = (x) => wieVan(x) || 'gepland';

  // Per toestel: de blokjes als aaneengesloten stukken [{ x, a, b }] (rang van–tot), en of er twee overlappen.
  const rijen = useMemo(() => {
    const m = new Map();
    for (const x of alle) {
      const r = x.dagen.map((d) => d.rang).sort((a, b) => a - b); if (!r.length) continue;
      const k = `${soortSleutel(x.m.soort)}|${x.m.nummer || ''}`; if (!m.has(k)) m.set(k, { stukken: [], bots: false });
      let a = r[0]; let p = r[0];
      for (let i = 1; i <= r.length; i++) { if (i < r.length && r[i] <= p + 1) { p = r[i]; continue; } m.get(k).stukken.push({ x, a, b: p }); a = r[i]; p = r[i]; }
    }
    for (const v of m.values()) { v.stukken.sort((p, q) => p.a - q.a); let eind = -Infinity; for (const p of v.stukken) { if (p.a <= eind) v.bots = true; eind = Math.max(eind, p.b); } }
    return m;
  }, [alle]);
  const gebruiktOp = (so, rang) => alle.filter((x) => soortSleutel(x.m.soort) === so.sleutel && x.dagen.some((d) => d.rang === rang)).length;
  const botst = (so) => so.nummers.some((n) => rijen.get(`${so.sleutel}|${n}`)?.bots) || dagen.some((d) => beschikbaarOp(so, d.rang) - gebruiktOp(so, d.rang) < 0);
  const nBots = soorten.filter(botst).length;
  const zoekt = (so) => !zoek.trim() || so.naam.toLowerCase().includes(zoek.trim().toLowerCase());
  // Zoeken op een machine toont ook haar accessoires, zoeken op een accessoire toont ook de machine erboven.
  const getoond = soorten.filter((so) => (zoekt(so) || (so.bij && zoekt(soorten.find((x) => x.sleutel === so.bij) || {  naam: '' })) || (so.accessoires || []).some(zoekt)) && (!enkelBots || botst(so)));

  const sluitBand = () => { setGekozen(null); setSoortOpen(null); setNieuw(null); setToestelOpen(null); };
  const kiesBlok = (id) => { setStart(null); setSoortOpen(null); setNieuw(null); setToestelOpen(null); setGekozen(id); };
  // Een blokje maken voor kolom a tot en met b.
  const maak = async (so, nummer, a, b) => {
    const d0 = dagen[Math.min(a, b)]; const c = canoniek(f.plan, d0.anker, d0.dag);
    const n = await f.voegToe('taak_machines', { soort: so.naam, nummer, anker: c.anker, dag: c.dag, dagen: Math.abs(b - a) + 1 });
    if (n?.id) kiesBlok(n.id);
  };
  const klik = (so, nummer, i) => {
    setGekozen(null);
    if (!start || start.soort !== so.sleutel || start.nummer !== nummer) { setStart({ soort: so.sleutel, nummer, i }); return; }
    const a = start.i; setStart(null); maak(so, nummer, a, i);
  };

  // Slepen: een blokje verschuiven (ook naar een ander toestel van dezelfde soort), zijn rand korter of langer,
  // of over lege dagen een nieuw blokje trekken.
  useEffect(() => {
    const beweeg = (e) => {
      const d = sleepRef.current; if (!d) return;
      const delta = Math.round((e.clientX - d.x0) / KOL);
      let nummer = d.nummer;
      if (!d.nieuw && d.soort === 'schuif') { const rij = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-rij]')?.getAttribute('data-rij'); if (rij && rij.startsWith(`${d.sleutel}|`)) nummer = rij.slice(d.sleutel.length + 1); }
      if (delta === d.delta && nummer === d.nummer) return;
      d.delta = delta; d.nummer = nummer;
      setSleep(d.nieuw ? { nieuw: true, sleutel: d.sleutel, nummer: d.nummer, i0: d.i0, i1: Math.max(0, Math.min(dagen.length - 1, d.i0 + delta)) } : { id: d.id, soort: d.soort, delta, nummer });
    };
    const los = async () => {
      const d = sleepRef.current; if (!d) return; sleepRef.current = null; setSleep(null);
      if (d.nieuw) {
        const so = soorten.find((x) => x.sleutel === d.sleutel); if (!so) return;
        if (!d.delta) { klik(so, d.nummer, d.i0); return; }
        setStart(null); await maak(so, d.nummer, d.i0, Math.max(0, Math.min(dagen.length - 1, d.i0 + d.delta))); return;
      }
      const x = echt.find((y) => y.m.id === d.id); if (!x) return;
      if (!d.delta && d.nummer === (x.m.nummer || '')) { kiesBlok(d.id); return; }
      const { start0, n } = verschoven(x, d);
      const c = canoniek(f.plan, x.m.anker || 'start', Number(x.m.dag) + start0);
      await f.wijzig('taak_machines', d.id, { anker: c.anker, dag: c.dag, dagen: n, nummer: d.nummer || x.m.nummer });
      kiesBlok(d.id);
    };
    window.addEventListener('pointermove', beweeg); window.addEventListener('pointerup', los);
    return () => { window.removeEventListener('pointermove', beweeg); window.removeEventListener('pointerup', los); };
  }, [echt, f, soorten, dagen, start]); // eslint-disable-line react-hooks/exhaustive-deps
  const pakBlok = (e, x, so, links, rechts) => {
    if (!s || x.m.dag == null || e.button !== 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    const soort = links && e.clientX - r.left < 9 ? 'begin' : rechts && r.right - e.clientX < 9 ? 'einde' : 'schuif';
    sleepRef.current = { id: x.m.id, soort, x0: e.clientX, delta: 0, sleutel: so.sleutel, nummer: x.m.nummer || '' };
    e.preventDefault();
  };
  const pakLeeg = (e, so, nummer, i) => {
    if (!s || e.button !== 0) return;
    sleepRef.current = { nieuw: true, sleutel: so.sleutel, nummer, i0: i, x0: e.clientX, delta: 0 };
    e.preventDefault();
  };
  // Bij het openen staat de kalender op vandaag (als vandaag erin valt).
  useEffect(() => {
    const i = dagen.findIndex((d) => d.datum && isoDag(d.datum) === vandaag);
    if (i > 3 && roosterRef.current) roosterRef.current.scrollLeft = (i - 3) * KOL;
  }, [dagen.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Het werkblad vult het venster tot onderaan, wat er ook boven staat (kop, meldingen).
  useLayoutEffect(() => {
    const meet = () => { const r = werkRef.current?.getBoundingClientRect(); if (r) setHoogte(Math.max(420, Math.round(window.innerHeight - r.top - 12))); };
    meet(); window.addEventListener('resize', meet);
    return () => window.removeEventListener('resize', meet);
  }, []);
  const blok = gekozen ? echt.find((x) => x.m.id === gekozen) : null;
  // Alles uit de planning: taken, en de regels van leveranciers (levering, ophaling, opbouw, afbraak).
  const planOpties = [
    ...(f.d.taken || []).filter((t) => !t.voorbereiding).map((t) => ({ id: `t:${t.id}`, naam: t.titel, sub: lev.get(t.wie_leverancier_id)?.naam || t.wie_tekst || '', groep: 'Taken' })).sort((a, b) => a.naam.localeCompare(b.naam, 'nl')),
    ...(f.d.leveringen || []).map((l) => { const n = lev.get(sl.get(l.site_leverancier_id)?.leverancier_id)?.naam || ''; return { id: `l:${l.id}`, naam: l.naam || `${momentNaam(l)}${n ? ` · ${n}` : ''}`, sub: momentKort(f.plan, l), groep: 'Leveringen, opbouw en afbraak' }; }).sort((a, b) => a.naam.localeCompare(b.naam, 'nl')),
  ];
  const randen = (x) => { const d = x.dagen; if (!d.length) return null; return [d.reduce((p, q) => (q.rang < p.rang ? q : p)), d.reduce((p, q) => (q.rang > p.rang ? q : p))]; };
  const periode = (x) => { const r = randen(x); if (!r) return 'nog geen dag'; return r[0].rang === r[1].rang ? dagNaam(f.plan, r[0].anker, r[0].dag) : `${dagNaam(f.plan, r[0].anker, r[0].dag)} t/m ${dagNaam(f.plan, r[1].anker, r[1].dag)}`; };
  const nToestellen = soorten.reduce((n, so) => n + so.nummers.length, 0);
  const zonderNummer = echt.filter((x) => !x.m.nummer);
  // Welke nummers van de soort zijn vrij in de periode van een blokje (voor Kopie en voor het wisselen van toestel)?
  const vrijeNummers = (x) => {
    const so = soorten.find((y) => y.sleutel === soortSleutel(x.m.soort)); if (!so) return [];
    const mijn = new Set(x.dagen.map((d) => d.rang));
    return so.eenheden.filter((e) => !e.extra && [...mijn].every((r) => opSite(e, r)) && !echt.some((y) => y.m.id !== x.m.id && soortSleutel(y.m.soort) === so.sleutel && y.m.nummer === e.nummer && y.dagen.some((d) => mijn.has(d.rang)))).map((e) => e.nummer);
  };
  const kopie = async (x) => {
    const vrij = vrijeNummers(x).filter((n) => n !== x.m.nummer); const r = randen(x); if (!r) return;
    if (!vrij.length) { f.meld('Geen ander toestel van deze soort vrij in die periode.'); return; }
    const c = canoniek(f.plan, r[0].anker, r[0].dag);
    const n = await f.voegToe('taak_machines', { soort: x.m.soort, nummer: vrij[0], anker: c.anker, dag: c.dag, dagen: r[1].rang - r[0].rang + 1, taak_id: x.m.taak_id || null, levering_id: x.m.levering_id || null, label: x.m.label || null });
    if (n?.id) kiesBlok(n.id);
  };
  // Echte datum voor Excel; zonder wedstrijddatum op het plan blijft het de tekst (D-3).
  const dagCel = (x) => datumVan(f.plan, x.anker, x.dag) || dagNaam(f.plan, x.anker, x.dag);
  useExportVraag({ excel: () => excel() });
  const excel = async () => {
    const rij = (x) => { const r = randen(x); const so = soorten.find((y) => y.sleutel === soortSleutel(x.m.soort)); const e = so?.eenheden.find((y) => y.nummer === x.m.nummer);
      return { wie: wieVan(x), machine: x.m.soort, nummer: x.m.nummer || '', van: r ? dagCel(r[0]) : '', tot: r ? dagCel(r[1]) : '', dagen: r ? r[1].rang - r[0].rang + 1 : '', bij: x.bij?.titel || '', lev: e?.regel?.lev?.naam || '', rang: r ? r[0].rang : 0 }; };
    const alles = echt.map(rij);
    const perWie = [...alles].sort((a, b) => a.wie.localeCompare(b.wie, 'nl') || a.rang - b.rang || a.machine.localeCompare(b.machine, 'nl'));
    const perMachine = [...alles].sort((a, b) => a.machine.localeCompare(b.machine, 'nl') || a.nummer.localeCompare(b.nummer) || a.rang - b.rang);
    const park = soorten.flatMap((so) => so.eenheden.map((e) => [so.naam, e.nummer, e.regel?.lev?.naam || '', e.regel?.levering ? momentCel(f.plan, e.regel.levering) : '', e.regel?.ophaling ? momentCel(f.plan, e.regel.ophaling) : '']));
    bewaarBestand(await maakXlsx([
      { naam: 'Per uitvoerder', rijen: [[`Machines · ${f.plan.naam}`], [], ['Voor wie', 'Machine', 'Nummer', 'Van', 'Tot en met', 'Dagen', 'Hoort bij'], ...perWie.map((r) => [r.wie || '(niemand)', r.machine, r.nummer, r.van, r.tot, r.dagen, r.bij])] },
      { naam: 'Per machine', rijen: [['Machine', 'Nummer', 'Voor wie', 'Van', 'Tot en met', 'Dagen', 'Hoort bij', 'Leverancier'], ...perMachine.map((r) => [r.machine, r.nummer, r.wie, r.van, r.tot, r.dagen, r.bij, r.lev])] },
      { naam: 'Toestellen', rijen: [['Machine', 'Nummer', 'Leverancier', 'Op de site vanaf', 'Tot'], ...park] },
    ]), `machines ${f.plan.naam}.xlsx`);
  };

  // ---- Eén toestel (volgnummer) apart aanpassen: het krijgt zo nodig zijn eigen regel in de bestelling ----
  const eigenRegel = async (e) => {
    const x = e.regel; if (!x?.r.id) return null;
    if (x.aantal <= 1) return x.r;
    if (!(await f.wijzig('bestelregels', x.r.id, { aantal: x.aantal - 1, machine_nummers: x.nummers.filter((n) => n !== e.nummer) }))) return null;
    return f.voegToe('bestelregels', { site_leverancier_id: x.sl.id, wat: x.r.wat, aantal: 1, eenheid: x.r.eenheid || 'st', machine: x.r.machine ?? null, levering_id: x.r.levering_id || null, ophaling_id: x.r.ophaling_id || null,
      groep: x.r.groep || null, opmerking: x.r.opmerking || null, machine_nummers: [e.nummer], volgorde: regelsVan(f, x.sl.id).length });
  };
  const zetDag = async (e, soort, v) => {
    const oud = soort === 'levering' ? e.regel.levering : e.regel.ophaling;
    const r = await eigenRegel(e); if (!r) return;
    await zetMoment(f, e.regel.sl, [r], soort, v ? { ...v, uur_van: oud?.uur_van, uur_tot: oud?.uur_tot } : null);
    await f.herlaad?.();
  };
  const haalToestelWeg = async (so, e) => {
    const x = e.regel; if (!x?.r.id) return;
    if (!(await bevestig(`${so.naam} ${e.nummer} uit de bestelling van ${x.lev?.naam || 'de leverancier'} halen?`, { ok: 'Weghalen', gevaar: true }))) return;
    if (x.aantal > 1) await f.wijzig('bestelregels', x.r.id, { aantal: x.aantal - 1, machine_nummers: x.nummers.filter((n) => n !== e.nummer) });
    else await f.wis('bestelregels', x.r.id);
  };
  const toestelErbij = (so) => {
    const basis = [...so.regels].reverse().find((x) => x.r.id); if (!basis) return;
    f.voegToe('bestelregels', { site_leverancier_id: basis.sl.id, wat: basis.r.wat, aantal: 1, eenheid: basis.r.eenheid || 'st', machine: basis.r.machine ?? null, levering_id: basis.r.levering_id || null, ophaling_id: basis.r.ophaling_id || null, volgorde: regelsVan(f, basis.sl.id).length });
  };

  const dagKop = (d) => (d.datum ? <><span>{DAG[d.datum.getDay()]}</span><b>{d.datum.getDate()}</b></> : <b>{dagLabel(f.plan, d.anker, d.dag)}</b>);
  const dagVol = (d) => dagNaam(f.plan, d.anker, d.dag);
  const opSoort = soortOpen ? soorten.find((x) => x.sleutel === soortOpen) : null;
  const opToestel = (() => { if (!toestelOpen) return null; const so = soorten.find((x) => x.sleutel === toestelOpen.sleutel); const e = so?.eenheden.find((y) => y.nummer === toestelOpen.nummer && y.regel?.r.id); return e ? { so, e } : null; })();
  const dagKlas = (d) => `${d.datum && d.datum.getDay() === 1 ? 'maandag ' : ''}${d.datum && isWeekend(d.datum) ? 'weekend ' : ''}`;

  return (
    <div className="pf-romp pf-mach-pagina">
      <section className="pf-kaart pf-mach-werk" ref={werkRef} style={hoogte ? { height: hoogte } : undefined}>
        {/* Balk */}
        <div className="pf-mach-balk">
          <h2>Machines</h2><span className="pf-stil">{nToestellen} toestellen · {soorten.length} soorten</span>
          <span className="pf-mach-legende" aria-label="Kleur per uitvoerder">
            {[...kleurVan].slice(0, 10).map(([n, k]) => <button key={n} className={focusWie === n ? 'aan' : ''} aria-pressed={focusWie === n} title={focusWie === n ? 'Toon weer alles' : `Enkel ${n} uitlichten`} onClick={() => setFocusWie(focusWie === n ? null : n)}><i style={{ background: k }} />{n}</button>)}
          </span>
          <span className="pf-vul" />
          {soorten.length > 6 && <input className="t-veld" style={{ width: 170, height: 34 }} type="search" value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoek machine" aria-label="Zoek machine" />}
          {nBots > 0 && <button className={`t-knop klein ${enkelBots ? 'aan' : ''}`} aria-pressed={enkelBots} onClick={() => setEnkelBots((x) => !x)}>Botsingen ({nBots})</button>}
          {echt.length > 0 && <button className="t-knop klein" onClick={excel}>Excel</button>}
          {s && <button className={`t-knop klein ${instOpen || !soorten.length ? 'aan' : ''}`} aria-expanded={instOpen || !soorten.length} onClick={() => setInstOpen((x) => !x)}>Leveranciers{uit.length ? ` · ${uit.length} uit` : ''}</button>}
          {s && mLev.length > 0 && <button className="t-knop klein hoofd" onClick={() => { sluitBand(); setNieuw({ sl: mLev[0].id, wat: '', aantal: '1' }); }}><Icoon naam="plus" maat={14} /> Machine</button>}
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
                <option value=""><Icoon naam="plus" maat={14} /> Eén losse regel van een andere leverancier…</option>
                {andere.map((r) => <option key={r.id} value={r.id}>{r.wat} · {lev.get(sl.get(r.site_leverancier_id)?.leverancier_id)?.naam || ''}</option>)}
              </select>
            )}
            {uit.length > 0 && <div className="pf-rij pf-klein" style={{ gap: 8 }}><span className="pf-stil">Uitgezet:</span>
              {uit.map((r) => <span key={r.id}>{r.wat}{s && <> · <button className="pf-link" onClick={() => f.wijzig('bestelregels', r.id, { machine: null })}>terugzetten</button></>}</span>)}
            </div>}
          </div>
        )}

        {/* Kalender */}
        {!soorten.length
          ? <div className="pf-leeg" style={{ flex: 1 }}>Nog geen machines. Duid hierboven de machineleverancier aan.</div>
          : (
            <div className="pf-mach-scroll" ref={roosterRef} onKeyDown={(e) => { if (e.key === 'Escape') setStart(null); }}>
              <table className="pf-mach" style={{ width: NAAM + dagen.length * KOL }}>
                <colgroup><col style={{ width: NAAM }} />{dagen.map((d) => <col key={d.k} style={{ width: KOL }} />)}</colgroup>
                <thead>
                  <tr className="weken"><th className="vast" rowSpan={2}>Toestel</th>{weken.map((w, i) => <th key={i} colSpan={w.n}>{w.n > 2 ? w.naam : ''}</th>)}</tr>
                  <tr className="dagen">{dagen.map((d) => <th key={d.k} title={dagVol(d)} className={`${dagKlas(d)}${d.datum && isoDag(d.datum) === vandaag ? 'vandaag' : ''}`}>{dagKop(d)}</th>)}</tr>
                </thead>
                <tbody>
                  {getoond.map((so) => [
                    // Een accessoire krijgt geen eigen kopregel: elk stuk staat als één regel onder de machine.
                    so.bij ? null : <tr key={`k-${so.sleutel}`} className={`soort${so.bij ? ' accessoire' : ''}`}>
                      <th className="vast" title={so.bij ? `Accessoire bij ${so.bijNaam}` : undefined}>{s && so.regels.some((x) => x.r.id) ? <button className="pf-link" style={{ fontWeight: 700 }} aria-expanded={soortOpen === so.sleutel} title="Toestellen en huurperiode aanpassen" onClick={() => { const open = soortOpen === so.sleutel; sluitBand(); if (!open) setSoortOpen(so.sleutel); }}>{so.naam}</button> : <b>{so.naam}</b>}
                        <small>{so.bij ? `bij ${so.bijNaam} · ` : ''}{so.totaal} st.{[...new Set(so.regels.map((x) => x.lev?.naam).filter(Boolean))].map((n) => ` · ${n}`).join('')}{so.weg ? ' · niet meer in een bestelling' : ''}</small></th>
                      {dagen.map((d) => { const b = beschikbaarOp(so, d.rang); const v = b - gebruiktOp(so, d.rang); return <td key={d.k} className={dagKlas(d)} title={b > 0 || v < 0 ? `${dagVol(d)}: ${v < 0 ? `${-v} te kort` : `${v} van ${b} vrij`}` : undefined}>{b > 0 || v < 0 ? <span className={`pf-mach-tel ${v < 0 ? 'fout' : v === 0 ? 'krap' : 'ok'}`}>{v}</span> : null}</td>; })}
                    </tr>,
                    ...so.eenheden.map((e) => {
                      const n = e.nummer; const rij = rijen.get(`${so.sleutel}|${n}`) || { stukken: [], bots: false };
                      const l = e.regel?.levering; const o = e.regel?.ophaling; const laatsteRang = dagen[dagen.length - 1].rang;
                      const cellen = [];
                      for (let i = 0; i < dagen.length; i++) {
                        const d = dagen[i];
                        const hier = rij.stukken.filter((p) => p.a <= d.rang && d.rang <= p.b);
                        if (!hier.length) {
                          const inNieuw = sleep?.nieuw && sleep.sleutel === so.sleutel && sleep.nummer === n && i >= Math.min(sleep.i0, sleep.i1) && i <= Math.max(sleep.i0, sleep.i1);
                          const begin = start && start.soort === so.sleutel && start.nummer === n && start.i === i;
                          cellen.push(<td key={d.k} className={`${dagKlas(d)}${!opSite(e, d.rang) ? 'weg ' : ''}${begin || inNieuw ? 'begin' : ''}`}>{s && <button className="pf-mach-leeg" aria-label={`${so.naam} ${n} plannen op ${dagVol(d)}`} onPointerDown={(ev) => pakLeeg(ev, so, n, i)} onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); klik(so, n, i); } }} />}</td>);
                          continue;
                        }
                        // Eén blokje zonder overlap: één cel over al zijn dagen, zodat de naam leesbaar blijft.
                        // Bij een overlap: zolang dezelfde blokjes samen lopen, blijft het één cel (de blokjes onder elkaar).
                        const zelfde = (r) => { const h = rij.stukken.filter((q) => q.a <= r && r <= q.b); return h.length === hier.length && h.every((q, k) => q === hier[k]); };
                        let span = 1; while (i + span < dagen.length && zelfde(dagen[i + span].rang)) span += 1;
                        const eind = dagen[i + span - 1].rang;
                        cellen.push(
                          <td key={d.k} colSpan={span} className={`blok ${hier.length > 1 ? 'bots' : ''}`}>
                            {hier.map((q) => { const x = q.x; const li = q.a === d.rang; const re = q.b === eind; const sleepbaar = s && x.m.dag != null; const dof = focusWie && wieVan(x) !== focusWie;
                              return <button key={x.m.id} className={`pf-mach-blok ${gekozen === x.m.id ? 'aan' : ''} ${sleepbaar ? 'sleep' : ''} ${li ? 'eerste' : ''} ${re ? 'laatste' : ''} ${dof ? 'dof' : ''}`} style={{ background: kleur(x) }}
                                title={`${tekst(x)}${x.bij && x.bij.titel !== tekst(x) ? ` · ${x.bij.titel}` : ''} · ${periode(x)}${x.m.dag == null ? ' · volgt de dagen van de planning' : ''}`}
                                onPointerDown={(ev) => pakBlok(ev, x, so, li, re)} onClick={() => { if (!sleepbaar) kiesBlok(x.m.id); }}
                                onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); kiesBlok(x.m.id); } }}>{tekst(x)}</button>; })}
                          </td>,
                        );
                        i += span - 1;
                      }
                      return (
                        <tr key={`${so.sleutel}-${n}`} data-rij={`${so.sleutel}|${n}`}>
                          <th className={`vast nr${so.bij ? ' acc' : ''}`} title={so.bij ? `${so.naam} ${n} · accessoire bij ${so.bijNaam}` : undefined}>{so.bij && (s && so.regels.some((x) => x.r.id) ? <button className="pf-mach-accnaam" aria-expanded={soortOpen === so.sleutel} title={`${so.naam}: accessoire bij ${so.bijNaam}. Klik om aan te passen.`} onClick={() => { const open = soortOpen === so.sleutel; sluitBand(); if (!open) setSoortOpen(so.sleutel); }}>{so.naam}</button> : <span className="pf-mach-accnaam">{so.naam}</span>)}{s && e.regel?.r.id ? <button className={`pf-mach-nr ${toestelOpen?.sleutel === so.sleutel && toestelOpen?.nummer === n ? 'aan' : ''}`} aria-expanded={toestelOpen?.sleutel === so.sleutel && toestelOpen?.nummer === n} title="Huurperiode van dit toestel aanpassen" onClick={() => { const open = toestelOpen?.sleutel === so.sleutel && toestelOpen?.nummer === n; sluitBand(); if (!open) setToestelOpen({ sleutel: so.sleutel, nummer: n }); }}>{n}</button> : n}{l || o ? <small>{l ? dagNaam(f.plan, l.anker, l.dag) : '…'} – {o ? dagNaam(f.plan, o.anker, o.dag) : '…'}</small> : e.extra ? <small>niet in een bestelling</small> : null}</th>
                          {cellen}
                        </tr>
                      );
                    }),
                  ])}
                </tbody>
              </table>
            </div>
          )}

        {/* Band onderaan: altijd in beeld, je hoeft nooit te scrollen om aan te passen. */}
        <div className="pf-mach-band" role="region" aria-label="Aanpassen">
          {nieuw ? (
            <div className="pf-mach-rij">
              <b className="titel">{nieuw.bij ? `Accessoire bij ${nieuw.bijNaam}` : 'Machine toevoegen'}</b>
              {!nieuw.bij && <label className="pf-mach-veld"><span className="t-label">Leverancier</span><select className="t-veld" value={nieuw.sl} onChange={(e) => setNieuw({ ...nieuw, sl: e.target.value })}>{mLev.map((x) => <option key={x.id} value={x.id}>{lev.get(x.leverancier_id)?.naam}</option>)}</select></label>}
              <label className="pf-mach-veld breed"><span className="t-label">{nieuw.bij ? 'Accessoire' : 'Machine'}</span><input className="t-veld" autoFocus value={nieuw.wat} list="pf-mach-namen" placeholder={nieuw.bij ? 'bv. Egalisatieframe' : 'bv. Gator diesel met trekhaak'} onChange={(e) => setNieuw({ ...nieuw, wat: e.target.value })} /><datalist id="pf-mach-namen">{soorten.map((so) => <option key={so.sleutel} value={so.naam} />)}</datalist></label>
              <label className="pf-mach-veld smal"><span className="t-label">Aantal</span><input className="t-veld" inputMode="numeric" value={nieuw.aantal} onChange={(e) => setNieuw({ ...nieuw, aantal: e.target.value })} /></label>
              <button className="t-knop klein hoofd" disabled={!nieuw.wat.trim()} onClick={async () => { const x = sl.get(nieuw.sl); if (!x) return; await f.voegToe('bestelregels', { site_leverancier_id: x.id, wat: nieuw.wat.trim(), aantal: Math.max(1, Math.round(Number(nieuw.aantal) || 1)), eenheid: 'st', volgorde: regelsVan(f, x.id).length, ...(nieuw.bij ? { machine: true, machine_bij: nieuw.bijNaam, levering_id: nieuw.levering_id || null, ophaling_id: nieuw.ophaling_id || null } : {}) }); const k = soortSleutel(nieuw.wat); setNieuw(null); setSoortOpen(k); }}>Toevoegen</button>
              <button className="t-knop klein" onClick={sluitBand}>Annuleren</button>
            </div>
          ) : opToestel ? (() => {
            const { so, e } = opToestel;
            return (
              <div className="pf-mach-rij">
                <b className="titel">{so.naam} {e.nummer}</b>
                <label className="pf-mach-veld dag"><span className="t-label">Op de site vanaf</span><DagKiezer plan={f.plan} leeg uit={!s} anker={e.regel.levering?.anker} dag={e.regel.levering?.dag} metLabel={false} label="Op de site vanaf" onChange={(v) => zetDag(e, 'levering', v)} /></label>
                <label className="pf-mach-veld dag"><span className="t-label">Tot en met</span><DagKiezer plan={f.plan} leeg uit={!s} anker={e.regel.ophaling?.anker} dag={e.regel.ophaling?.dag} metLabel={false} label="Tot en met" onChange={(v) => zetDag(e, 'ophaling', v)} /></label>
                <span className="pf-stil pf-klein" style={{ alignSelf: 'center' }}>{e.regel.lev?.naam} · enkel dit toestel wijzigt, de bestelling volgt</span>
                <span className="pf-vul" />
                {s && <button className="t-knop klein gevaar" onClick={async () => { await haalToestelWeg(so, e); setToestelOpen(null); }}>Toestel weghalen</button>}
                <button className="t-knop klein" onClick={sluitBand}>Sluiten</button>
              </div>
            );
          })() : opSoort ? (
            <div className="pf-mach-rij">
              <b className="titel">{opSoort.naam}</b><span className="pf-stil pf-klein" style={{ alignSelf: 'center' }}>{opSoort.totaal} toestellen · klik een volgnummer voor zijn eigen periode</span>
              {s && opSoort.regels.some((x) => x.r.id) && <>
                <label className="pf-mach-veld dag"><span className="t-label">Alle: vanaf</span><DagKiezer plan={f.plan} leeg anker={null} dag={null} metLabel={false} label={`Alle ${opSoort.naam}: op de site vanaf`} onChange={async (v) => { if (!v) return; for (const x of opSoort.regels) if (x.r.id) await zetMoment(f, x.sl, [x.r], 'levering', { ...v, uur_van: x.levering?.uur_van, uur_tot: x.levering?.uur_tot }); await f.herlaad?.(); }} /></label>
                <label className="pf-mach-veld dag"><span className="t-label">Alle: tot en met</span><DagKiezer plan={f.plan} leeg anker={null} dag={null} metLabel={false} label={`Alle ${opSoort.naam}: tot en met`} onChange={async (v) => { if (!v) return; for (const x of opSoort.regels) if (x.r.id) await zetMoment(f, x.sl, [x.r], 'ophaling', { ...v, uur_van: x.ophaling?.uur_van, uur_tot: x.ophaling?.uur_tot }); await f.herlaad?.(); }} /></label>
              </>}
              <span className="pf-vul" />
              {s && opSoort.regels.some((x) => x.r.id) && !(opSoort.accessoires || []).length && (
                <label className="pf-mach-veld"><span className="t-label">Hoort bij</span>
                  <select className="t-veld" value={opSoort.bij || ''} aria-label={`${opSoort.naam} hoort bij`} onChange={async (e) => { const ouder = soorten.find((x) => x.sleutel === e.target.value); for (const x of opSoort.regels) if (x.r.id) await f.wijzig('bestelregels', x.r.id, { machine_bij: ouder ? ouder.naam : null }); }}>
                    <option value="">Geen (eigen machine)</option>
                    {soorten.filter((x) => !x.bij && x.sleutel !== opSoort.sleutel && !x.weg).map((x) => <option key={x.sleutel} value={x.sleutel}>{x.naam}</option>)}
                  </select></label>
              )}
              {s && opSoort.regels.some((x) => x.r.id) && <button className="t-knop klein" onClick={() => toestelErbij(opSoort)}><Icoon naam="plus" maat={14} /> Toestel</button>}
              {s && !opSoort.bij && opSoort.regels.some((x) => x.r.id) && <button className="t-knop klein" title={`Iets dat bij ${opSoort.naam} hoort, bv. een egalisatieframe`} onClick={() => { const x = opSoort.regels.find((y) => y.r.id); sluitBand(); setNieuw({ sl: x.sl.id, wat: '', aantal: '1', bij: opSoort.sleutel, bijNaam: opSoort.naam, levering_id: x.r.levering_id, ophaling_id: x.r.ophaling_id }); }}><Icoon naam="plus" maat={14} /> Accessoire</button>}
              {naar && opSoort.regels[0] && <button className="t-knop klein" onClick={() => naar('leveranciers', { lev: opSoort.regels[0].sl.id })}>Bestelling</button>}
              {s && <button className="t-knop klein" title="Deze soort telt niet meer als machine; terugzetten kan via Leveranciers" onClick={async () => { for (const x of opSoort.regels) if (x.r.id) await f.wijzig('bestelregels', x.r.id, { machine: false }); sluitBand(); }}>Geen machine</button>}
              <button className="t-knop klein" onClick={sluitBand}>Sluiten</button>
            </div>
          ) : blok ? (() => {
            const r = randen(blok); const eigen = blok.m.dag != null; const vrij = vrijeNummers(blok);
            const zetPeriode = (a, b) => { const ra = dagRang(f.plan, a.anker, a.dag); const rb = dagRang(f.plan, b.anker, b.dag); const eerste = ra <= rb ? a : b; const c = canoniek(f.plan, eerste.anker, eerste.dag); f.wijzig('taak_machines', blok.m.id, { anker: c.anker, dag: c.dag, dagen: Math.abs(rb - ra) + 1 }); };
            return (
              <div className="pf-mach-rij">
                <span className="pf-mach-stip" style={{ background: kleur(blok) }} aria-hidden="true" />
                <label className="pf-mach-veld toestel"><span className="t-label">{blok.m.soort}</span>
                  <select className="t-veld" value={blok.m.nummer || ''} disabled={!s} aria-label="Toestel" onChange={(e) => f.wijzig('taak_machines', blok.m.id, { nummer: e.target.value || null })}>
                    {!blok.m.nummer && <option value="">Nog geen nummer</option>}
                    {[...new Set([blok.m.nummer, ...vrij].filter(Boolean))].sort().map((n) => <option key={n} value={n}>{n}</option>)}
                  </select></label>
                {eigen && r ? <>
                  <label className="pf-mach-veld dag"><span className="t-label">Van</span><DagKiezer plan={f.plan} anker={r[0].anker} dag={r[0].dag} metLabel={false} uit={!s} label="Eerste dag" onChange={(v) => v && zetPeriode(v, r[1])} /></label>
                  <label className="pf-mach-veld dag"><span className="t-label">Tot en met</span><DagKiezer plan={f.plan} anker={r[1].anker} dag={r[1].dag} metLabel={false} uit={!s} label="Laatste dag" onChange={(v) => v && zetPeriode(r[0], v)} /></label>
                </> : <span className="pf-stil pf-klein" style={{ alignSelf: 'center' }}>{periode(blok)} · volgt de planning</span>}
                <label className="pf-mach-veld breed"><span className="t-label">Hoort bij (uit de planning)</span>
                  <Keuze waarde={blok.m.taak_id ? `t:${blok.m.taak_id}` : blok.m.levering_id ? `l:${blok.m.levering_id}` : null} opties={planOpties} uit={!s} leeg="Nergens aan gekoppeld" label="Regel uit de planning" placeholder="Taak, levering of opbouw" style={{ width: '100%' }}
                    onChange={(v) => f.wijzig('taak_machines', blok.m.id, !v ? { taak_id: null, levering_id: null } : v.startsWith('t:') ? { taak_id: v.slice(2), levering_id: null } : { taak_id: null, levering_id: v.slice(2) })} /></label>
                <label className="pf-mach-veld"><span className="t-label">Voor wie</span>
                  <input className="t-veld" defaultValue={blok.m.label || ''} key={blok.m.id} disabled={!s} list="pf-mach-wie" placeholder={blok.wie && !blok.m.label ? blok.wie : 'bv. Gigant'} onBlur={(e) => { const v = e.target.value.trim() || null; if (v !== (blok.m.label || null)) f.wijzig('taak_machines', blok.m.id, { label: v }); }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
                  <datalist id="pf-mach-wie">{[...kleurVan.keys()].map((n) => <option key={n} value={n} />)}</datalist></label>
                {s && eigen && <button className="t-knop klein" title="Zelfde periode en koppeling op het volgende vrije toestel van deze soort" onClick={() => kopie(blok)}>Kopie</button>}
                {blok.t && naar && <button className="t-knop klein" onClick={() => naar('planning', { taak: blok.t.id })}>Open taak</button>}
                {s && <button className="t-knop klein gevaar" onClick={async () => { await f.wis('taak_machines', blok.m.id); setGekozen(null); }}>Weghalen</button>}
                <button className="t-knop klein" onClick={sluitBand}>Sluiten</button>
              </div>
            );
          })() : (
            <div className="pf-mach-rij"><span className="pf-stil">{start ? 'Klik nu de laatste dag in dezelfde rij. Esc begint opnieuw.' : s ? 'Sleep over de dagen van een toestel om te plannen. Klik een blokje om het aan te passen, klik een volgnummer voor zijn huurperiode.' : 'Per toestel wie het wanneer heeft.'}</span>
              {zonderNummer.length > 0 && <><span className="pf-vul" /><span className="pf-stil pf-klein">Zonder volgnummer:</span>{zonderNummer.map((x) => <button key={x.m.id} className="pf-link" onClick={() => kiesBlok(x.m.id)}>{x.m.soort} · {tekst(x)}</button>)}</>}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
