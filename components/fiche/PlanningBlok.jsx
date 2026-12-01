'use client';

// Planning van één item, een groep of een selectie op de kaart: wat er al gepland staat (levering,
// plaatsen, weghalen, ophaling, andere taken) en knoppen om er iets bij te zetten. Eén blok voor alle
// gevallen; "Alles in één keer" maakt de hele keten in één formulier. Alles komt in de fiche-planning.
import { useEffect, useMemo, useState } from 'react';
import { maps, foutTekst } from '../maps/db';
import { herkomstVan } from '../maps/stijl';
import { uitSleutel, sleutel as dagSleutel, leesUur, dagNaam } from './dagen';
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
  const maakLevering = async ({ soort, k, uur, levId }) => {
    const keuze = levKeuze.find((x) => x.l.id === levId) || levKeuze[0]; if (!keuze) throw new Error('Deze items hebben geen leverancier.');
    const dk = uitSleutel(k); const u = leesUur(uur); if (uur && !u) throw new Error('Uur niet herkend, bv. 08:00');
    let sl = await maps().from('site_leveranciers').select('id').eq('plan_id', planId).eq('leverancier_id', keuze.l.id).maybeSingle();
    if (!sl.data) sl = fout(await maps().from('site_leveranciers').insert({ plan_id: planId, leverancier_id: keuze.l.id }).select('id').single());
    const mijn = items.filter((i) => klein(levNaam(i)) === klein(keuze.n)).map((i) => i.id);
    const al = fout(await maps().from('leveringen').select('id, item_ids, uur_van').eq('site_leverancier_id', sl.data.id).eq('soort', soort).eq('anker', dk.anker).eq('dag', dk.dag));
    const zelfde = (al.data || []).find((x) => !u || !x.uur_van || String(x.uur_van).slice(0, 5) === u);
    if (zelfde) {
      const samen = [...new Set([...(zelfde.item_ids || []), ...mijn])];
      if (samen.length !== (zelfde.item_ids || []).length || (u && !zelfde.uur_van)) fout(await maps().from('leveringen').update({ item_ids: samen, ...(u && !zelfde.uur_van ? { uur_van: u } : {}) }).eq('id', zelfde.id));
      return { id: zelfde.id, erbij: true, naam: keuze.l.naam, n: mijn.length };
    }
    const r = fout(await maps().from('leveringen').insert({ site_leverancier_id: sl.data.id, soort, ...dk, uur_van: u, item_ids: mijn }).select('id').single());
    return { id: r.data.id, erbij: false, naam: keuze.l.naam, n: mijn.length };
  };

  const start = (soort) => { setKeten(null); setMelding(''); setV({ titel: `${SOORT_NAAM[soort]} ${wat}`, k: STANDAARD_DAG[soort], uur: '', levId: levKeuze[0]?.l.id || '' }); setOpen(open === soort ? null : soort); };
  const bewaar = async () => {
    const isLev = open === 'levering' || open === 'ophaling';
    const r = isLev ? await maakLevering({ soort: open, k: v.k, uur: v.uur, levId: v.levId }) : await maakTaak({ soort: open, titel: v.titel.trim() || `${SOORT_NAAM[open]} ${wat}`, k: v.k, uur: v.uur });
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
  const startBewerk = (r) => { setOpen(null); setMelding(''); setBewerk(bewerk?.sleutel === rijSleutel(r) ? null : { sleutel: rijSleutel(r), r, titel: r.leveringId ? r.naam || '' : r.titel, enkel: true, k: r.anker == null ? STANDAARD_DAG[r.soort] || 'start:-1' : dagSleutel(r.anker, r.dag), uur: r.uur || '' }); };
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
      else fout(await maps().from('leveringen').insert({ site_leverancier_id: l.site_leverancier_id, soort: l.soort, ...dk, uur_van: u, item_ids: mijn, naam: bewerk.titel.trim() || null }));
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
    if (r.leveringId) fout(await maps().from('leveringen').update({ ...dk, uur_van: u, naam: bewerk.titel.trim() || null }).eq('id', r.leveringId));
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
  const veld = { flex: 1, minWidth: 0 };
  const andereTaken = (d?.taken || []).filter((t) => !t.voorbereiding && !regels.some((r) => r.taakId === t.id)).sort((a, b) => a.titel.localeCompare(b.titel, 'nl'));
  return (
    <div className="fm-sectie fm-planblok" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="fm-mat-lab">Planning{items.length > 1 ? ` van ${items.length} items` : ''}</div>
      {regels.map((r, i) => { const aan = bewerk?.sleutel === rijSleutel(r); return (
        <div key={`${rijSleutel(r)}-${i}`}>
          <div className="fm-planrij">
            <span className="bol" aria-hidden="true" style={{ background: SOORT_KLEUR[r.soort] }} />
            <span className="tekst"><b>{r.titel}</b><span>{wanneerTekst(p, r)}{r.n < items.length ? ` · ${r.n} van ${items.length} items` : ''}{r.status === 'klaar' ? ' · klaar' : ''}</span></span>
            {schrijven && <button className={`fm-knop klein${aan ? ' zwart' : ''}`} aria-expanded={aan} onClick={() => startBewerk(r)}>Aanpassen</button>}
          </div>
          {aan && (
            <div className="fm-planform" style={{ marginBottom: 6 }}>
              <input value={bewerk.titel} onChange={(e) => setBewerk({ ...bewerk, titel: e.target.value })} aria-label={r.leveringId ? 'Naam in de planning' : 'Titel in de planning'} placeholder={r.leveringId ? 'Naam, bv. Rijplaten Kinepolis' : ''} />
              <div style={{ display: 'flex', gap: 6 }}>
                <DagKiezer plan={p} {...uitSleutel(bewerk.k)} metLabel={false} onChange={(x) => setBewerk({ ...bewerk, k: dagSleutel(x.anker, x.dag) })} style={{ flex: 1, minWidth: 0 }} />
                <input value={bewerk.uur} onChange={(e) => setBewerk({ ...bewerk, uur: e.target.value })} placeholder="uur" aria-label="Uur" style={{ width: 64 }} />
              </div>
              {andereIn(r) > 0 && kanSplitsen(r) ? (
                <div role="radiogroup" aria-label="Voor welke items" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <label className="fm-vink"><input type="radio" name="plan-enkel" checked={!!bewerk.enkel} onChange={() => setBewerk({ ...bewerk, enkel: true })} />Enkel {items.length === 1 ? 'dit item' : `deze ${items.length} items`} (krijgen een eigen regel)</label>
                  <label className="fm-vink"><input type="radio" name="plan-enkel" checked={!bewerk.enkel} onChange={() => setBewerk({ ...bewerk, enkel: false })} />De hele regel, ook de andere items die eraan hangen</label>
                </div>
              ) : andereIn(r) > 0 ? <div className="fm-sub">De wijziging geldt voor de hele regel: deze items hangen er via hun groep of laag aan.</div> : null}
              <div className="fm-sub">{dagNaam(p, uitSleutel(bewerk.k).anker, uitSleutel(bewerk.k).dag)}</div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button className="fm-knop klein zwart" disabled={bezig} onClick={eenKeer(bewaarBewerk)}>{bezig ? 'Bezig…' : 'Bewaren'}</button>
                <button className="fm-knop klein" disabled={bezig} onClick={eenKeer(koppelLos)} title="Haalt deze items uit de regel; de regel zelf blijft staan">Loskoppelen</button>
                <button className="fm-knop klein" onClick={() => setBewerk(null)}>Annuleren</button>
                <a className="fm-knop klein" href={`/maps/${planId}/fiche?tab=planning`} style={{ textDecoration: 'none' }}>Open in de fiche</a>
              </div>
              {r.leveringId && (() => {
                const andere = (d?.leveringen || []).filter((x) => x.id !== r.leveringId && x.site_leverancier_id === r.slId && (x.soort === 'ophaling' ? 'ophaling' : 'levering') === r.soort);
                const taken = (d?.taken || []).filter((t) => !t.voorbereiding && (d.dagen || []).some((x) => x.taak_id === t.id)).sort((x, y) => (regels.some((q) => q.taakId === y.id) - regels.some((q) => q.taakId === x.id)) || x.titel.localeCompare(y.titel, 'nl'));
                if (!andere.length && !taken.length) return <div className="fm-sub">Een naam maakt er een eigen regel van in de planning; het blijft een {r.soort} in de bestelling en de leverfiche.</div>;
                return (
                  <label className="fm-sub">Samenvoegen tot één regel (blijft in de bestelling en de leverfiche)
                    <span style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                      <select value={bewerk.metLev || ''} onChange={(e) => setBewerk({ ...bewerk, metLev: e.target.value || null })} style={{ flex: 1, minWidth: 0 }}>
                        <option value="">Kies een taak of een andere {r.soort}…</option>
                        {taken.length > 0 && <optgroup label="Samen met een taak">{taken.map((t) => <option key={t.id} value={`taak:${t.id}`}>{t.titel}</option>)}</optgroup>}
                        {andere.length > 0 && <optgroup label={`Andere ${r.soort} van deze leverancier`}>{andere.map((x) => <option key={x.id} value={x.id}>{x.naam || SOORT_NAAM[r.soort]} · {dagNaam(p, x.anker, x.dag)}{x.uur_van ? ` ${String(x.uur_van).slice(0, 5)}` : ''} · {(x.item_ids || []).length} items</option>)}</optgroup>}
                      </select>
                      <button className="fm-knop klein" disabled={!bewerk.metLev || bezig} onClick={eenKeer(voegSamen)}>Samenvoegen</button>
                    </span>
                  </label>
                );
              })()}
            </div>
          )}
        </div>
      ); })}
      {d && !regels.length && <div className="fm-sub">Nog niets gepland voor {items.length > 1 ? 'deze items' : 'dit item'}.</div>}
      {regels.length > 0 && ontbreekt.length > 0 && <div className="fm-sub" style={{ color: '#B45309' }}>Nog niet gepland: {ontbreekt.map((s) => SOORT_NAAM[s].toLowerCase()).join(', ')}.</div>}
      {schrijven && <>
        {een && een.groep_id && groepAantal > 1 && <label className="fm-vink"><input type="checkbox" checked={heleGroep} onChange={() => setHeleGroep(!heleGroep)} />Voor de hele groep ({groepAantal} items)</label>}
        <div className="fm-planknoppen">
          {KETEN.map((s) => ((s === 'levering' || s === 'ophaling') && !levKeuze.length ? null
            : <button key={s} className={`fm-knop klein${open === s ? ' zwart' : ''}`} aria-expanded={open === s} onClick={() => start(s)}>+ {SOORT_NAAM[s]}</button>))}
        </div>
        {!levKeuze.length && <div className="fm-sub">Levering en ophaling: kies eerst een leverancier voor {items.length > 1 ? 'deze items' : 'dit item'}.</div>}
        {open && open !== 'keten' && (
          <div className="fm-planform">
            {open === 'levering' || open === 'ophaling'
              ? (levKeuze.length > 1
                ? <select value={v.levId || levKeuze[0].l.id} onChange={(e) => setV({ ...v, levId: e.target.value })} aria-label="Leverancier">{levKeuze.map((x) => <option key={x.l.id} value={x.l.id}>{x.l.naam} · {x.a} items</option>)}</select>
                : <b>{SOORT_NAAM[open]} van {levKeuze[0].l.naam}</b>)
              : <input value={v.titel} onChange={(e) => setV({ ...v, titel: e.target.value })} aria-label="Titel in de planning" />}
            <div style={{ display: 'flex', gap: 6 }}>
              <DagKiezer plan={p} {...uitSleutel(v.k)} metLabel={false} onChange={(x) => setV({ ...v, k: dagSleutel(x.anker, x.dag) })} style={veld} />
              <input value={v.uur} onChange={(e) => setV({ ...v, uur: e.target.value })} placeholder="uur" aria-label="Uur" style={{ width: 64 }} />
            </div>
            <div className="fm-sub">{dagNaam(p, uitSleutel(v.k).anker, uitSleutel(v.k).dag)}. Staat er die dag al zo'n regel, dan komen de items erbij.</div>
            <div style={{ display: 'flex', gap: 6 }}><button className="fm-knop klein zwart" disabled={bezig} onClick={eenKeer(bewaar)}>{bezig ? 'Bezig…' : 'Bewaren'}</button><button className="fm-knop klein" onClick={() => setOpen(null)}>Annuleren</button></div>
          </div>
        )}
        <button className={`fm-knop klein${open === 'keten' ? ' zwart' : ''}`} aria-expanded={open === 'keten'} onClick={startKeten}>Alles in één keer plannen</button>
        {open === 'keten' && keten && (
          <div className="fm-planform">
            <label className="fm-sub">Naam in de planning<input value={keten.naam} onChange={(e) => setKeten({ ...keten, naam: e.target.value })} style={{ display: 'block', width: '100%' }} /></label>
            {levKeuze.length > 1 && <select value={keten.levId} onChange={(e) => setKeten({ ...keten, levId: e.target.value })} aria-label="Leverancier">{levKeuze.map((x) => <option key={x.l.id} value={x.l.id}>{x.l.naam} · {x.a} items</option>)}</select>}
            {keten.stappen.map((s, i) => (
              <div key={i} className="fm-planstap">
                <label className="fm-vink" style={{ minWidth: 0 }}><input type="checkbox" checked={s.aan} onChange={() => zetStap(i, { aan: !s.aan })} />
                  {s.soort === 'taak'
                    ? <input value={s.titel || ''} onChange={(e) => zetStap(i, { titel: e.target.value })} placeholder="bv. Controle" aria-label="Naam van de stap" style={{ flex: 1, minWidth: 0 }} />
                    : <span>{SOORT_NAAM[s.soort]}{(s.soort === 'levering' || s.soort === 'ophaling') && levKeuze.length === 1 ? ` · ${levKeuze[0].l.naam}` : ''}</span>}
                </label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <DagKiezer plan={p} {...uitSleutel(s.k)} metLabel={false} uit={!s.aan} onChange={(x) => zetStap(i, { k: dagSleutel(x.anker, x.dag) })} style={veld} />
                  <input value={s.uur} disabled={!s.aan} onChange={(e) => zetStap(i, { uur: e.target.value })} placeholder="uur" aria-label={`Uur ${SOORT_NAAM[s.soort] || 'stap'}`} style={{ width: 64 }} />
                  {s.soort === 'taak' && <button className="fm-knop klein" aria-label="Stap weghalen" onClick={() => setKeten({ ...keten, stappen: keten.stappen.filter((_, j) => j !== i) })}>✕</button>}
                </div>
              </div>
            ))}
            <button className="fm-knop klein" onClick={() => setKeten({ ...keten, stappen: [...keten.stappen, { soort: 'taak', aan: true, titel: '', k: 'start:-1', uur: '' }] })}>+ Eigen stap</button>
            <div className="fm-sub">Elke aangevinkte stap wordt één regel in de planning. Weghalen en eigen stappen hangen aan Plaatsen.</div>
            <div style={{ display: 'flex', gap: 6 }}><button className="fm-knop klein zwart" disabled={bezig} onClick={eenKeer(bewaarKeten)}>{bezig ? 'Bezig…' : `${keten.stappen.filter((s) => s.aan).length} regels maken`}</button><button className="fm-knop klein" onClick={() => setOpen(null)}>Annuleren</button></div>
          </div>
        )}
        {andereTaken.length > 0 && <div style={{ display: 'flex', gap: 6 }}>
          <select value={bestaand} onChange={(e) => setBestaand(e.target.value)} aria-label="Bestaande taak" style={veld}><option value="">Of koppelen aan een bestaande taak…</option>{andereTaken.map((t) => <option key={t.id} value={t.id}>{t.titel}</option>)}</select>
          <button className="fm-knop klein" disabled={!bestaand || bezig} onClick={eenKeer(koppel)}>Koppelen</button>
        </div>}
      </>}
      {melding && <div className="fm-sub" role="status">{melding}</div>}
    </div>
  );
}
