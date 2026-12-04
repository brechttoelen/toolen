'use client';

// Planning van één item, een groep of een selectie op de kaart: wat er al gepland staat (levering,
// plaatsen, weghalen, ophaling, andere taken) en knoppen om er iets bij te zetten. Eén blok voor alle
// gevallen; "Alles in één keer" maakt de hele keten in één formulier. Alles komt in de fiche-planning.
import { useEffect, useMemo, useState } from 'react';
import { maps, foutTekst } from '../maps/db';
import { herkomstVan } from '../maps/stijl';
import { uitSleutel, sleutel as dagSleutel, leesUur, dagNaam, canoniek } from './dagen';
import { dagVerschil } from './bestelling';
import { DagKiezer } from './gedeeld';
import { usePlanning, planningVerouderd, regelsVoor, wanneerTekst, taakSoort, leveringInTaak, heeftSoort, SOORT_NAAM, SOORT_KLEUR, STANDAARD_DAG } from './itemPlanning';
import './fiche.css';

const KETEN = ['levering', 'plaatsen', 'weghalen', 'ophaling'];
const klein = (s) => String(s || '').trim().toLowerCase();

export default function PlanningBlok({ items, plan, schrijven, elementenMap = null, groepAantal = 0, groepNaam = '' }) {
  const planId = plan?.id || items[0]?.plan_id;
  const { d } = usePlanning(planId);
  const [levs, setLevs] = useState([]);
  const [open, setOpen] = useState(null); // 'plaatsen' | 'weghalen' | 'levering' | 'ophaling' | 'keten'
  const [v, setV] = useState({ titel: '', k: 'start:-1', uur: '', levId: '' });
  const [keten, setKeten] = useState(null);
  const [bestaand, setBestaand] = useState('');
  const [bewerk, setBewerk] = useState(null); // { sleutel, r, titel, k, uur }: een bestaande regel aanpassen
  const [heleGroep, setHeleGroep] = useState(true);
  const [bezig, setBezig] = useState(false);
  const [melding, setMelding] = useState('');
  const idsSleutel = items.map((x) => x.id).join(',');
  useEffect(() => { maps().from('leveranciers').select('id, naam').order('naam').then((r) => setLevs(r.data || [])); }, []);
  useEffect(() => { setOpen(null); setMelding(''); setKeten(null); setBewerk(null); }, [idsSleutel]);

  const p = d?.plan?.wedstrijd_van ? d.plan : plan || d?.plan || {};
  const regels = useMemo(() => regelsVoor(d, items), [d, idsSleutel]); // eslint-disable-line react-hooks/exhaustive-deps
  const een = items.length === 1 ? items[0] : null;
  const alsGroep = !!een && !!een.groep_id && groepAantal > 1 && heleGroep;
  // Naam voor titels: "5 × Rijplaat staal A", de naam van het item, of "5 items".
  const wat = useMemo(() => {
    const el = (i) => elementenMap?.get?.(i.element_id);
    if (een) return alsGroep ? `${groepNaam || een.naam || 'groep'} (${groepAantal})` : een.naam || el(een)?.naam || 'item';
    const namen = new Set(items.map((i) => el(i)?.naam || i.naam || ''));
    return namen.size === 1 && [...namen][0] ? `${items.length} × ${[...namen][0]}` : `${items.length} items`;
  }, [idsSleutel, alsGroep, groepNaam, groepAantal]); // eslint-disable-line react-hooks/exhaustive-deps

  // Leveranciers van deze items (herkomst op het item, anders die van het element).
  const levNaam = (i) => herkomstVan(i, elementenMap?.get?.(i.element_id)).trim();
  const levKeuze = useMemo(() => {
    const per = new Map(); for (const i of items) { const n = levNaam(i); if (n) per.set(n, (per.get(n) || 0) + 1); }
    return [...per.entries()].map(([n, a]) => ({ l: levs.find((x) => klein(x.naam) === klein(n)), n, a })).filter((x) => x.l);
  }, [idsSleutel, levs]); // eslint-disable-line react-hooks/exhaustive-deps

  const ontbreekt = d && !d.fout ? KETEN.filter((s) => !heeftSoort(regels, s) && (levKeuze.length || s === 'plaatsen' || s === 'weghalen')) : [];
  const eenKeer = (fn) => async () => { if (bezig) return; setBezig(true); setMelding(''); try { await fn(); } catch (e) { setMelding(foutTekst(e) || 'Bewaren mislukt.'); } finally { setBezig(false); planningVerouderd(planId); } };
  const fout = (r) => { if (r?.error) throw r.error; return r; };

  const koppelRijen = (taakId, bestaat = new Set()) => (alsGroep
    ? (bestaat.has(`g:${een.groep_id}`) ? [] : [{ taak_id: taakId, soort: 'groep', groep_id: een.groep_id, label: wat }])
    : items.filter((i) => !bestaat.has(i.id)).map((i) => ({ taak_id: taakId, soort: 'item', item_id: i.id, label: i.naam || null })));
  // Taak maken, of de items toevoegen aan een taak met dezelfde titel en soort op die dag (één regel in de planning).
  const maakTaak = async ({ soort, titel, k, uur, ouderId = null, leveringId = null }) => {
    const dk = uitSleutel(k); const u = leesUur(uur); if (uur && !u) throw new Error('Uur niet herkend, bv. 07:30');
    const zelfde = (d?.taken || []).find((t) => !t.voorbereiding && klein(t.titel) === klein(titel) && taakSoort(t) === soort
      && (d.dagen || []).some((x) => x.taak_id === t.id && x.anker === dk.anker && x.dag === dk.dag));
    if (zelfde) {
      const al = fout(await maps().from('taak_koppelingen').select('item_id, groep_id').eq('taak_id', zelfde.id));
      const rijen = koppelRijen(zelfde.id, new Set((al.data || []).map((x) => x.item_id || `g:${x.groep_id}`)));
      if (rijen.length) fout(await maps().from('taak_koppelingen').insert(rijen));
      return { id: zelfde.id, erbij: true };
    }
    const n = fout(await maps().from('taken').insert({ plan_id: planId, titel, ouder_id: ouderId, levering_id: leveringId,
      relatie: soort === 'weghalen' ? 'afbraak' : soort === 'taak' ? (ouderId ? 'vervolg' : null) : leveringId ? 'plaatsing' : null }).select('id').single());
    const [a, b] = await Promise.all([maps().from('taak_dagen').insert({ taak_id: n.data.id, ...dk, uur_van: u }), maps().from('taak_koppelingen').insert(koppelRijen(n.data.id))]);
    fout(a); fout(b);
    return { id: n.data.id, erbij: false };
  };
  // Levering of ophaling: één per leverancier, soort en dag; de items komen erbij.
  // "Kan tot en met": één bezoek, de dag is vrij tussen de gekozen dag en deze laatste dag.
  const vrijVelden = (k, tot) => { if (!tot) return { dagen: 1, vrije_dag: false }; const n = dagVerschil(p, uitSleutel(k), uitSleutel(tot)) + 1; return n > 1 ? { dagen: n, vrije_dag: true } : { dagen: 1, vrije_dag: false }; };
  // Verzet je de eerste dag, dan schuift "kan tot en met" even ver mee: de tweede dag ligt altijd na de eerste.
  const schuifTot = (oudK, nieuwK, tot) => { if (!tot) return ''; const n = Math.max(1, dagVerschil(p, uitSleutel(oudK), uitSleutel(tot))); const a = uitSleutel(nieuwK); const x = canoniek(p, a.anker, a.dag + n); return dagSleutel(x.anker, x.dag); };
  const kanTotVeld = (k, tot, zet, soort) => (
    <label className="fm-planlab">Kan tot en met (vrij)
      <DagKiezer plan={p} {...(tot ? uitSleutel(tot) : { anker: null, dag: null })} leeg metLabel={false} min={{ anker: uitSleutel(k).anker, dag: uitSleutel(k).dag + 1 }} onChange={(x) => zet(x ? dagSleutel(x.anker, x.dag) : '')} label="Kan tot en met" />
      <span className="fm-planhulp">{tot && vrijVelden(k, tot).vrije_dag ? `${soort === 'ophaling' ? 'Ophalen' : 'Leveren'} kan één keer, van ${dagNaam(p, uitSleutel(k).anker, uitSleutel(k).dag)} t/m ${dagNaam(p, uitSleutel(tot).anker, uitSleutel(tot).dag)}.` : 'Leeg laten als de dag vastligt.'}</span>
    </label>
  );
  const maakLevering = async ({ soort, k, uur, levId, tot = '' }) => {
    const keuze = levKeuze.find((x) => x.l.id === levId) || levKeuze[0]; if (!keuze) throw new Error('Deze items hebben geen leverancier.');
    const dk = uitSleutel(k); const u = leesUur(uur); if (uur && !u) throw new Error('Uur niet herkend, bv. 08:00');
    let sl = await maps().from('site_leveranciers').select('id').eq('plan_id', planId).eq('leverancier_id', keuze.l.id).maybeSingle();
    if (!sl.data) sl = fout(await maps().from('site_leveranciers').insert({ plan_id: planId, leverancier_id: keuze.l.id }).select('id').single());
    const mijn = items.filter((i) => klein(levNaam(i)) === klein(keuze.n)).map((i) => i.id);
    const al = fout(await maps().from('leveringen').select('id, item_ids, uur_van').eq('site_leverancier_id', sl.data.id).eq('soort', soort).eq('anker', dk.anker).eq('dag', dk.dag));
    const zelfde = (al.data || []).find((x) => !u || !x.uur_van || String(x.uur_van).slice(0, 5) === u);
    if (zelfde) {
      const samen = [...new Set([...(zelfde.item_ids || []), ...mijn])];
      if (samen.length !== (zelfde.item_ids || []).length || (u && !zelfde.uur_van) || tot) fout(await maps().from('leveringen').update({ item_ids: samen, ...(u && !zelfde.uur_van ? { uur_van: u } : {}), ...(tot ? vrijVelden(k, tot) : {}) }).eq('id', zelfde.id));
      return { id: zelfde.id, erbij: true, naam: keuze.l.naam, n: mijn.length };
    }
    const r = fout(await maps().from('leveringen').insert({ site_leverancier_id: sl.data.id, soort, ...dk, uur_van: u, item_ids: mijn, ...vrijVelden(k, tot) }).select('id').single());
    return { id: r.data.id, erbij: false, naam: keuze.l.naam, n: mijn.length };
  };

  // Bestaande leveringen of ophalingen van die leverancier: de items kunnen daar gewoon bij.
  const bestaandeLev = (soort, levId) => (d?.leveringen || []).filter((l) => l.soort === soort && d.slLev?.get(l.site_leverancier_id) === levId)
    .sort((a, b) => (a.anker === b.anker ? (a.dag - b.dag) : a.anker === 'start' ? -1 : 1));
  const bijBestaande = async (levId) => {
    const l = (d?.leveringen || []).find((x) => x.id === levId); if (!l) throw new Error('Die regel bestaat niet meer.');
    const keuze = levKeuze.find((x) => d.slLev?.get(l.site_leverancier_id) === x.l.id) || levKeuze[0];
    const mijn = items.filter((i) => klein(levNaam(i)) === klein(keuze.n)).map((i) => i.id);
    fout(await maps().from('leveringen').update({ item_ids: [...new Set([...(l.item_ids || []), ...mijn])] }).eq('id', l.id));
    return { naam: keuze.l.naam, l };
  };
  const start = (soort) => { setKeten(null); setMelding(''); setV({ titel: `${SOORT_NAAM[soort]} ${wat}`, k: STANDAARD_DAG[soort], uur: '', tot: '', levId: levKeuze[0]?.l.id || '', bij: '' }); setOpen(open === soort ? null : soort); };
  const bewaar = async () => {
    const isLev = open === 'levering' || open === 'ophaling';
    if (isLev && v.bij) {
      const { naam, l } = await bijBestaande(v.bij);
      setMelding(`Toegevoegd aan ${SOORT_NAAM[open].toLowerCase()} van ${naam} op ${dagNaam(p, l.anker, l.dag)}${l.uur_van ? ` · ${String(l.uur_van).slice(0, 5)}` : ''}.`);
      setOpen(null); return;
    }
    const r = isLev ? await maakLevering({ soort: open, k: v.k, uur: v.uur, levId: v.levId, tot: v.tot }) : await maakTaak({ soort: open, titel: v.titel.trim() || `${SOORT_NAAM[open]} ${wat}`, k: v.k, uur: v.uur });
    const dk = uitSleutel(v.k);
    setMelding(`${SOORT_NAAM[open]}${isLev ? ` van ${r.naam}` : ''} op ${dagNaam(p, dk.anker, dk.dag)}${r.erbij ? ': toegevoegd aan de bestaande regel.' : ' gemaakt.'}`);
    setOpen(null);
  };
  const koppel = async () => {
    if (!bestaand) return;
    const al = fout(await maps().from('taak_koppelingen').select('item_id, groep_id').eq('taak_id', bestaand));
    const rijen = koppelRijen(bestaand, new Set((al.data || []).map((x) => x.item_id || `g:${x.groep_id}`)));
    if (rijen.length) fout(await maps().from('taak_koppelingen').insert(rijen));
    setMelding(rijen.length ? 'Gekoppeld aan de taak.' : 'Deze items hingen al aan die taak.'); setBestaand('');
  };

  // ---------- Een bestaande regel aanpassen of loskoppelen ----------
  const rijSleutel = (r) => `${r.taakId || r.leveringId}:${r.dagId || ''}`;
  const startBewerk = (r) => { setOpen(null); setMelding(''); setBewerk(bewerk?.sleutel === rijSleutel(r) ? null : { sleutel: rijSleutel(r), r, titel: r.leveringId ? r.naam || '' : r.titel, enkel: true, k: r.anker == null ? STANDAARD_DAG[r.soort] || 'start:-1' : dagSleutel(r.anker, r.dag), uur: r.uur || '', tot: r.kanTot ? dagSleutel(r.kanTot.anker, r.kanTot.dag) : '', hadTot: !!r.kanTot }); };
  // Hangen er nog andere items aan deze regel dan de gekozen? Dan kun je enkel de gekozen items aanpassen (ze krijgen een eigen regel).
  const andereIn = (r) => {
    const ids = new Set(items.map((i) => i.id));
    if (r.leveringId) { const l = (d?.leveringen || []).find((x) => x.id === r.leveringId); return (l?.item_ids || []).filter((id) => !ids.has(id)).length + ((l?.laag_ids || []).length ? 1 : 0); }
    const k = (d?.koppelingen || []).filter((x) => x.taak_id === r.taakId);
    return k.filter((x) => (x.item_id ? !ids.has(x.item_id) : true)).length;
  };
  const kanSplitsen = (r) => {
    const ids = items.map((i) => i.id);
    if (r.leveringId) { const l = (d?.leveringen || []).find((x) => x.id === r.leveringId); return ids.some((id) => (l?.item_ids || []).includes(id)); }
    return (d?.koppelingen || []).some((x) => x.taak_id === r.taakId && x.item_id && ids.includes(x.item_id));
  };
  // Enkel de gekozen items naar een andere dag of een ander uur: ze gaan uit de regel en krijgen een eigen regel.
  const splitsAf = async () => {
    const { r } = bewerk; const ids = items.map((i) => i.id);
    if (r.leveringId) {
      const l = fout(await maps().from('leveringen').select('id, site_leverancier_id, soort, item_ids, naam').eq('id', r.leveringId).single()).data;
      const mijn = (l.item_ids || []).filter((id) => ids.includes(id));
      fout(await maps().from('leveringen').update({ item_ids: (l.item_ids || []).filter((id) => !ids.includes(id)) }).eq('id', l.id));
      const dk = uitSleutel(bewerk.k); const u = leesUur(bewerk.uur);
      const al = fout(await maps().from('leveringen').select('id, item_ids, uur_van').eq('site_leverancier_id', l.site_leverancier_id).eq('soort', l.soort).eq('anker', dk.anker).eq('dag', dk.dag).neq('id', l.id));
      const zelfde = (al.data || []).find((x) => (x.uur_van ? String(x.uur_van).slice(0, 5) : null) === (u || null));
      if (zelfde) fout(await maps().from('leveringen').update({ item_ids: [...new Set([...(zelfde.item_ids || []), ...mijn])] }).eq('id', zelfde.id));
      else fout(await maps().from('leveringen').insert({ site_leverancier_id: l.site_leverancier_id, soort: l.soort, ...dk, uur_van: u, item_ids: mijn, naam: bewerk.titel.trim() || null, ...vrijVelden(bewerk.k, bewerk.tot) }));
    } else {
      fout(await maps().from('taak_koppelingen').delete().eq('taak_id', r.taakId).in('item_id', ids));
      await maakTaak({ soort: r.soort, titel: bewerk.titel.trim() || r.titel, k: bewerk.k, uur: bewerk.uur });
    }
  };
  const bewaarBewerk = async () => {
    const { r } = bewerk; const dk = uitSleutel(bewerk.k); const u = leesUur(bewerk.uur); if (bewerk.uur && !u) throw new Error('Uur niet herkend, bv. 07:30');
    if (bewerk.enkel && andereIn(r) > 0 && kanSplitsen(r)) {
      await splitsAf();
      setMelding(`Enkel ${items.length === 1 ? 'dit item' : `deze ${items.length} items`} aangepast: ${dagNaam(p, dk.anker, dk.dag)}${u ? ` · ${u}` : ''}. De andere items blijven op hun regel.`); setBewerk(null); return;
    }
    if (r.leveringId) fout(await maps().from('leveringen').update({ ...dk, uur_van: u, naam: bewerk.titel.trim() || null, ...(bewerk.tot || bewerk.hadTot ? vrijVelden(bewerk.k, bewerk.tot) : {}) }).eq('id', r.leveringId));
    else {
      const t = bewerk.titel.trim(); if (t && t !== r.titel) fout(await maps().from('taken').update({ titel: t }).eq('id', r.taakId));
      if (r.dagId) fout(await maps().from('taak_dagen').update({ ...dk, uur_van: u }).eq('id', r.dagId));
      else { fout(await maps().from('taak_dagen').insert({ taak_id: r.taakId, ...dk, uur_van: u })); fout(await maps().from('taken').update({ voorbereiding: false }).eq('id', r.taakId)); }
    }
    setMelding(`Aangepast: ${dagNaam(p, dk.anker, dk.dag)}${u ? ` · ${u}` : ''}.`); setBewerk(null);
  };
  // Deze items uit de regel halen; de regel zelf blijft in de planning staan (voor de andere items).
  const koppelLos = async () => {
    const { r } = bewerk; const ids = items.map((i) => i.id);
    if (r.leveringId) {
      const l = fout(await maps().from('leveringen').select('item_ids').eq('id', r.leveringId).single());
      const rest = (l.data.item_ids || []).filter((id) => !ids.includes(id));
      if (rest.length === (l.data.item_ids || []).length) throw new Error('Deze items hangen via hun laag aan deze levering: pas dat aan in de fiche.');
      fout(await maps().from('leveringen').update({ item_ids: rest }).eq('id', r.leveringId));
    } else {
      const w = fout(await maps().from('taak_koppelingen').delete().eq('taak_id', r.taakId).in('item_id', ids).select('id'));
      if (!(w.data || []).length) throw new Error('Deze items hangen via hun groep of laag aan deze taak: pas dat aan in de fiche.');
    }
    setMelding(`Losgekoppeld van "${r.titel}". De regel blijft in de planning staan.`); setBewerk(null);
  };

  // Twee leveringen of ophalingen van dezelfde leverancier samenvoegen tot één regel. Het blijft een levering,
  // dus de bestelling en de leverfiche van de leverancier volgen mee.
  const voegSamen = async () => {
    if (!bewerk.metLev) return;
    if (bewerk.metLev.startsWith('taak:')) {
      // Samen met een taak op één regel; de levering blijft in de bestelling en de leverfiche.
      const t = (d?.taken || []).find((x) => x.id === bewerk.metLev.slice(5)); const l = (d?.leveringen || []).find((x) => x.id === bewerk.r.leveringId);
      if (!t || !l) return;
      await leveringInTaak(l, t, d.dagen, d.koppelingen);
      setMelding(`Staat nu samen met "${t.titel}" op één regel.`); setBewerk(null); return;
    }
    fout(await maps().rpc('leveringen_samenvoegen', { p_doel: bewerk.r.leveringId, p_bron: bewerk.metLev }));
    setMelding('Samengevoegd tot één regel.'); setBewerk(null);
  };

  // ---------- Alles in één keer ----------
  const startKeten = () => {
    setOpen(open === 'keten' ? null : 'keten'); setMelding('');
    setKeten({ naam: wat, levId: levKeuze[0]?.l.id || '', stappen: KETEN.filter((s) => levKeuze.length || s === 'plaatsen' || s === 'weghalen').map((s) => ({ soort: s, aan: !regels.some((r) => r.soort === s), k: STANDAARD_DAG[s], uur: '' })) });
  };
  const zetStap = (i, patch) => setKeten((kt) => ({ ...kt, stappen: kt.stappen.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));
  const bewaarKeten = async () => {
    const aan = keten.stappen.filter((s) => s.aan && (s.soort !== 'taak' || s.titel?.trim()));
    if (!aan.length) throw new Error('Vink minstens één stap aan.');
    for (const s of aan) if (s.uur && !leesUur(s.uur)) throw new Error('Uur niet herkend, bv. 07:30');
    const naam = keten.naam.trim() || wat; const st = (k) => aan.find((s) => s.soort === k);
    let levId = null; let plaatsId = null; let n = 0;
    if (st('levering')) { levId = (await maakLevering({ soort: 'levering', ...st('levering'), levId: keten.levId })).id; n++; }
    if (st('plaatsen')) { plaatsId = (await maakTaak({ soort: 'plaatsen', titel: `Plaatsen ${naam}`, ...st('plaatsen'), leveringId: levId })).id; n++; }
    if (st('weghalen')) { await maakTaak({ soort: 'weghalen', titel: `Weghalen ${naam}`, ...st('weghalen'), ouderId: plaatsId }); n++; }
    for (const s of aan.filter((x) => x.soort === 'taak')) { await maakTaak({ soort: 'taak', titel: `${s.titel.trim()} ${naam}`, k: s.k, uur: s.uur, ouderId: plaatsId }); n++; }
    if (st('ophaling')) { await maakLevering({ soort: 'ophaling', ...st('ophaling'), levId: keten.levId }); n++; }
    setMelding(`${n} ${n === 1 ? 'regel' : 'regels'} in de planning gezet voor ${naam}.`); setOpen(null); setKeten(null);
  };

  if (!planId) return null;
  const andereTaken = (d?.taken || []).filter((t) => !t.voorbereiding && !regels.some((r) => r.taakId === t.id)).sort((a, b) => a.titel.localeCompare(b.titel, 'nl'));
  // Dag en uur naast elkaar, met de weekdag en het D-label eronder.
  const dagUur = (k, uur, zetK, zetUur, uit = false, wat = '') => (
    <div className="fm-plandag">
      <label className="fm-planlab">Dag<DagKiezer plan={p} {...uitSleutel(k)} metLabel={false} uit={uit} onChange={(x) => zetK(dagSleutel(x.anker, x.dag))} label={`Dag ${wat}`.trim()} /></label>
      <label className="fm-planlab">Uur<input value={uur} disabled={uit} onChange={(e) => zetUur(e.target.value)} placeholder="08:00" aria-label={`Uur ${wat}`.trim()} /></label>
      <span className="fm-plandagnaam">{dagNaam(p, uitSleutel(k).anker, uitSleutel(k).dag)}</span>
    </div>
  );
  const knoppen = (onOk, okTekst, onNee) => (
    <div className="fm-planacties"><button className="fm-knop klein zwart" disabled={bezig} onClick={eenKeer(onOk)}>{bezig ? 'Bezig…' : okTekst}</button><button className="fm-knop klein" onClick={onNee}>Annuleren</button></div>
  );
  return (
    <div className="fm-sectie fm-planblok">
      <div className="fm-mat-lab">Planning{items.length > 1 ? ` van ${items.length} items` : ''}</div>
      {regels.map((r, i) => { const aan = bewerk?.sleutel === rijSleutel(r); const splitsbaar = aan && andereIn(r) > 0 && kanSplitsen(r); return (
        <div key={`${rijSleutel(r)}-${i}`} className={`fm-planregel${aan ? ' open' : ''}`}>
          <div className="fm-planrij">
            <span className="bol" aria-hidden="true" style={{ background: SOORT_KLEUR[r.soort] }} />
            <span className="tekst"><b>{r.titel}</b><span>{wanneerTekst(p, r)}{r.n < items.length ? ` · ${r.n} van ${items.length} items` : ''}{r.status === 'klaar' ? ' · klaar' : ''}</span></span>
            {schrijven && <button className="fm-planpen" aria-expanded={aan} aria-label={`${r.titel} aanpassen`} title="Aanpassen" onClick={() => startBewerk(r)}>{aan ? 'Sluiten' : 'Aanpassen'}</button>}
          </div>
          {aan && (
            <div className="fm-planform">
              <label className="fm-planlab">{r.leveringId ? 'Naam (vrij)' : 'Titel'}<input value={bewerk.titel} onChange={(e) => setBewerk({ ...bewerk, titel: e.target.value })} placeholder={r.leveringId ? 'bv. Rijplaten Kinepolis' : ''} /></label>
              {dagUur(bewerk.k, bewerk.uur, (k) => setBewerk({ ...bewerk, k, tot: schuifTot(bewerk.k, k, bewerk.tot) }), (uur) => setBewerk({ ...bewerk, uur }))}
              {r.leveringId && !r.taakId && kanTotVeld(bewerk.k, bewerk.tot, (tot) => setBewerk({ ...bewerk, tot }), r.soort)}
              {splitsbaar && (
                <div className="fm-planlab">Geldt voor
                  <div className="fm-plankeuze" role="radiogroup" aria-label="Voor welke items">
                    <button role="radio" aria-checked={!!bewerk.enkel} className={bewerk.enkel ? 'aan' : ''} onClick={() => setBewerk({ ...bewerk, enkel: true })}>{items.length === 1 ? 'Dit item' : `Deze ${items.length} items`}</button>
                    <button role="radio" aria-checked={!bewerk.enkel} className={!bewerk.enkel ? 'aan' : ''} onClick={() => setBewerk({ ...bewerk, enkel: false })}>Hele regel</button>
                  </div>
                  <span className="fm-planhulp">{bewerk.enkel ? 'Ze krijgen een eigen regel; de andere items blijven staan.' : 'Ook de andere items op deze regel schuiven mee.'}</span>
                </div>
              )}
              {!splitsbaar && andereIn(r) > 0 && <span className="fm-planhulp">Geldt voor de hele regel: deze items hangen er via hun groep of laag aan.</span>}
              {knoppen(bewaarBewerk, 'Bewaren', () => setBewerk(null))}
              <details className="fm-planmeer">
                <summary>Meer: loskoppelen, samenvoegen</summary>
                <div className="fm-planmeer-in">
                  {r.leveringId && (() => {
                    const andere = (d?.leveringen || []).filter((x) => x.id !== r.leveringId && x.site_leverancier_id === r.slId && (x.soort === 'ophaling' ? 'ophaling' : 'levering') === r.soort);
                    const taken = (d?.taken || []).filter((t) => !t.voorbereiding && (d.dagen || []).some((x) => x.taak_id === t.id)).sort((x, y) => (regels.some((q) => q.taakId === y.id) - regels.some((q) => q.taakId === x.id)) || x.titel.localeCompare(y.titel, 'nl'));
                    if (!andere.length && !taken.length) return null;
                    return (
                      <label className="fm-planlab">Samenvoegen tot één regel
                        <select value={bewerk.metLev || ''} onChange={(e) => setBewerk({ ...bewerk, metLev: e.target.value || null })}>
                          <option value="">Kies een taak of een andere {r.soort}…</option>
                          {taken.length > 0 && <optgroup label="Samen met een taak">{taken.map((t) => <option key={t.id} value={`taak:${t.id}`}>{t.titel}</option>)}</optgroup>}
                          {andere.length > 0 && <optgroup label={`Andere ${r.soort} van deze leverancier`}>{andere.map((x) => <option key={x.id} value={x.id}>{x.naam || SOORT_NAAM[r.soort]} · {dagNaam(p, x.anker, x.dag)}{x.uur_van ? ` ${String(x.uur_van).slice(0, 5)}` : ''} · {(x.item_ids || []).length} items</option>)}</optgroup>}
                        </select>
                        <span className="fm-planhulp">Blijft in de bestelling en de leverfiche.</span>
                      </label>
                    );
                  })()}
                  <div className="fm-planacties">
                    {r.leveringId && <button className="fm-knop klein" disabled={!bewerk.metLev || bezig} onClick={eenKeer(voegSamen)}>Samenvoegen</button>}
                    <button className="fm-knop klein" disabled={bezig} onClick={eenKeer(koppelLos)} title="Haalt deze items uit de regel; de regel zelf blijft staan">Loskoppelen</button>
                    <a className="fm-planpen" href={`/maps/${planId}/fiche?tab=planning`} style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>Open in de fiche ›</a>
                  </div>
                </div>
              </details>
            </div>
          )}
        </div>
      ); })}
      {d && !regels.length && <div className="fm-sub">Nog niets gepland voor {items.length > 1 ? 'deze items' : 'dit item'}.</div>}
      {regels.length > 0 && ontbreekt.length > 0 && <div className="fm-planmist">Nog niet gepland: {ontbreekt.map((s) => SOORT_NAAM[s].toLowerCase()).join(', ')}</div>}
      {schrijven && <>
        {een && een.groep_id && groepAantal > 1 && <label className="fm-vink"><input type="checkbox" checked={heleGroep} onChange={() => setHeleGroep(!heleGroep)} />Voor de hele groep ({groepAantal} items)</label>}
        <div className="fm-planknoppen">
          {KETEN.map((s) => ((s === 'levering' || s === 'ophaling') && !levKeuze.length ? null
            : <button key={s} className={`fm-knop klein${open === s ? ' zwart' : ''}`} aria-expanded={open === s} onClick={() => start(s)}>+ {SOORT_NAAM[s]}</button>))}
          <button className={`fm-knop klein breed${open === 'keten' ? ' zwart' : ''}`} aria-expanded={open === 'keten'} onClick={startKeten}>Alles in één keer plannen</button>
        </div>
        {!levKeuze.length && <span className="fm-planhulp">Levering en ophaling: kies eerst een leverancier voor {items.length > 1 ? 'deze items' : 'dit item'}.</span>}
        {open && open !== 'keten' && (
          <div className="fm-planform">
            {open === 'levering' || open === 'ophaling'
              ? (levKeuze.length > 1
                ? <label className="fm-planlab">Leverancier<select value={v.levId || levKeuze[0].l.id} onChange={(e) => setV({ ...v, levId: e.target.value, bij: '' })}>{levKeuze.map((x) => <option key={x.l.id} value={x.l.id}>{x.l.naam} · {x.a} items</option>)}</select></label>
                : <b className="fm-plantitel">{SOORT_NAAM[open]} van {levKeuze[0].l.naam}</b>)
              : <label className="fm-planlab">Titel<input value={v.titel} onChange={(e) => setV({ ...v, titel: e.target.value })} /></label>}
            {(open === 'levering' || open === 'ophaling') && (() => {
              const lijst = bestaandeLev(open, v.levId || levKeuze[0]?.l.id);
              if (!lijst.length) return null;
              return (
                <label className="fm-planlab">Bij een bestaande {open}
                  <select value={v.bij || ''} onChange={(e) => setV({ ...v, bij: e.target.value })}>
                    <option value="">Nee, een nieuwe {open}</option>
                    {lijst.map((l) => <option key={l.id} value={l.id}>{l.naam ? `${l.naam} · ` : ''}{dagNaam(p, l.anker, l.dag)}{l.uur_van ? ` · ${String(l.uur_van).slice(0, 5)}` : ''} · {(l.item_ids || []).length} items</option>)}
                  </select>
                </label>
              );
            })()}
            {!((open === 'levering' || open === 'ophaling') && v.bij) && <>
              {dagUur(v.k, v.uur, (k) => setV({ ...v, k, tot: schuifTot(v.k, k, v.tot) }), (uur) => setV({ ...v, uur }))}
              {(open === 'levering' || open === 'ophaling') && kanTotVeld(v.k, v.tot, (tot) => setV({ ...v, tot }), open)}
              <span className="fm-planhulp">Staat er die dag al zo'n regel, dan komen de items erbij.</span>
            </>}
            {knoppen(bewaar, 'Bewaren', () => setOpen(null))}
          </div>
        )}
        {open === 'keten' && keten && (
          <div className="fm-planform">
            <label className="fm-planlab">Naam in de planning<input value={keten.naam} onChange={(e) => setKeten({ ...keten, naam: e.target.value })} /></label>
            {levKeuze.length > 1 && <label className="fm-planlab">Leverancier<select value={keten.levId} onChange={(e) => setKeten({ ...keten, levId: e.target.value })}>{levKeuze.map((x) => <option key={x.l.id} value={x.l.id}>{x.l.naam} · {x.a} items</option>)}</select></label>}
            {keten.stappen.map((s, i) => (
              <div key={i} className={`fm-planstap${s.aan ? '' : ' uit'}`}>
                <div className="kop">
                  <label className="fm-vink"><input type="checkbox" checked={s.aan} onChange={() => zetStap(i, { aan: !s.aan })} aria-label={s.soort === 'taak' ? 'Eigen stap aan' : undefined} />
                    {s.soort !== 'taak' && <b>{SOORT_NAAM[s.soort]}{(s.soort === 'levering' || s.soort === 'ophaling') && levKeuze.length === 1 ? ` · ${levKeuze[0].l.naam}` : ''}</b>}
                  </label>
                  {s.soort === 'taak' && <input value={s.titel || ''} onChange={(e) => zetStap(i, { titel: e.target.value })} placeholder="Eigen stap, bv. Controle" aria-label="Naam van de stap" />}
                  {s.soort === 'taak' && <button className="fm-planpen" aria-label="Stap weghalen" onClick={() => setKeten({ ...keten, stappen: keten.stappen.filter((_, j) => j !== i) })}>✕</button>}
                </div>
                {s.aan && dagUur(s.k, s.uur, (k) => zetStap(i, { k }), (uur) => zetStap(i, { uur }), false, SOORT_NAAM[s.soort] || 'stap')}
              </div>
            ))}
            <button className="fm-knop klein" onClick={() => setKeten({ ...keten, stappen: [...keten.stappen, { soort: 'taak', aan: true, titel: '', k: 'start:-1', uur: '' }] })}>+ Eigen stap</button>
            <span className="fm-planhulp">Elke aangevinkte stap wordt één regel. Weghalen en eigen stappen hangen aan Plaatsen.</span>
            {knoppen(bewaarKeten, `${keten.stappen.filter((s) => s.aan).length} regels maken`, () => setOpen(null))}
          </div>
        )}
        {andereTaken.length > 0 && !open && !bewerk && (
          <div className="fm-plankoppel">
            <select value={bestaand} onChange={(e) => setBestaand(e.target.value)} aria-label="Bestaande taak"><option value="">Of koppel aan een bestaande taak…</option>{andereTaken.map((t) => <option key={t.id} value={t.id}>{t.titel}</option>)}</select>
            {bestaand && <button className="fm-knop klein" disabled={bezig} onClick={eenKeer(koppel)}>Koppelen</button>}
          </div>
        )}
      </>}
      {melding && <div className="fm-planmelding" role="status">{melding}</div>}
    </div>
  );
}
