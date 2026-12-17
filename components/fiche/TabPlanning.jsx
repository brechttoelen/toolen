'use client';

// Planning van de site: taken per dag (een taak kan op meerdere dagen staan), leveringen
// en ophalingen van leveranciers; soorten met een eigen pagina (bv. Programma) staan per dag op hun eigen tab.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { dagLijst, label, dagNaam, kanTotTekst, kanTot, sleutel, uitSleutel, canoniek, uurKort, leesUur, wedstrijd, fase, FASE_NAAM, volgorde } from './dagen';
import { locatieTekst, momentNaam, momentDagen, bestelRijen, aantalTekst, dagVerschil } from './bestelling';
import { machineLabels } from './machines';
import { leveringInTaak, STANDAARD_DAG } from './itemPlanning';
import { StatusKeuze, STATUS_TAAK, Seg, Bewaarveld, TabNotities, DagKiezer, Keuze, Zoek, Paneel, SoortInstel, SoortIcoon, soortBalk } from './gedeeld';
import { opId, soortKleur, soortVol, soortInst, soortSorteer } from './data';
import TaakPaneel from './TaakPaneel';
import { useVoorbereiding } from './Voorbereiding';
import { useTodos } from './Todos';
import { Icoon } from '../maps/iconen';
import { useUrlStaat } from '../urlStaat';
import RijKaart from './RijKaart';
import DraaiboekExport from './DraaiboekExport';
import { leverInhoud } from '../maps/leverpunten';
import { bevestig } from '../maps/dialoog';
import { herkomstVan } from '../maps/stijl';
import { wieVan, teamVan, uitvoerdersVan } from './team';
import { gekoppeld, zichtbareShiften, isoVan, dagStand, plaatsenOpDag, mensenOpDag, crewTekst } from './crewPlanning';
import { CrewKeuze, CrewDagKnop, CrewDagStrook } from './CrewPlanning';

const opUur = (a, b) => String(a.uur || '99').localeCompare(String(b.uur || '99'));

export function wieTekst(t, d, f) {
  const p = opId(f.d.personen); const l = opId(f.d.leveranciers);
  // In de lijst enkel de eerste naam; de rest als "+3" (alles staat in het paneel).
  if (!d?.uitvoerder_persoon_id && teamVan(t).length) {
    const wv = wieVan(t, p); const uit = uitvoerdersVan(t, l);
    const eerste = wv.ver[0] || uit[0] || wv.mee[0] || '';
    const totaal = wv.aantal + uit.length;
    return totaal > 1 ? `${eerste} +${totaal - 1}` : eerste;
  }
  return p.get(d?.uitvoerder_persoon_id)?.naam || p.get(t.wie_persoon_id)?.naam || t.wie_persoon_tekst || l.get(t.wie_leverancier_id)?.naam || t.wie_tekst || '';
}
export function waarTekst(t, f) {
  const k = (f.d.taak_koppelingen || []).filter((x) => x.taak_id === t.id);
  const it = opId(f.items); const lg = opId(f.lagen);
  const namen = k.map((x) => (x.item_id && it.get(x.item_id)?.naam) || (x.laag_id && lg.get(x.laag_id)?.naam) || x.laaggroep || x.label).filter(Boolean);
  return { tekst: namen.length ? namen.join(', ') : (t.waar_tekst || ''), verloren: k.some((x) => !x.item_id && !x.laag_id && !x.laaggroep && x.soort !== 'groep'), gekoppeld: k.length > 0 };
}

const ONDERDEEL_GELDIG = (v) => ['opbouw', 'voorbereiding', 'todo'].includes(v) || /^s:./.test(v || '') || v === 'programma';

export default function TabPlanning({ f, planId, naar }) {
  const { plan } = f;
  // In de adresbalk: ?onderdeel=voorbereiding|programma en ?taak=<id> (open taak). Vorige sluit de taak weer.
  const [subRuw, setSub] = useUrlStaat('onderdeel', 'opbouw', { geldig: ONDERDEEL_GELDIG });
  // Soort met een eigen pagina (bv. Programma, Verkeer): dezelfde dagplanning, enkel die soort.
  const sub = subRuw === 'programma' ? 's:Programma' : subRuw;
  const pagina = sub.startsWith('s:') ? sub.slice(2) : null;
  const lijstWeer = sub === 'opbouw' || !!pagina;
  const [soortKeuze, setSoort] = useState('Alles');
  const soort = pagina || soortKeuze;
  const [enkelOpen, setEnkelOpen] = useState(false);
  const [legeDagen, setLegeDagen] = useState(true);
  const [soortPop, setSoortPop] = useState(false); // pop-up: soorten instellen
  // Vrijwilligers uit Crewdesk: welke dagen staan open (enkel op dit scherm).
  const [crewOpen, setCrewOpen] = useState(() => new Set());
  // Verborgen soorten: een weergavekeuze op dit toestel (niet voor het hele event).
  const [soortWeg, setSoortWegRuw] = useState(() => new Set());
  const wegSleutel = `pf-soortweg:${f.plan?.id || ''}`;
  useEffect(() => { try { setSoortWegRuw(new Set(JSON.parse(window.localStorage.getItem(wegSleutel) || '[]'))); } catch { /* geen opslag */ } }, [wegSleutel]);
  const setSoortWeg = (n) => { setSoortWegRuw(n); try { window.localStorage.setItem(wegSleutel, JSON.stringify([...n])); } catch { /* geen opslag */ } };
  const [zoek, setZoek] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [notOpen, setNotOpen] = useState(false);
  const [dbOpen, setDbOpen] = useState(false);
  const [sel, setSel] = useState(new Set());
  const [levInstel, setLevInstel] = useState(false); // Instellen in het leveringspaneel: dicht tot de knop onderaan
  const [levOpen, setLevOpen] = useState(null);   // opengeklapte levering of opbouw (één tegelijk: er is één kaart)
  const [open, setOpen] = useUrlStaat('taak', null);
  const [actiefK, setActiefK] = useState(null);   // de dag die bovenaan de lijst staat
  const [hoogte, setHoogte] = useState(null);
  const romp = useRef(null); const vak = useRef(null); const strook = useRef(null); const filterRef = useRef(null);
  const dagRij = useRef(new Map());

  const taken = f.d.taken || [];
  const takenMap = useMemo(() => opId(taken), [taken]);
  const dagen = (f.d.taak_dagen || []).filter((d) => takenMap.has(d.taak_id));
  const slMap = opId(f.d.site_leveranciers); const levMap = opId(f.d.leveranciers);
  const leveringen = (f.d.leveringen || []).map((l) => ({ ...l, lev: levMap.get(slMap.get(l.site_leverancier_id)?.leverancier_id) }));
  // Wat en waar van een levering uit de bestelregels die ernaar verwijzen.
  const regelsBij = (l) => (f.d.bestelregels || []).filter((r) => r.levering_id === l.id || r.ophaling_id === l.id);
  const regelTekst = (l) => { const rs = regelsBij(l); return rs.map((r) => `${r.aantal != null ? `${Number(r.aantal)} × ` : ''}${r.wat}`).join(' · '); };
  // Namen van de items (CAM 1, CAM 2) bij een moment; de telling per leverancier en per moment één keer per weergave.
  const rijenPerSl = new Map();
  const regelIds = (l) => { const sl = slMap.get(l.site_leverancier_id); const rs = regelsBij(l); if (!sl || !rs.length) return []; if (!rijenPerSl.has(sl.id)) rijenPerSl.set(sl.id, bestelRijen(f, sl).rijen); const ids = new Set(rs.map((r) => r.id)); return [...new Set(rijenPerSl.get(sl.id).filter((x) => ids.has(x.r.id)).flatMap((x) => x.ids || []))]; };
  const regelDetails = (l) => { const sl = slMap.get(l.site_leverancier_id); const rs = regelsBij(l); const m = new Map(); if (!sl || !rs.length) return m; if (!rijenPerSl.has(sl.id)) rijenPerSl.set(sl.id, bestelRijen(f, sl).rijen); const ids = new Set(rs.map((r) => r.id)); for (const x of rijenPerSl.get(sl.id)) if (ids.has(x.r.id)) for (const id of x.ids || []) m.set(id, x.r.wat); return m; };
  // Items van een levering of ophaling: uit de bestelregels, plus wat er vanop de kaart rechtstreeks aan hangt (item_ids, laag_ids).
  const levItemIds = (l) => { const lagen = new Set(l.laag_ids || []); const op = new Set(f.items.map((i) => i.id)); return [...new Set([...regelIds(l), ...(l.item_ids || []).filter((id) => op.has(id)), ...(lagen.size ? f.items.filter((i) => lagen.has(i.laag_id)).map((i) => i.id) : [])])]; };
  // Items achter de koppelingen van een taak (item, laag, groep of laaggroep).
  const laagMap = opId(f.lagen);
  const taakIds = (t) => [...new Set((f.d.taak_koppelingen || []).filter((k) => k.taak_id === t.id).flatMap((k) => (k.item_id ? [k.item_id] : k.laag_id ? f.items.filter((i) => i.laag_id === k.laag_id).map((i) => i.id) : k.soort === 'groep' && k.groep_id ? f.items.filter((i) => i.groep_id === k.groep_id).map((i) => i.id) : k.laaggroep ? f.items.filter((i) => laagMap.get(i.laag_id)?.map === k.laaggroep).map((i) => i.id) : [])))];
  const regelPlaats = (l) => [...new Set(regelsBij(l).map((r) => locatieTekst(f, r)).filter(Boolean))].join(', ');
  const levWaar = (l) => { const rs = regelsBij(l); return (l.leverpunt_item_id && f.items.find((x) => x.id === l.leverpunt_item_id)?.naam) || l.leverpunt_tekst || regelPlaats(l) || [...new Set(rs.map((x) => x.groep).filter(Boolean))].join(', '); };
  // Dubbele ritten: zelfde leverancier, soort, dag en uur in twee regels. Waarschijnlijk één rit; tenzij "Apart laten".
  const apartOk = new Set(plan?.instellingen?.leveringen_apart || []);
  const dubbel = (() => { const m = new Map(); for (const l of leveringen) { if (l.taak_id) continue; const k = [l.site_leverancier_id, l.soort, l.anker, l.dag, String(l.uur_van || '').slice(0, 5), !!l.werk].join('|'); if (!m.has(k)) m.set(k, []); m.get(k).push(l); }
    return [...m.values()].filter((g) => g.length > 1).map((g) => [...g].sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')))).filter((g) => !apartOk.has(g.map((x) => x.id).sort().join('+'))); })();
  const voegDubbelSamen = async (g) => { for (const b of g.slice(1)) { if (!(await f.rpc('leveringen_samenvoegen', { p_doel: g[0].id, p_bron: b.id }))) return; } f.meld(`Samengevoegd tot één ${g[0].soort} op ${dagNaam(plan, g[0].anker, g[0].dag)}.`); await f.herlaad(); };
  const laatApart = (g) => f.planWijzig({ instellingen: { ...(plan?.instellingen || {}), leveringen_apart: [...apartOk, g.map((x) => x.id).sort().join('+')] } });
  const levTitel = (l) => `${momentNaam(l)}${l.werk && slMap.get(l.site_leverancier_id)?.wat ? ` ${slMap.get(l.site_leverancier_id).wat}` : ''} · ${l.lev?.naam || 'leverancier'}`;

  // Alle dagen van de eerste tot de laatste, in één doorlopende lijst.
  // Perioden (bv. een wegafsluiting): één taak met een begin (eerste dag + uur) en een einde (periode); staat als band op elke dag.
  const perioden = taken.filter((t) => t.periode && !t.voorbereiding).map((t) => {
    const d0 = dagen.filter((d) => d.taak_id === t.id).sort((a, b) => volgorde(plan, a, b))[0]; if (!d0) return null;
    const van = canoniek(plan, d0.anker, d0.dag); const tot = canoniek(plan, t.periode.tot_anker || van.anker, t.periode.tot_dag ?? van.dag);
    return { t, d0, van, tot, vanUur: uurKort(d0.uur_van), totUur: uurKort(t.periode.tot_uur) };
  }).filter(Boolean);
  const lijst = useMemo(() => dagLijst(plan, [...dagen, ...leveringen.flatMap((l) => momentDagen(plan, l)), ...perioden.map((x) => x.tot), { anker: 'start', dag: 0 }]), [plan, dagen, leveringen, perioden.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const vandaagK = lijst.find((x) => x.datum && x.datum.toDateString() === new Date().toDateString())?.k || null;
  const wedK = sleutel(canoniek(plan, 'start', 0).anker, canoniek(plan, 'start', 0).dag);

  // Soorten met een eigen pagina (Soorten instellen › Eigen pagina).
  const paginas = soortSorteer(f, Object.keys(f.event?.soortkleuren || {}).map((x) => [...new Set(taken.map((t) => t.soort).filter(Boolean)), 'Programma'].find((n) => n.toLowerCase() === x) || x).filter((n) => soortInst(f, n).pagina));
  const soorten = ['Alles', ...soortSorteer(f, [...new Set([...taken.map((t) => t.soort).filter(Boolean), ...(leveringen.length ? ['Levering'] : [])])])];
  // Icoon van een soort (ingesteld in Soorten instellen), in de kleur van de soort.
  const ik = (x) => (soortInst(f, x).icoon ? <SoortIcoon naam={soortInst(f, x).icoon} kleur={soortKleur(f, x) || undefined} /> : null);
  const q = zoek.trim().toLowerCase();
  const past = (...s) => !q || s.some((x) => x && String(x).toLowerCase().includes(q));

  const rijen = [];
  for (const d of dagen) {
    const c = canoniek(plan, d.anker, d.dag); const k = sleutel(c.anker, c.dag);
    const t = takenMap.get(d.taak_id);
    if (t.periode) continue; // staat als band boven de dag
    if (t.voorbereiding || !(soort === 'Alles' || t.soort === soort) || (t.soort && soortWeg.has(t.soort)) || (enkelOpen && d.status === 'klaar')) continue;
    if (q && !past(t.titel, t.info, t.soort, waarTekst(t, f).tekst, wieTekst(t, d, f))) continue;
    rijen.push({ soort: 'taak', k, uur: uurKort(d.uur_van), d, t });
    // Over middernacht (tot-uur vóór het van-uur, bv. 22:30 – 04:00): ook op de volgende dag, tot het einduur.
    if (d.uur_van && d.uur_tot && uurKort(d.uur_tot) < uurKort(d.uur_van)) {
      const c2 = canoniek(plan, c.anker, c.dag + 1);
      rijen.push({ soort: 'taak', k: sleutel(c2.anker, c2.dag), uur: '00:00', d, t, vervolg: true });
    }
  }
  // Een opbouw of afbraak over meerdere dagen staat op elke dag van de periode.
  // Levering die samen met een taak op één regel staat (taak_id): de taak toont ze, geen eigen regel.
  const inTaak = (l) => !!l.taak_id && taken.some((t) => t.id === l.taak_id && !t.voorbereiding) && dagen.some((d) => d.taak_id === l.taak_id);
  const levBijTaak = (t) => leveringen.filter((l) => l.taak_id === t.id);
  if ((soort === 'Alles' || soort === 'Levering') && !soortWeg.has('Levering')) for (const l of leveringen) {
    if (inTaak(l)) continue;
    if ((enkelOpen && l.status === 'klaar') || (q && !past(l.naam, levTitel(l), l.wat, levWaar(l), regelTekst(l)))) continue;
    momentDagen(plan, l).forEach((c, n, alle) => rijen.push({ soort: 'levering', k: sleutel(c.anker, c.dag), uur: uurKort(l.uur_van), l, n, van: alle.length }));
  }
  const perDag = new Map(lijst.map((x) => [x.k, []]));
  for (const r of rijen) (perDag.get(r.k) || perDag.set(r.k, []).get(r.k)).push(r);
  const filterAan = soort !== 'Alles' || enkelOpen || !!q;
  // Balk-soorten (bv. Beschikbaarheid, Info): alles van die soort op een dag in één smalle balk, ook als het er maar één is.
  const samenVol = (rs) => {
    if (pagina) return rs;
    const per = new Map();
    const inBalk = (sn) => soortBalk(soortInst(f, sn), soortVol(f, sn));
    for (const r of rs) if (r.soort === 'taak' && r.t.soort && inBalk(r.t.soort)) { if (!per.has(r.t.soort)) per.set(r.t.soort, []); per.get(r.t.soort).push(r); }
    const uit = []; const gedaan = new Set();
    for (const r of rs) {
      const lijstVol = r.soort === 'taak' && r.t.soort ? per.get(r.t.soort) : null;
      if (lijstVol && lijstVol.length) { if (gedaan.has(r.t.soort)) continue; gedaan.add(r.t.soort); uit.push({ soort: 'volgroep', k: r.k, uur: r.uur, naam: r.t.soort, rijen: lijstVol }); continue; }
      uit.push(r);
    }
    // Volle soorten (beschikbaarheid, info, externe events) bovenaan de dag: het is context, geen werk.
    const bovenaan = (r) => r.soort === 'volgroep' || (r.soort === 'taak' && r.t.soort && inBalk(r.t.soort));
    return [...uit.filter(bovenaan), ...uit.filter((r) => !bovenaan(r))];
  };
  const periodeOp = (x) => perioden.filter((pd) => volgorde(plan, pd.van, x) <= 0 && volgorde(plan, x, pd.tot) <= 0
    && (soort === 'Alles' || pd.t.soort === soort) && !(pd.t.soort && soortWeg.has(pd.t.soort)) && (!q || past(pd.t.titel, pd.t.info, pd.t.waar_tekst)));
  const groepen = lijst.map((x) => ({ x, rijen: samenVol((perDag.get(x.k) || []).sort(opUur)) })).filter((g) => g.rijen.length || periodeOp(g.x).length || (legeDagen && !filterAan));

  // Vrijwilligers uit Crewdesk: shiften van de gekozen taken, per dag de stand (wie vrij is, wie aan een taak hangt).
  const crewAan = gekoppeld(plan);
  const crewSh = crewAan ? zichtbareShiften(plan) : [];
  const crewIso = (d) => isoVan(plan, d.anker, d.dag);
  const crewCache = new Map();
  const crewDag = (iso) => {
    if (!iso || !crewSh.length) return null;
    if (crewCache.has(iso)) return crewCache.get(iso);
    const td = dagen.filter((d) => crewIso(d) === iso).map((d) => ({ d, t: takenMap.get(d.taak_id) })).filter((x) => x.t && !x.t.voorbereiding);
    const v = { stand: dagStand(crewSh, iso, td), plaatsen: plaatsenOpDag(crewSh, iso), opDag: mensenOpDag(crewSh, iso) };
    crewCache.set(iso, v);
    return v;
  };
  const crewWie = (d) => { const iso = crewIso(d); const c = crewDag(iso); return crewTekst(d, c?.opDag || [], c?.stand.totaal || 0); };
  const openOp = (r) => (r.soort === 'taak' && r.d.status !== 'klaar') || (r.soort === 'levering' && r.l.status !== 'klaar') || (r.soort === 'volgroep' && r.rijen.some((x) => x.d.status !== 'klaar'));
  const takenTotaal = rijen.filter((r) => r.soort === 'taak');
  const nOpen = takenTotaal.filter((r) => r.d.status !== 'klaar').length;

  // Hoogte: het scherm vult de rest van het venster, de tabel scrolt binnenin.
  useLayoutEffect(() => {
    if (!lijstWeer) return undefined;
    const meet = () => { if (romp.current) setHoogte(Math.max(360, window.innerHeight - romp.current.getBoundingClientRect().top)); };
    meet(); window.addEventListener('resize', meet); return () => window.removeEventListener('resize', meet);
  }, [sub]);

  const theadH = () => vak.current?.querySelector('thead')?.offsetHeight || 37;
  const naarDag = (k, glad = true) => {
    const el = dagRij.current.get(k); const v = vak.current; if (!el || !v) return; setActiefK(k);
    v.scrollTo({ top: el.getBoundingClientRect().top - v.getBoundingClientRect().top + v.scrollTop - theadH(), behavior: glad ? 'smooth' : 'auto' });
  };
  const spy = useRef(0);
  const scrollKlaar = useRef(false); const scrollSleutel = `pf-planscroll:${f.profiel?.id || ''}:${f.plan?.id || ''}`;
  const opScroll = () => {
    cancelAnimationFrame(spy.current);
    spy.current = requestAnimationFrame(() => {
      const v = vak.current; if (!v) return; const grens = v.getBoundingClientRect().top + theadH() + 4; let k = null;
      for (const [kk, el] of dagRij.current) { if (!el.isConnected) continue; if (el.getBoundingClientRect().top <= grens) k = kk; }
      setActiefK(k || groepen[0]?.x.k || null);
      // Onthouden waar deze gebruiker zat: de dag bovenaan en hoe ver daaronder (per gebruiker en site, op dit toestel).
      if (scrollKlaar.current && k) { const el = dagRij.current.get(k); const off = el ? Math.round(grens - el.getBoundingClientRect().top) : 0; try { window.localStorage.setItem(scrollSleutel, JSON.stringify({ k, off })); } catch { /* geen opslag */ } }
    });
  };
  // De dagstrook volgt mee met de dag bovenaan.
  useEffect(() => {
    const s = strook.current; const b = s?.querySelector(`[data-k="${actiefK}"]`); if (!s || !b) return;
    if (b.offsetLeft < s.scrollLeft + 40 || b.offsetLeft + b.offsetWidth > s.scrollLeft + s.clientWidth - 40) s.scrollTo({ left: b.offsetLeft - s.clientWidth / 3, behavior: 'smooth' });
  }, [actiefK]);
  // Bij het openen: naar vandaag als die in de planning valt, anders bovenaan.
  const eerst = useRef(true);
  useEffect(() => {
    if (!lijstWeer || !hoogte) return;
    if (eerst.current) {
      eerst.current = false;
      // Terug naar waar je zat; nog niets onthouden (of die dag bestaat niet meer): naar vandaag als die in de planning valt.
      let oud = null; try { oud = JSON.parse(window.localStorage.getItem(scrollSleutel) || 'null'); } catch { /* geen opslag */ }
      requestAnimationFrame(() => {
        if (oud?.k && dagRij.current.get(oud.k)?.isConnected) { naarDag(oud.k, false); const v = vak.current; if (v && oud.off > 0) v.scrollTop += oud.off; }
        else if (vandaagK) naarDag(vandaagK, false);
        setTimeout(() => { scrollKlaar.current = true; }, 300);
      });
    }
    opScroll();
  }, [sub, hoogte]);
  useEffect(() => {
    if (!filterOpen) return undefined;
    const weg = (e) => { if (filterRef.current && !filterRef.current.contains(e.target) && !e.target.closest?.('.tz-zoeklijst')) setFilterOpen(false); };
    document.addEventListener('mousedown', weg); return () => document.removeEventListener('mousedown', weg);
  }, [filterOpen]);

  // Selectie (taakdagen)
  const selIds = [...sel].filter((id) => dagen.some((d) => d.id === id));
  const kies = (id) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const bulk = {
    status: (st) => f.wijzig('taak_dagen', selIds, { status: st, klaar_op: st === 'klaar' ? new Date().toISOString() : null }),
    wie: (pid) => pid && f.wijzig('taak_dagen', selIds, { uitvoerder_persoon_id: pid }),
    schuif: async (n) => {
      for (const id of selIds) { const d = dagen.find((x) => x.id === id); const c = canoniek(plan, d.anker, d.dag + n); await f.wijzig('taak_dagen', id, { anker: c.anker, dag: c.dag }); }
      f.meld(`${selIds.length} ${selIds.length === 1 ? 'taak' : 'taken'} een dag ${n > 0 ? 'later' : 'vroeger'}`);
    },
    naar: async (x) => {
      if (!x) return; const c = canoniek(plan, x.anker, x.dag);
      await f.wijzig('taak_dagen', selIds, { anker: c.anker, dag: c.dag });
      f.meld(`${selIds.length} ${selIds.length === 1 ? 'taak' : 'taken'} naar ${dagNaam(plan, c.anker, c.dag)}`);
    },
    weg: async () => {
      if (!(await bevestig(`${selIds.length} ${selIds.length === 1 ? 'dag' : 'dagen'} van taken verwijderen? Een taak zonder dagen verdwijnt mee.`, { ok: 'Verwijderen', gevaar: true }))) return;
      const taakIds = new Set(dagen.filter((d) => selIds.includes(d.id)).map((d) => d.taak_id));
      await f.wis('taak_dagen', selIds);
      const leeg = [...taakIds].filter((tid) => !dagen.some((d) => d.taak_id === tid && !selIds.includes(d.id)));
      if (leeg.length) await f.wis('taken', leeg);
      setSel(new Set());
    },
  };

  const nieuweTaak = async (k) => {
    const x = uitSleutel(k || actiefK || vandaagK || wedK);
    const t = await f.voegToe('taken', { titel: 'Nieuwe taak', soort: soort !== 'Alles' && soort !== 'Levering' ? soort : null });
    if (!t) return;
    const d = await f.voegToe('taak_dagen', { taak_id: t.id, anker: x?.anker || 'start', dag: x?.dag ?? 0 });
    if (d) { setNieuwId(t.id); setOpen(t.id); }
  };


  // Nog in te plannen: leveranciers met materiaal (bestelling of kaart) maar zonder levering of ophaling.
  // Niets verschijnt vanzelf in de planning; hier maak je de regel met één klik.
  const [tpWeg, setTpWeg] = useState(() => { try { return new Set(JSON.parse(localStorage.getItem(`pf-tp-weg-${plan.id}`) || '[]')); } catch { return new Set(); } });
  const [tpOpen, setTpOpen] = useState(false);
  const [meerOpen, setMeerOpen] = useState(false);
  const [nieuwId, setNieuwId] = useState(null); // net gemaakte taak: opent meteen in Instellen
  useEffect(() => {
    if (!meerOpen) return undefined;
    const weg = (e) => { if (!e.target.closest?.('.pf-meermenu')) setMeerOpen(false); };
    document.addEventListener('mousedown', weg);
    return () => document.removeEventListener('mousedown', weg);
  }, [meerOpen]);
  useEffect(() => {
    if (!tpOpen) return undefined;
    const weg = (e) => { if (!e.target.closest?.('.pf-tpmenu')) setTpOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setTpOpen(false); };
    document.addEventListener('mousedown', weg); window.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', weg); window.removeEventListener('keydown', esc); };
  }, [tpOpen]);
  const teplannen = useMemo(() => {
    // Licht gehouden (dit loopt bij elke wijziging): per leverancier enkel de bestelregels tellen en de items op de kaart
    // via hun herkomst, in één doorloop over de kaart.
    const els = new Map((f.elementen || []).map((e) => [e.id, e]));
    const opKaart = new Map();
    for (const i of f.items || []) {
      if (!i.element_id) continue;
      const h = herkomstVan(i, els.get(i.element_id)).toLowerCase(); if (!h) continue;
      if (!opKaart.has(h)) opKaart.set(h, []); opKaart.get(h).push(i.id);
    }
    const uit = [];
    for (const sl of f.d.site_leveranciers || []) {
      const lv = levMap.get(sl.leverancier_id); if (!lv) continue;
      const regels = (f.d.bestelregels || []).filter((r) => r.site_leverancier_id === sl.id && r.wat);
      const ids = opKaart.get(lv.naam.toLowerCase()) || [];
      if (!regels.length && !ids.length) continue;
      for (const soortL of ['levering', 'ophaling']) {
        if ((f.d.leveringen || []).some((l) => l.site_leverancier_id === sl.id && l.soort === soortL)) continue;
        const sk = `${sl.id}:${soortL}`; if (tpWeg.has(sk)) continue;
        uit.push({ sk, sl, lv, soort: soortL, regels, ids });
      }
    }
    return uit.sort((a, b) => a.lv.naam.localeCompare(b.lv.naam, 'nl') || (a.soort === 'levering' ? -1 : 1));
  }, [f.d.site_leveranciers, f.d.leveringen, f.d.bestelregels, f.items, f.elementen, tpWeg]); // eslint-disable-line react-hooks/exhaustive-deps
  const verbergTp = (sk) => { const n = new Set(tpWeg); n.add(sk); setTpWeg(n); try { localStorage.setItem(`pf-tp-weg-${plan.id}`, JSON.stringify([...n])); } catch {} };
  const planIn = async (x) => {
    const c = uitSleutel(STANDAARD_DAG[x.soort]);
    const l = await f.voegToe('leveringen', { site_leverancier_id: x.sl.id, soort: x.soort, anker: c.anker, dag: c.dag, dagen: 1, vrije_dag: false, item_ids: x.ids });
    if (!l) return;
    const veld = x.soort === 'ophaling' ? 'ophaling_id' : 'levering_id';
    const echt = x.regels.filter((r) => !r[veld]).map((r) => r.id);
    if (echt.length) await f.wijzig('bestelregels', echt, { [veld]: l.id });
    setOpen(null); setLevOpen(l.id); setLevInstel(false);
    f.meld(`${x.soort === 'ophaling' ? 'Ophaling' : 'Levering'} van ${x.lv.naam} staat op ${dagNaam(plan, c.anker, c.dag)}. Kies de juiste dag en het uur in het paneel.`);
  };

  const personen = f.d.personen || [];
  const team = new Set((f.d.site_rollen || []).map((r) => r.persoon_id));
  const wieOpties = [...personen].sort((a, b) => (team.has(b.id) - team.has(a.id)) || a.naam.localeCompare(b.naam)).map((p) => ({ id: p.id, naam: p.naam, groep: team.has(p.id) ? 'Team van de site' : 'Anderen' }));
  const nNotities = (f.d.notities || []).filter((n) => n.tab === 'planning' && !n.klaar).length;
  const nFilters = [soortKeuze !== 'Alles' && !pagina, enkelOpen].filter(Boolean).length;

  const lOpen = levOpen ? leveringen.find((x) => levOpen.startsWith(x.id)) || null : null;
  // Een levering of ophaling opent in het paneel rechts (zoals een taak): bovenaan wat en waar, daaronder instellen.
  // Wisselen tussen levering en taak: een andere soort dan Levering of Ophaling maakt er een taak van.
  // Hangen er bestelregels aan, dan blijft de levering bestaan en staat ze samen met die taak op één regel.
  const wordtTaak = async (l, soortNaam) => {
    const lid = slMap.get(l.site_leverancier_id)?.leverancier_id || null;
    const t = await f.voegToe('taken', { titel: l.naam || levTitel(l), soort: soortNaam, wie_leverancier_id: lid, waar_tekst: l.wat || null });
    if (!t) return;
    await f.voegToe('taak_dagen', { taak_id: t.id, anker: l.anker, dag: l.dag, uur_van: l.uur_van || null, status: l.status || 'open' });
    const ids = (l.item_ids || []).filter(Boolean);
    if (ids.length) await f.voegToe('taak_koppelingen', ids.map((id) => ({ taak_id: t.id, soort: 'item', item_id: id })));
    if (regelsBij(l).length) await f.wijzig('leveringen', l.id, { taak_id: t.id, item_ids: [] });
    else await f.wis('leveringen', l.id);
    setLevOpen(null); setOpen(t.id);
    f.meld(regelsBij(l).length ? `Nu een taak (${soortNaam}). De bestelregels blijven aan de levering hangen, die mee op deze regel staat.` : `Nu een taak (${soortNaam}).`);
  };
  const zetLeverancier = async (l, levId) => {
    if (!levId) return;
    if (regelsBij(l).length) { f.meld('Er hangen bestelregels van deze leverancier aan. Verplaats ze eerst in de bestelling.'); return; }
    let sl = (f.d.site_leveranciers || []).find((r) => r.leverancier_id === levId);
    if (!sl) sl = await f.voegToe('site_leveranciers', { leverancier_id: levId });
    if (sl) await f.wijzig('leveringen', l.id, { site_leverancier_id: sl.id });
  };
  const soortKeuzes = [...new Set([...taken.map((t) => t.soort).filter(Boolean), 'Levering', 'Ophaling'])].sort((a, b) => a.localeCompare(b, 'nl')).map((n) => ({ id: n, naam: n }));
  const levOptiesAlle = [...(f.d.leveranciers || [])].sort((a, b) => a.naam.localeCompare(b.naam, 'nl')).map((x) => ({ id: x.id, naam: x.naam, groep: (f.d.site_leveranciers || []).some((r) => r.leverancier_id === x.id) ? 'Op deze site' : 'Andere leveranciers' }));

  // Een levering of ophaling opent in hetzelfde paneel als een taak: bovenaan het overzicht, onderaan Instellen (Wat, Wanneer, Wie, Waar).
  const levInhoud = (l) => { const rs = regelsBij(l); const tot = kanTot(l); const ni = levItemIds(l).length; const s = f.schrijven;
    const zetDag = (x) => { if (!x) return; const c = canoniek(plan, x.anker, x.dag); f.wijzig('leveringen', l.id, { anker: c.anker, dag: c.dag }); };
    const zetTot = (x) => {
      if (!x) return f.wijzig('leveringen', l.id, { dagen: 1, vrije_dag: false });
      const n = dagVerschil(plan, { anker: l.anker, dag: l.dag }, x) + 1;
      return f.wijzig('leveringen', l.id, n > 1 ? { dagen: n, vrije_dag: true } : { dagen: 1, vrije_dag: false });
    };
    const soortNu = l.soort === 'ophaling' ? 'Ophaling' : 'Levering';
    return (<div className="pf-levpaneel pf-levgelijk">
      <dl className="pf-overz">
        <div><dt>Wat</dt><dd><b>{l.naam || levTitel(l)}</b><span className="sub">{soortNu}</span></dd></div>
        <div><dt>Wanneer</dt><dd><span className="dag"><b>{dagNaam(plan, l.anker, l.dag)}</b>{l.uur_van && <span>{uurKort(l.uur_van)}</span>}{tot && <span className="sub">{kanTotTekst(plan, l)}</span>}</span></dd></div>
        <div><dt>Wie</dt><dd>{l.lev ? <span><b>{l.lev.naam}</b><span className="sub">leverancier</span></span> : <span className="leeg let">Geen leverancier</span>}</dd></div>
        <div><dt>Waar</dt><dd>{l.wat || ni ? <>{l.wat && <b>{l.wat}</b>}{ni > 0 && <span className="sub">{ni} {ni === 1 ? 'item' : 'items'} op de kaart</span>}</> : <span className="leeg">Geen plaats</span>}</dd></div>
      </dl>
      {(() => {
        // Wat de leverancier op dit moment brengt of ophaalt: de bestelregels van dit moment; anders de hele bestelling als houvast.
        const alle = (f.d.bestelregels || []).filter((x) => x.site_leverancier_id === l.site_leverancier_id && x.wat);
        // De elementen op de kaart van dit moment (bv. de tenten) horen er ook bij, per soort met hun aantal.
        const kaart = ni ? leverInhoud({ items: levItemIds(l) }, new Map((f.items || []).map((i) => [i.id, i])), new Map((f.elementen || []).map((e) => [e.id, e])), new Map((f.lagen || []).map((x) => [x.id, x])))
          .map((r, k) => ({ id: `kaart${k}`, wat: r.naam, aantal: r.aantal || (r.meter ? Math.round(r.meter) : null), eenheid: r.aantal ? 'st' : 'm' })) : [];
        const eigen = [...kaart, ...rs];
        // Enkel wat aan dit moment hangt; is er nog niets gekoppeld, dan zeggen we dat (niet de hele bestelling tonen).
        if (!eigen.length) return alle.length ? <div className="pf-levlijst"><b>{l.soort === 'ophaling' ? 'Wat ze ophalen' : 'Wat ze leveren'}</b><span className="pf-stil pf-klein">Nog niets aan dit moment gekoppeld.</span></div> : null;
        const lijst = eigen;
        return (
          <div className="pf-levlijst">
            <b>{l.soort === 'ophaling' ? 'Wat ze ophalen' : 'Wat ze leveren'}</b>
            <ul>{lijst.map((x) => <li key={x.id}><span className="n">{aantalTekst(x) ? `${aantalTekst(x)} ×` : '–'}</span><span>{x.wat}{x.opmerking ? <small> · {x.opmerking}</small> : null}</span></li>)}</ul>
          </div>
        );
      })()}
      {ni > 0 && <RijKaart plan={f.plan} items={f.items} lagen={f.lagen} elementen={f.elementen} ids={levItemIds(l)} details={regelDetails(l)} eigen />}
      {levInstel && <>
        <div className="pf-sectie">Instellen</div>
        <div className="pf-blok"><b>Wat</b>
          <label className="pf-veld"><span className="t-label">Naam</span><Bewaarveld klasse="t-veld" waarde={l.naam || ''} uit={!s} label="Naam in de planning" placeholder={levTitel(l)} onBewaar={(v) => f.wijzig('leveringen', l.id, { naam: v.trim() || null })} /></label>
          <label className="pf-veld"><span className="t-label">Soort</span><Keuze waarde={soortNu} opties={soortKeuzes} vrij nieuw="Nieuwe soort" tekst="" uit={!s} wisbaar={false} label="Soort" leeg="" placeholder="Kies een soort" style={{ width: '100%' }}
            onChange={(v) => { if (!v || v === soortNu) return; if (/^(levering|ophaling)$/i.test(v)) return f.wijzig('leveringen', l.id, { soort: v.toLowerCase() }); wordtTaak(l, v); }}
            onVrij={(v) => { const x = String(v || '').trim(); if (!x || x === soortNu) return; if (/^(levering|ophaling)$/i.test(x)) return f.wijzig('leveringen', l.id, { soort: x.toLowerCase() }); wordtTaak(l, x); }} /></label>
        </div>
        <div className="pf-blok"><b>Wanneer</b>
          <div className="pf-levwanneer">
            <label><span className="t-label">{l.soort === 'ophaling' ? 'Ophalen op' : 'Leveren op'}</span><DagKiezer plan={plan} anker={l.anker} dag={l.dag} uit={!s} metLabel={false} label="Dag" onChange={zetDag} /></label>
            <label><span className="t-label">Uur</span><Bewaarveld klasse="t-veld" waarde={uurKort(l.uur_van)} uit={!s} label="Uur" placeholder="08:00" onBewaar={(v) => { const u = leesUur(v); if (v && !u) return f.meld('Uur niet herkend, bv. 08:00'); f.wijzig('leveringen', l.id, { uur_van: u }); }} /></label>
            <label><span className="t-label">Kan tot en met (vrij)</span><DagKiezer plan={plan} leeg anker={tot?.anker ?? null} dag={tot?.dag ?? null} uit={!s} metLabel={false} label="Kan tot en met" min={{ anker: l.anker, dag: (Number(l.dag) || 0) + 1 }} onChange={zetTot} /></label>
          </div>
          <label className="pf-rij" style={{ flexWrap: 'nowrap' }}><span className="pf-stil">Status</span><StatusKeuze waarde={l.status} opties={STATUS_TAAK} uit={!s} label="Status" onChange={(v) => f.wijzig('leveringen', l.id, { status: v })} /></label>
        </div>
        <div className="pf-blok"><b>Wie</b>
          <label className="pf-veld"><span className="t-label">Leverancier</span><Keuze waarde={slMap.get(l.site_leverancier_id)?.leverancier_id || null} opties={levOptiesAlle} uit={!s} wisbaar={false} label="Leverancier" leeg="" placeholder="Zoek een leverancier…" style={{ width: '100%' }} onChange={(v) => zetLeverancier(l, v)} /></label>
        </div>
        <div className="pf-blok"><b>Waar</b>
          <label className="pf-veld"><span className="t-label">Plaats of opmerking</span><Bewaarveld klasse="t-veld" waarde={l.wat || ''} uit={!s} label="Plaats of opmerking" placeholder="bv. Hippodroom, over de tramsporen" onBewaar={(v) => f.wijzig('leveringen', l.id, { wat: v.trim() || null })} /></label>
          <span className="pf-stil pf-klein">Items aanduiden doe je op de kaart: item › Planning › bij deze {l.soort}.</span>
        </div>
        {s && (() => {
          // Samenvoegen: andere leveringen of ophalingen van dezelfde leverancier en soort worden één regel.
          const andere = leveringen.filter((x) => x.id !== l.id && x.site_leverancier_id === l.site_leverancier_id && x.soort === l.soort && !!x.werk === !!l.werk);
          const mogelijkeTaken = taken.filter((t) => !t.voorbereiding && dagen.some((d) => d.taak_id === t.id)).sort((a, b) => a.titel.localeCompare(b.titel, 'nl'));
          if (!andere.length && !mogelijkeTaken.length) return null;
          return (
            <div className="pf-blok"><b>Samenvoegen</b>
              <select className="t-veld" value="" aria-label="Samenvoegen met een andere levering of taak" onChange={async (e) => {
                if (e.target.value.startsWith('taak:')) {
                  const t = taken.find((x) => x.id === e.target.value.slice(5)); if (!t) return;
                  try { await leveringInTaak(l, t, dagen, f.d.taak_koppelingen || []); setLevOpen(null); f.meld(`${momentNaam(l)} staat nu samen met "${t.titel}" op één regel. Ze blijft in de bestelling en de leverfiche.`); await f.herlaad(); } catch (err) { f.meld(err?.message || 'Samenvoegen mislukt.'); }
                  return;
                }
                const bron = andere.find((x) => x.id === e.target.value); if (!bron) return;
                if (await f.rpc('leveringen_samenvoegen', { p_doel: l.id, p_bron: bron.id })) { f.meld(`Samengevoegd tot één regel op ${dagNaam(plan, l.anker, l.dag)}.`); await f.herlaad(); }
              }}>
                <option value="">Kies een taak of een andere levering…</option>
                {mogelijkeTaken.length > 0 && <optgroup label="Samen met een taak op één regel">{mogelijkeTaken.map((t) => { const d0 = dagen.find((d) => d.taak_id === t.id); return <option key={t.id} value={`taak:${t.id}`}>{t.titel} · {dagNaam(plan, d0.anker, d0.dag)}{d0.uur_van ? ` ${uurKort(d0.uur_van)}` : ''}</option>; })}</optgroup>}
                {andere.length > 0 && <optgroup label="Bij deze regel voegen (zelfde leverancier)">{andere.map((x) => <option key={x.id} value={x.id}>{x.naam || levTitel(x)} · {dagNaam(plan, x.anker, x.dag)}{x.uur_van ? ` ${uurKort(x.uur_van)}` : ''} · {levItemIds(x).length} items</option>)}</optgroup>}
              </select>
            </div>
          );
        })()}
        {s && <div className="pf-rij"><button className="t-knop klein gevaar" onClick={async () => {
          const n = rs.length;
          if (!(await bevestig(`${momentNaam(l)} verwijderen?${n || ni ? ` ${[n ? `${n} bestelregel${n === 1 ? '' : 's'}` : '', ni ? `${ni} item${ni === 1 ? '' : 's'} op de kaart` : ''].filter(Boolean).join(' en ')} ${n + ni === 1 ? 'is' : 'zijn'} dan niet meer ingepland.` : ''}`, { ok: 'Verwijderen', gevaar: true }))) return;
          const a2 = rs.filter((r) => r.levering_id === l.id).map((r) => r.id); const b2 = rs.filter((r) => r.ophaling_id === l.id).map((r) => r.id);
          if (a2.length) await f.wijzig('bestelregels', a2, { levering_id: null });
          if (b2.length) await f.wijzig('bestelregels', b2, { ophaling_id: null });
          await f.wis('leveringen', l.id); setLevOpen(null);
        }}>Verwijderen uit de planning</button></div>}
      </>}
      <button className={`pf-instelknop ${levInstel ? 'open' : ''}`} aria-expanded={levInstel} onClick={() => setLevInstel(!levInstel)}><span><span aria-hidden="true"><Icoon naam="tekenen" maat={14} /></span> Instellen</span><span aria-hidden="true">{levInstel ? <Icoon naam="chevronomlaag" maat={12} /> : <Icoon naam="chevronomhoog" maat={12} />}</span></button>
    </div>);
  };
  // Uurcel: begin en einde onder elkaar; een uur dat op een andere dag valt staat lichter. Geen uur = leeg.
  const uurCel = (van, tot, vanLicht = false, totLicht = false) => (
    <td className="pf-uur">{van && <span className={vanLicht ? 'pf-uurlicht' : ''}>{van}</span>}{tot && <small className={totLicht ? 'pf-uurlicht' : ''}>{tot}</small>}</td>
  );
  const soortKlas = (sn) => (soortKleur(f, sn) ? `pf-soortrij ${soortVol(f, sn) ? 'vol' : ''} ${soortVol(f, sn) === 'beide' ? 'streep' : ''}` : '');
  // Smalle rij in de kolommen van de tabel (balk-soorten en perioden): icoon, uur, soort + wat, waar, wie, rechts een korte noot.
  const bandRij = ({ key, sn, kop, uur, titel, waar, wie, noot, klaar, onKlik, eerste = true, laatste = true, extraKlas = '' }) => (
    <tr key={key} className={`pf-bandrij ${eerste ? 'eerste' : ''} ${laatste ? 'laatste' : ''} ${klaar ? 'klaar' : ''} ${soortKlas(sn)} ${extraKlas}`} style={soortKleur(f, sn) ? { '--soort': soortKleur(f, sn) } : undefined} onClick={onKlik}>
      <td className="pf-pijlcel"><span className="pf-bandik">{eerste && ik(sn)}</span></td>
      {uur}
      <td><span className="pf-bandwat"><span className="pf-bandsoort">{kop}</span><button className="pf-rijknop wat" onClick={(e) => { e.stopPropagation(); onKlik(); }}>{titel}</button></span></td>
      <td>{waar || ''}</td>
      <td>{wie || ''}</td>
      <td className="pf-bandnoot">{noot || ''}</td>
    </tr>
  );
  const rijVan = (r) => {
    if (r.soort === 'volgroep') {
      return r.rijen.map((x, i) => {
        const tot = uurKort(x.d.uur_tot); const nacht = !!(x.d.uur_van && tot && tot < uurKort(x.d.uur_van));
        return bandRij({
          key: `vg${x.d.id}${x.vervolg ? 'v' : ''}${r.k}`, sn: r.naam, kop: i === 0 ? r.naam : '', eerste: i === 0, laatste: i === r.rijen.length - 1, klaar: x.d.status === 'klaar',
          uur: uurCel(uurKort(x.d.uur_van), tot, !!x.vervolg, nacht && !x.vervolg),
          titel: x.t.titel.replace(new RegExp(`^(start\\s+)?${r.naam}\\s*`, 'i'), '') || x.t.titel,
          waar: waarTekst(x.t, f).tekst, wie: wieTekst(x.t, x.d, f),
          onKlik: () => { setLevOpen(null); setOpen(x.t.id); },
        });
      });
    }
    if (r.soort === 'levering') {
      const l = r.l; const lk = `${l.id}-${r.n || 0}`; const isOpen = levOpen === lk; const waar = levWaar(l);
      return [
        <tr key={`l${lk}`} className={`${isOpen ? 'gekozen' : ''} ${l.status === 'klaar' ? 'klaar' : ''} ${soortKleur(f, 'Levering') ? `pf-soortrij ${soortVol(f, 'Levering') ? 'vol' : ''} ${soortVol(f, 'Levering') === 'beide' ? 'streep' : ''}` : ''}`} style={soortKleur(f, 'Levering') ? { '--soort': soortKleur(f, 'Levering') } : undefined}><td className="pf-pijlcel"><span className="pf-vakjes"><span /></span></td>{uurCel(r.uur, uurKort(l.uur_tot))}
          <td><span className="pf-watkop">{ik('Levering') || <span className={`pf-soortik ${l.werk ? 'werk' : 'lev'}`} aria-hidden="true" />}<button className="pf-rijknop wat" aria-expanded={isOpen} title="Openen in het paneel" onClick={() => { setOpen(null); setLevOpen(isOpen ? null : lk); }}>{l.naam || levTitel(l)}</button></span>
            {(l.naam || l.wat || kanTotTekst(plan, l)) && <small style={{ color: 'var(--t-tekst)' }}>{[l.naam && levTitel(l), kanTotTekst(plan, l), l.wat].filter(Boolean).join(' · ')}</small>}
            </td>
          <td>{waar || (levItemIds(l).length ? <span className="pf-stil">{levItemIds(l).length} {levItemIds(l).length === 1 ? 'item' : 'items'} op de kaart</span> : l.werk || regelsBij(l).length ? <span className="pf-stil">–</span> : <span className="pf-stil">Leverpunt ontbreekt</span>)}</td>
          <td>{l.lev?.naam && naar ? <button className="pf-link" onClick={() => naar('leveranciers', { lev: l.site_leverancier_id })}>{l.lev.naam}</button> : l.lev?.naam}</td>
          <td><StatusKeuze waarde={l.status} opties={STATUS_TAAK} uit={!f.schrijven} label="Status levering" onChange={(v) => f.wijzig('leveringen', l.id, { status: v })} /></td></tr>,
      ];
    }
    const { t, d } = r; const w = waarTekst(t, f); const wie = wieTekst(t, d, f); const cw = r.vervolg ? '' : crewWie(d);
    const meer = dagen.filter((x) => x.taak_id === t.id).length;
    
    return [
      <tr key={`${d.id}${r.vervolg ? 'v' : ''}`} className={`${r.vervolg ? 'vervolg' : ''} ${sel.has(d.id) || open === t.id ? 'gekozen' : ''} ${d.status === 'klaar' ? 'klaar' : ''} ${soortKleur(f, t.soort) ? `pf-soortrij ${soortVol(f, t.soort) ? 'vol' : ''} ${soortVol(f, t.soort) === 'beide' ? 'streep' : ''}` : ''}`} style={soortKleur(f, t.soort) ? { '--soort': soortKleur(f, t.soort) } : undefined}>
        <td className="pf-pijlcel"><span className="pf-vakjes">{f.schrijven ? <input type="checkbox" checked={sel.has(d.id)} onChange={() => kies(d.id)} aria-label="Selecteren" /> : <span />}</span></td>
        {r.vervolg ? uurCel(uurKort(d.uur_van), uurKort(d.uur_tot), true, false) : uurCel(r.uur, uurKort(d.uur_tot), false, !!(r.uur && uurKort(d.uur_tot) && uurKort(d.uur_tot) < r.uur))}
        <td><span className="pf-watkop">{ik(t.soort) || <span className="pf-soortik taak" aria-hidden="true" />}<button className="pf-rijknop wat" onClick={() => { setLevOpen(null); setOpen(t.id); }}>{t.titel}</button></span>
          <small>{[t.soort, t.relatie === 'afbraak' && 'afbraak', meer > 1 && `${meer} dagen`, ...levBijTaak(t).map((l) => `met ${momentNaam(l).toLowerCase()} ${l.lev?.naam || ''}`.trim())].filter(Boolean).join(' · ')}</small>
          </td>
        <td>{w.tekst ? <span className={w.verloren ? 'pf-let' : ''}>{w.tekst}{w.verloren && <small>koppeling met de kaart verloren</small>}</span> : <span className="pf-stil">–</span>}</td>
        <td className={wie || cw ? '' : 'pf-let'}>{wie || (cw ? '' : 'Niemand')}{cw && <span className="pf-crewwie"><span className="pf-crewik" aria-hidden="true"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20v-.5A6.5 6.5 0 0 1 15.5 19.5v.5" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7" /><path d="M18.5 14.5a6.5 6.5 0 0 1 3 5.5v.5" /></svg></span>{cw}</span>}</td>
        <td><StatusKeuze waarde={d.status} opties={STATUS_TAAK} label={`Status van ${t.titel}`} uit={!f.schrijven}
          onChange={(v) => f.wijzig('taak_dagen', d.id, { status: v, klaar_op: v === 'klaar' ? new Date().toISOString() : null })} /></td>
      </tr>,
    ];
  };

  const td = useTodos({ f, actief: sub === 'todo' });
  const vb = useVoorbereiding({ f, actief: sub === 'voorbereiding', onOpen: (id) => setOpen(id), onNieuw: (id) => { if (id) { setNieuwId(id); setOpen(id); } } });
  const taakVolg = [...new Set(groepen.flatMap((g) => g.rijen).filter((r) => r.soort === 'taak').map((r) => r.t.id))];
  const stapTaak = (n) => { const i = taakVolg.indexOf(open); const v = taakVolg[i + n]; if (v) setOpen(v, { vervang: true }); };
  const balk = selIds.length > 0 && f.schrijven && lijstWeer ? (
    <div className="pf-planbalk sel" role="toolbar" aria-label="Acties op de selectie">
      <b>{selIds.length} geselecteerd</b>
      {STATUS_TAAK.map(([k, n]) => <button key={k} className="pf-bknop" onClick={() => bulk.status(k)}>{n}</button>)}
      <span className="sep" />
      <Keuze waarde={null} opties={wieOpties} label="Wie toewijzen" leeg="Wie…" placeholder="Wie…" wisbaar={false} klasse="pf-bsel" style={{ width: 150 }} onChange={bulk.wie} />
      <span className="sep" />
      <button className="pf-bknop" onClick={() => bulk.schuif(-1)} title="Een dag vroeger">− 1 dag</button>
      <button className="pf-bknop" onClick={() => bulk.schuif(1)} title="Een dag later">+ 1 dag</button>
      <span className="pf-bdag"><DagKiezer plan={plan} anker={null} dag={null} metLabel={false} label="Naar een dag" onChange={bulk.naar} /></span>
      <span className="sep" />
      <button className="pf-bknop" onClick={bulk.weg}>Verwijderen</button>
      <span style={{ flex: 1 }} />
      <button className="pf-bknop" onClick={() => setSel(new Set())} aria-label="Selectie wissen"><Icoon naam="sluit" maat={14} /></button>
    </div>
  ) : (
    <div className="pf-planbalk">
      <Seg waarde={sub} onChange={(v) => { setSub(v); setSel(new Set()); }} label="Onderdeel" opties={[['opbouw', 'Opbouw tot afbraak'], ...paginas.map((x) => [`s:${x}`, x]), ['voorbereiding', 'Voorbereiding'], ['todo', 'To-do']]} />
      {vb.knoppen}
      {td.knoppen}
      {lijstWeer && <>
        <Zoek waarde={zoek} onChange={setZoek} placeholder="Zoek taak, wie of waar" />
        <span className="pf-filterwrap" ref={filterRef}>
          <button className={`t-knop ${nFilters ? 'aan' : ''}`} aria-expanded={filterOpen} onClick={() => setFilterOpen(!filterOpen)}>Filter{nFilters ? ` · ${nFilters}` : ''}</button>
          {filterOpen && <div className="pf-filterpop" role="dialog" aria-label="Filter" style={{ width: 360 }}>
            <span className="t-label">Soort</span>
            <div className="pf-ooglijst">
              {soorten.filter((x) => x !== 'Alles').map((x) => { const weg = soortWeg.has(x); const k = soortKleur(f, x); return (
                <div key={x} className={`${weg ? 'weg' : ''} ${soort === x ? 'solo' : ''}`}>
                  <button type="button" className="oog" aria-pressed={!weg} aria-label={weg ? `${x} tonen` : `${x} verbergen`} title={weg ? 'Tonen' : 'Verbergen'} onClick={() => { const n = new Set(soortWeg); if (weg) n.delete(x); else n.add(x); setSoortWeg(n); }}><Icoon naam={weg ? 'oogdicht' : 'oog'} maat={18} /></button>
                  <button type="button" className="naam" aria-pressed={soort === x} title={soort === x ? 'Weer alle soorten tonen' : 'Enkel deze soort tonen'} onClick={() => setSoort(soort === x ? 'Alles' : x)}>{ik(x) || <i style={{ background: k || '#C9CFDA' }} />}<span>{x}</span>{soort === x && <small>enkel deze</small>}</button>
                </div>
              ); })}
            </div>
            <label className="pf-rij" style={{ gap: 8 }}><input type="checkbox" checked={enkelOpen} onChange={() => setEnkelOpen(!enkelOpen)} /> Enkel wat nog open is</label>
            <label className="pf-rij" style={{ gap: 8 }}><input type="checkbox" checked={legeDagen} onChange={() => setLegeDagen(!legeDagen)} /> Lege dagen tonen</label>
            {soorten.length > 1 && <>
              <button className="t-knop klein" style={{ marginTop: 6 }} onClick={() => { setSoortPop(true); }}>Soorten instellen…</button>
            </>}
          </div>}
        </span>
        {vandaagK && <span className="pf-knoppen"><button className="t-knop" onClick={() => naarDag(vandaagK)}>Vandaag</button></span>}
        <button className={`t-knop ${dbOpen ? 'aan' : ''}`} onClick={() => setDbOpen(true)} title="Draaiboek als PDF">PDF</button>
        {crewAan && <CrewKeuze f={f} />}
      </>}
      {sub !== 'voorbereiding' && sub !== 'todo' && <div className="pf-vul" />}
      {lijstWeer && teplannen.length > 0 && (
        <span className="pf-levmenu pf-tpmenu">
          <button className={`t-knop ${tpOpen ? 'aan' : ''}`} aria-expanded={tpOpen} title="Leveranciers met materiaal maar zonder levering of ophaling" onClick={() => setTpOpen(!tpOpen)}>Nog in te plannen <span className="pf-tpbol">{teplannen.length}</span></button>
          {tpOpen && <div className="pf-levpop pf-teplannen" role="dialog" aria-label="Nog in te plannen">
            <span className="pf-stil pf-klein">Materiaal in de bestelling of op de kaart, maar nog geen levering of ophaling.</span>
            <ul>
              {teplannen.map((x) => (
                <li key={x.sk}>
                  <span className={`pf-soortik ${x.soort === 'ophaling' ? 'oph' : 'lev'}`} aria-hidden="true" />
                  <span className="t"><b>{x.soort === 'ophaling' ? 'Ophaling' : 'Levering'} · {x.lv.naam}</b>
                    <small>{x.regels.length ? `${x.regels.length} ${x.regels.length === 1 ? 'regel' : 'regels'}` : 'geen bestelregels'}{x.ids.length ? ` · ${x.ids.length} op de kaart` : ''}</small></span>
                  {f.schrijven && <button className="t-knop klein hoofd" onClick={() => { setTpOpen(false); planIn(x); }}>Inplannen</button>}
                  {f.schrijven && <button className="t-knop klein stil" title="Niet nodig voor deze site (enkel voor jou op dit toestel)" aria-label="Niet nodig" onClick={() => verbergTp(x.sk)}><Icoon naam="sluit" maat={14} /></button>}
                </li>
              ))}
            </ul>
          </div>}
        </span>
      )}
      {sub !== 'voorbereiding' && sub !== 'todo' && <span className="pf-levmenu pf-meermenu">
        <button className={`t-knop ${meerOpen || notOpen ? 'aan' : ''}`} aria-expanded={meerOpen} aria-label="Meer" title="Meer" onClick={() => setMeerOpen(!meerOpen)}><Icoon naam="meer" maat={14} />{nNotities ? <span className="pf-tpbol" style={{ marginLeft: 6, background: '#6B7280' }}>{nNotities}</span> : null}</button>
        {meerOpen && <div className="pf-levpop pf-meerpop" role="menu">
          {lijstWeer && <button role="menuitem" onClick={() => { setMeerOpen(false); naarDag(wedK); }}>Naar de wedstrijd</button>}
          <button role="menuitem" onClick={() => { setMeerOpen(false); setNotOpen(!notOpen); }}>Notities{nNotities ? ` · ${nNotities} open` : ''}</button>
          {lijstWeer && <span className="pf-stil pf-klein" style={{ padding: '4px 10px' }}>{takenTotaal.length} taken · {nOpen} open</span>}
        </div>}
      </span>}
      {lijstWeer && f.schrijven && <button className="t-knop hoofd" onClick={() => nieuweTaak()}><Icoon naam="plus" maat={14} /> Taak</button>}
    </div>
  );

  return (
    <div className={`pf-plan ${open || notOpen || lOpen ? 'met-paneel' : ''}`} ref={romp} style={lijstWeer && hoogte ? { height: hoogte } : undefined}>
      {balk}
      {!wedstrijd(plan) && <div className="t-melding let-op">De wedstrijddag van deze site is nog niet ingesteld (tab Instellingen). Dagen staan voorlopig als D-2, D, D+1 zonder datum.</div>}

      {f.schrijven && dubbel.length > 0 && <div className="pf-dubbel">{dubbel.map((g) => (
        <div key={g[0].id} className="pf-dubbel-rij">
          <span><b>{g[0].lev?.naam || 'Deze leverancier'} heeft {g.length} {g[0].soort === 'ophaling' ? 'ophalingen' : 'leveringen'} op {dagNaam(plan, g[0].anker, g[0].dag)}{g[0].uur_van ? ` · ${uurKort(g[0].uur_van)}` : ''}</b>
            <span>{g.map((l) => `${l.naam || momentNaam(l)} (${(l.item_ids || []).length})`).join(', ')}. Zelfde leverancier, dag en uur: waarschijnlijk één rit.</span></span>
          <button className="t-knop klein zwart" onClick={() => voegDubbelSamen(g)}>Samenvoegen ({g.reduce((n, l) => n + (l.item_ids || []).length, 0)})</button>
          <button className="t-knop klein" onClick={() => laatApart(g)}>Apart laten</button>
        </div>
      ))}</div>}
      {lijstWeer && <>
        {filterAan && <div className="pf-chiprij">
          {q && <button className="pf-chip aan" onClick={() => setZoek('')}>“{zoek.trim()}” <Icoon naam="sluit" maat={14} /></button>}
          {!pagina && soort !== 'Alles' && <button className="pf-chip aan" onClick={() => setSoort('Alles')}>{soort} <Icoon naam="sluit" maat={14} /></button>}
          {soortWeg.size > 0 && <button className="pf-chip aan" title={`Verborgen: ${[...soortWeg].join(', ')}. Klik om alles weer te tonen.`} onClick={() => setSoortWeg(new Set())}>{soortWeg.size} {soortWeg.size === 1 ? 'soort' : 'soorten'} verborgen <Icoon naam="sluit" maat={14} /></button>}
          {enkelOpen && <button className="pf-chip aan" onClick={() => setEnkelOpen(false)}>Enkel open <Icoon naam="sluit" maat={14} /></button>}
        </div>}
        <div className="pf-dagstrook" ref={strook} role="tablist" aria-label="Spring naar een dag" onWheel={(e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && strook.current) strook.current.scrollLeft += e.deltaY; }}>
          {lijst.map((x) => {
            const rs = perDag.get(x.k) || []; const o = rs.filter(openOp).length; const fs = fase(plan, x.anker, x.dag);
            return <button key={x.k} data-k={x.k} role="tab" aria-selected={actiefK === x.k} className={`${actiefK === x.k ? 'aan' : ''} ${fs} ${x.k === vandaagK ? 'vandaag' : ''} ${rs.length ? '' : 'leeg'}`} title={x.k === vandaagK ? 'Vandaag' : undefined} onClick={() => naarDag(x.k)}>
              <span>{x.datum ? x.datum.toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric' }) : label(plan, x.anker, x.dag)}</span>
              <small>{o ? <i>{o}</i> : null}</small>
            </button>;
          })}
        </div>
        <div className="pf-tabvak pf-planvak" ref={vak} onScroll={opScroll}>
          <table className="pf-tabel" style={{ minWidth: 860 }}>
            <thead><tr><th style={{ width: 52 }} /><th style={{ width: 64 }}>Uur</th><th>Wat</th><th style={{ width: '20%' }}>Waar</th><th style={{ width: '16%' }}>Wie</th><th style={{ width: 130 }}>Status</th></tr></thead>
            <tbody>
              {!groepen.length && <tr><td colSpan={6} className="pf-leeg">{filterAan ? 'Niets gevonden met deze filter.' : `Nog geen taken${f.schrijven ? '. Maak er een met + Taak.' : '.'}`}</td></tr>}
              {groepen.map(({ x, rijen: rs }, gi) => {
                const ids = rs.filter((r) => r.soort === 'taak').map((r) => r.d.id);
                const alle = ids.length > 0 && ids.every((id) => sel.has(id));
                const o = rs.filter(openOp).length; const fs = fase(plan, x.anker, x.dag);
                const iso = x.datum ? isoVan(plan, x.anker, x.dag) : null; const cd0 = crewDag(iso);
                const cd = cd0 && (cd0.stand.totaal || cd0.plaatsen.nodig) ? cd0 : null;
                return [
                  gi > 0 && <tr key={`s${x.k}`} className="pf-dagruimte" aria-hidden="true"><td colSpan={6} /></tr>,
                  <tr key={`g${x.k}`} ref={(el) => { if (el) dagRij.current.set(x.k, el); else dagRij.current.delete(x.k); }} className={`groep dag ${fs} ${rs.length ? '' : 'leeg'} ${x.k === vandaagK ? 'vandaag' : ''}`}><td colSpan={6}>
                    <span className="pf-dagkop">
                      <span className="pf-dagvak">{f.schrijven && ids.length > 0 && <input type="checkbox" checked={alle} onChange={() => setSel((s) => { const n = new Set(s); ids.forEach((id) => (alle ? n.delete(id) : n.add(id))); return n; })} aria-label="Hele dag selecteren" />}</span>
                      <b>{dagNaam(plan, x.anker, x.dag)}</b><span>{FASE_NAAM[fs]}</span>{x.k === vandaagK && <span className="t-pil">Vandaag</span>}
                      {rs.length ? <span>{rs.length} {rs.length === 1 ? 'regel' : 'regels'}{o ? ` · ${o} open` : ''}</span> : <span>niets gepland</span>}
                      <span className="pf-vul" />
                      {cd && <CrewDagKnop stand={cd.stand} plaatsen={cd.plaatsen} open={crewOpen.has(x.k)} onKlik={() => setCrewOpen((o) => { const n = new Set(o); if (n.has(x.k)) n.delete(x.k); else n.add(x.k); return n; })} />}
                      {f.schrijven && <button className="pf-dagplus" onClick={() => nieuweTaak(x.k)}><Icoon naam="plus" maat={14} /> taak</button>}
                    </span>
                  </td></tr>,
                  cd && crewOpen.has(x.k) && <tr key={`c${x.k}`} className="pf-crewrij"><td colSpan={6}><CrewDagStrook f={f} iso={iso} shiften={crewSh} stand={cd.stand} onTaak={(id) => { setLevOpen(null); setOpen(id); }} /></td></tr>,
                  ...periodeOp(x).map((pd) => {
                    const n = lijst.findIndex((y) => y.k === sleutel(pd.tot.anker, pd.tot.dag)) - lijst.findIndex((y) => y.k === sleutel(pd.van.anker, pd.van.dag)) + 1;
                    const i = lijst.findIndex((y) => y.k === x.k) - lijst.findIndex((y) => y.k === sleutel(pd.van.anker, pd.van.dag)) + 1;
                    const eerste = sleutel(pd.van.anker, pd.van.dag) === x.k; const laatste = sleutel(pd.tot.anker, pd.tot.dag) === x.k;
                    return bandRij({
                      key: `p${pd.t.id}${x.k}`, sn: pd.t.soort, kop: pd.t.soort || '', klaar: false,
                      uur: uurCel(pd.vanUur, pd.totUur, !eerste, !laatste),
                      titel: pd.t.titel, waar: pd.t.waar_tekst ? pd.t.waar_tekst.replace(/^[^·]*·\s*/, '') : '', wie: wieTekst(pd.t, pd.d0, f),
                      noot: n > 1 ? `dag ${i} van ${n}${laatste ? '' : ` · tot ${dagNaam(plan, pd.tot.anker, pd.tot.dag)}`}` : '',
                      onKlik: () => { setLevOpen(null); setOpen(pd.t.id); }, extraKlas: 'pf-periode2',
                    });
                  }),
                  ...rs.map(rijVan),
                ];
              })}
            </tbody>
          </table>
          <div className="pf-staart" style={{ height: Math.max(0, (hoogte || 600) - 320) }} aria-hidden="true" />
        </div>
      </>}

      {vb.inhoud}{td.inhoud}
      {dbOpen && !open && <DraaiboekExport f={f} onSluit={() => setDbOpen(false)} />}
      {notOpen && !open && <Paneel naast titel="Notities" sub="Planning" onSluit={() => setNotOpen(false)}><TabNotities f={f} tab="planning" /></Paneel>}
      {soortPop && (() => { const lijst = soorten.filter((x) => x !== 'Alles'); return (
        <SoortInstel soorten={lijst} inst={(x) => soortInst(f, x)} vol={(x) => soortVol(f, x)} verborgen={soortWeg} vast={['Levering']} uit={!f.schrijven} sub={f.event ? `Geldt voor alle sites van ${f.event.naam}.` : 'Geldt voor deze site.'}
          onKleur={(x, k, v) => f.soortKleurZet(x, k, v)} onZet={(x, patch) => f.soortZet(x, patch)}
          onVerberg={(x) => { const n = new Set(soortWeg); if (n.has(x)) n.delete(x); else n.add(x); setSoortWeg(n); }}
          onVolgorde={(x, dir) => { const i = lijst.indexOf(x); const j = i + dir; if (j < 0 || j >= lijst.length) return; const nw = [...lijst]; [nw[i], nw[j]] = [nw[j], nw[i]]; f.soortenWijzig((m) => { nw.forEach((naam, n) => { const k = naam.trim().toLowerCase(); m[k] = { ...(m[k] || {}), volgorde: n }; }); return m; }); }}
          onHernoem={async (x, nw) => { const n = await f.soortHernoem(x, nw); if (n !== false) { if (soort === x) setSoort(nw); f.meld(`${n} ${n === 1 ? 'taak' : 'taken'} van "${x}" naar "${nw}".`); } }}
          onSluit={() => setSoortPop(false)} />
      ); })()}
      {lOpen && !open && <Paneel naast titel={lOpen.naam || levTitel(lOpen)} sub={`${lOpen.soort === 'ophaling' ? 'Ophaling' : 'Levering'} · ${dagNaam(plan, lOpen.anker, lOpen.dag)}${lOpen.uur_van ? ` · ${uurKort(lOpen.uur_van)}` : ''}`} onSluit={() => setLevOpen(null)}
        voet={<><span style={{ flex: 1 }} /><button className="t-knop hoofd" onClick={() => setLevOpen(null)}>Klaar</button></>}>{levInhoud(lOpen)}</Paneel>}
      {open && <TaakPaneel key={open} naast f={f} taakId={open} instelOpen={open === nieuwId} nieuw={open === nieuwId} onLevering={(lid) => { setOpen(null); setNieuwId(null); setLevOpen(lid); setLevInstel(false); f.meld('Omgezet: deze regel is nu een levering of ophaling van die leverancier.'); }} onSluit={() => { setOpen(null); setNieuwId(null); }} vorige={sub === 'voorbereiding' ? (vb.volg.indexOf(open) > 0 ? () => setOpen(vb.volg[vb.volg.indexOf(open) - 1], { vervang: true }) : null) : lijstWeer && taakVolg.indexOf(open) > 0 ? () => stapTaak(-1) : null} volgende={sub === 'voorbereiding' ? (vb.volg.indexOf(open) >= 0 && vb.volg.indexOf(open) < vb.volg.length - 1 ? () => setOpen(vb.volg[vb.volg.indexOf(open) + 1], { vervang: true }) : null) : lijstWeer && taakVolg.indexOf(open) >= 0 && taakVolg.indexOf(open) < taakVolg.length - 1 ? () => stapTaak(1) : null} />}
    </div>
  );
}


