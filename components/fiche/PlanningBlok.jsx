'use client';

import { Icoon } from '../maps/iconen';
// Planning van één item, een groep of een selectie op de kaart: wat er al gepland staat (levering,
// plaatsen, weghalen, ophaling, andere taken) en knoppen om er iets bij te zetten. Eén blok voor alle
// gevallen; "Alles in één keer" maakt de hele keten in één formulier. Alles komt in de fiche-planning.
import { useEffect, useMemo, useState } from 'react';
import { maps, foutTekst } from '../maps/db';
import { herkomstVan } from '../maps/stijl';
import { uitSleutel, sleutel as dagSleutel, leesUur, dagNaam, canoniek, datumVan, vanDatum, isoDag } from './dagen';
import { leverLijst, leverpuntVan, leverLabel, leverTitel, leverExtra, plekkenVan, plekVan, leveringenOp, wanneerTekst as leverWanneer, ophaalTekst as leverOphaal, isOpPlek, rittenOpPlek, samenTeVoegen } from '../maps/leverpunten';
import { dagVerschil } from './bestelling';
import { DagKiezer } from './gedeeld';
import { usePlanning, planningVerouderd, regelsVoor, wanneerTekst, taakSoort, leveringInTaak, alleMomenten, momentSleutel, SOORT_NAAM, STANDAARD_DAG } from './itemPlanning';
import { ZoekVeld, zoekPast } from '../ZoekVeld';
import './fiche.css';

const KETEN = ['levering', 'plaatsen', 'weghalen', 'ophaling'];
const klein = (s) => String(s || '').trim().toLowerCase();
// Leverpunten leven in de editor (plan.instellingen): het blok vraagt de editor om ze te openen of te wijzigen.
const leverActie = (detail) => { try { window.dispatchEvent(new CustomEvent('fm-lever', { detail })); } catch { /* geen venster */ } };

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
  const [over, setOver] = useState(null); // Planning overnemen: { zoek, gekozen: Set, van: naam of '' , kiest: bool }
  const idsSleutel = items.map((x) => x.id).join(',');
  useEffect(() => { maps().from('leveranciers').select('id, naam').order('naam').then((r) => setLevs(r.data || [])); }, []);
  useEffect(() => { setOpen(null); setMelding(''); setKeten(null); setBewerk(null); setOver(null); }, [idsSleutel]);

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
  const maakLevering = async ({ soort, k, uur, levId, tot = '', apart = false }) => {
    const keuze = levKeuze.find((x) => x.l.id === levId) || levKeuze[0]; if (!keuze) throw new Error('Deze items hebben geen leverancier.');
    const dk = uitSleutel(k); const u = leesUur(uur); if (uur && !u) throw new Error('Uur niet herkend, bv. 08:00');
    let sl = await maps().from('site_leveranciers').select('id').eq('plan_id', planId).eq('leverancier_id', keuze.l.id).maybeSingle();
    if (!sl.data) sl = fout(await maps().from('site_leveranciers').insert({ plan_id: planId, leverancier_id: keuze.l.id }).select('id').single());
    const mijn = items.filter((i) => klein(levNaam(i)) === klein(keuze.n)).map((i) => i.id);
    const al = fout(await maps().from('leveringen').select('id, item_ids, uur_van').eq('site_leverancier_id', sl.data.id).eq('soort', soort).eq('anker', dk.anker).eq('dag', dk.dag));
    const zelfde = apart ? null : (al.data || []).find((x) => !u || !x.uur_van || String(x.uur_van).slice(0, 5) === u);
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
    const lp = lpLijst.find((x) => x.levering_id === l.id || x.ophaling_id === l.id);
    if (lp) { leverActie({ actie: 'koppel', id: lp.id, ids: mijn, velden: {} }); setTimeout(() => planningVerouderd(planId), 3500); return { naam: keuze.l.naam, l }; }
    fout(await maps().from('leveringen').update({ item_ids: [...new Set([...(l.item_ids || []), ...mijn])] }).eq('id', l.id));
    return { naam: keuze.l.naam, l };
  };
  const start = (soort) => { setKeten(null); setMelding(''); setV({ titel: `${SOORT_NAAM[soort]} ${wat}`, k: STANDAARD_DAG[soort], uur: '', tot: '', levId: levKeuze[0]?.l.id || '', bij: (soort === 'levering' || soort === 'ophaling') ? bestaandeLev(soort, levKeuze[0]?.l.id)[0]?.id || '' : '', lp: '', apart: false }); setOpen(open === soort ? null : soort); };
  // Nieuwe levering op een dag waarop die leverancier al rijdt (zelfde soort): waarschijnlijk dezelfde rit.
  const botsing = () => { if (!(open === 'levering' || open === 'ophaling') || v.bij || v.lp) return null; const dk = uitSleutel(v.k); return bestaandeLev(open, v.levId || levKeuze[0]?.l.id).find((l) => l.anker === dk.anker && l.dag === dk.dag) || null; };
  const bewaar = async () => {
    const isLev = open === 'levering' || open === 'ophaling';
    if (isLev && v.lp === 'plek' && v.rit) {
      // Op de plek, bij een rit die die leverancier al heeft: zelfde moment, één plek erbij.
      const rit = lpLijst.find((l) => l.id === v.rit); if (!rit) throw new Error('Die levering bestaat niet meer.');
      leverActie({ actie: 'koppel', id: rit.id, ids: items.map((i) => i.id), velden: {} });
      setMelding(`Toegevoegd aan ${leverTitel(rit)}${leverWanneer(rit) ? ` · ${leverWanneer(rit)}` : ''}.`);
      setOpen(null); setTimeout(() => planningVerouderd(planId), 3500); return;
    }
    if (isLev && v.lp) {
      // Via een leverpunt: de elementen komen bij dat punt, dag en uur staan op het punt; de planning volgt vanzelf.
      const dk = uitSleutel(v.k); const u = leesUur(v.uur); if (v.uur && !u) throw new Error('Uur niet herkend, bv. 08:00');
      const dt = isoDag(datumVan(p, dk.anker, dk.dag)); const ids = items.map((i) => i.id);
      const ut = leesUur(v.uurTot); if (v.uurTot && !ut) throw new Error('Uur niet herkend, bv. 10:00');
      const tk = v.tot ? uitSleutel(v.tot) : null; const tt = tk ? isoDag(datumVan(p, tk.anker, tk.dag)) : '';
      const nieuwPunt = v.lp === 'plek' || v.lp === 'nieuw';
      const velden = { ...(nieuwPunt && v.lpNaam?.trim() ? { naam: v.lpNaam.trim() } : {}), ...(nieuwPunt && v.lpOpm?.trim() ? { opmerking: v.lpOpm.trim() } : {}), ...(nieuwPunt && v.lpContact?.trim() ? { contact: v.lpContact.trim() } : {}), ...(nieuwPunt && v.lpTel?.trim() ? { tel: v.lpTel.trim() } : {}), ...(open === 'ophaling' ? { ophaal_dag: dt, ophaal_uur: u || '', ophaal_uur_tot: ut || '', ophaal_dag_tot: tt } : { dag: dt, uur: u || '', uur_tot: ut || '', dag_tot: tt }) };
      if (v.lp === 'plek') leverActie({ actie: 'plek', ids, velden });
      else if (v.lp === 'nieuw') leverActie({ actie: 'nieuw', ids, velden, blijf: true });
      else if (v.eigen) leverActie({ actie: 'kopie', id: v.lp, ids, velden });
      else leverActie({ actie: 'koppel', id: v.lp, ids, velden });
      setMelding(v.lp === 'nieuw' ? 'Klik nu op de kaart waar het gelost wordt.' : `${SOORT_NAAM[open]} op ${dagNaam(p, dk.anker, dk.dag)}${u ? ` · ${u}` : ''} via het leverpunt. De regel staat zo meteen in de planning.`);
      setOpen(null); setTimeout(() => planningVerouderd(planId), 3500); return;
    }
    if (isLev && v.bij) {
      const { naam, l } = await bijBestaande(v.bij);
      setMelding(`Toegevoegd aan ${SOORT_NAAM[open].toLowerCase()} van ${naam} op ${dagNaam(p, l.anker, l.dag)}${l.uur_van ? ` · ${String(l.uur_van).slice(0, 5)}` : ''}.`);
      setOpen(null); return;
    }
    const bots = isLev ? botsing() : null;
    if (bots && !v.apart) {
      const { naam, l } = await bijBestaande(bots.id);
      setMelding(`Toegevoegd aan ${SOORT_NAAM[open].toLowerCase()} van ${naam} op ${dagNaam(p, l.anker, l.dag)}${l.uur_van ? ` · ${String(l.uur_van).slice(0, 5)}` : ''}.`);
      setOpen(null); return;
    }
    const r = isLev ? await maakLevering({ soort: open, k: v.k, uur: v.uur, levId: v.levId, tot: v.tot, apart: !!bots }) : await maakTaak({ soort: open, titel: v.titel.trim() || `${SOORT_NAAM[open]} ${wat}`, k: v.k, uur: v.uur });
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
  const startBewerk = (r) => { setOpen(null); setMelding(''); setBewerk(bewerk?.sleutel === rijSleutel(r) ? null : { sleutel: rijSleutel(r), r, titel: r.leveringId ? r.naam || '' : r.titel, enkel: false, k: r.anker == null ? STANDAARD_DAG[r.soort] || 'start:-1' : dagSleutel(r.anker, r.dag), uur: r.uur || '', uurTot: r.uurTot || '', tot: r.kanTot ? dagSleutel(r.kanTot.anker, r.kanTot.dag) : '', hadTot: !!r.kanTot }); };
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
  // Andere ritten van dezelfde leverancier en soort: daar kunnen de gekozen items rechtstreeks naartoe.
  const naarOpties = (r) => { const l = (d?.leveringen || []).find((x) => x.id === r.leveringId); if (!l) return []; return (d?.leveringen || []).filter((x) => x.id !== l.id && x.site_leverancier_id === l.site_leverancier_id && x.soort === l.soort).sort((a, b) => (a.anker === b.anker ? a.dag - b.dag : a.anker === 'start' ? -1 : 1)); };
  const heelAantal = (r) => { if (r.leveringId) { const l = (d?.leveringen || []).find((x) => x.id === r.leveringId); return (l?.item_ids || []).length; } return items.length + andereIn(r); };
  // Zelfde dag en uur als nu: enkel deze items afsplitsen verandert dan niets (geen stille tweede regel meer).
  const ongewijzigd = (r) => { if (!bewerk) return false; const k0 = r.anker == null ? null : dagSleutel(r.anker, r.dag); const u0 = String(r.uur || '').slice(0, 5); return bewerk.k === k0 && (leesUur(bewerk.uur) || '') === (leesUur(u0) || ''); };
  // Bestaat er bij die leverancier al een regel op de gekozen dag en het gekozen uur? Dan komen de items daarbij.
  const zelfdeRegel = (r) => { if (!bewerk || !r.leveringId) return null; const l = (d?.leveringen || []).find((x) => x.id === r.leveringId); if (!l) return null; const dk = uitSleutel(bewerk.k); const u = leesUur(bewerk.uur) || null;
    return (d?.leveringen || []).find((x) => x.id !== l.id && x.site_leverancier_id === l.site_leverancier_id && x.soort === l.soort && x.anker === dk.anker && x.dag === dk.dag && (x.uur_van ? String(x.uur_van).slice(0, 5) : null) === u) || null; };
  const splitsUitleg = (r) => { if (ongewijzigd(r)) return `Zelfde dag en uur als nu: er verandert niets. Kies een andere dag om ${items.length === 1 ? 'dit item' : `deze ${items.length}`} apart te zetten.`; const z = zelfdeRegel(r); return z ? `${items.length === 1 ? 'Dit item gaat' : `Deze ${items.length} gaan`} naar ${z.naam || SOORT_NAAM[r.soort]}: die rijdt al op die dag. Geen nieuwe regel.` : 'Ze krijgen een eigen regel; de andere items blijven staan.'; };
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
    if (bewerk.enkel && bewerk.naar && r.leveringId) {
      const doel = (d?.leveringen || []).find((x) => x.id === bewerk.naar); if (!doel) throw new Error('Die regel bestaat niet meer.');
      const ids = items.map((i) => i.id);
      const l = fout(await maps().from('leveringen').select('item_ids').eq('id', r.leveringId).single()).data;
      fout(await maps().from('leveringen').update({ item_ids: (l.item_ids || []).filter((id) => !ids.includes(id)) }).eq('id', r.leveringId));
      const lpDoel = lpLijst.find((x) => x.levering_id === doel.id || x.ophaling_id === doel.id);
      if (lpDoel) { leverActie({ actie: 'koppel', id: lpDoel.id, ids, velden: {} }); setTimeout(() => planningVerouderd(planId), 3500); }
      else fout(await maps().from('leveringen').update({ item_ids: [...new Set([...(doel.item_ids || []), ...ids])] }).eq('id', doel.id));
      setMelding(`${items.length === 1 ? 'Dit item staat' : `Deze ${items.length} items staan`} nu bij ${doel.naam || SOORT_NAAM[r.soort]} · ${dagNaam(p, doel.anker, doel.dag)}${doel.uur_van ? ` · ${String(doel.uur_van).slice(0, 5)}` : ''}.`); setBewerk(null); return;
    }
    if (bewerk.enkel && andereIn(r) > 0 && kanSplitsen(r)) {
      if (ongewijzigd(r)) throw new Error('Zelfde dag en uur als nu: er verandert niets. Kies een andere dag, of Hele regel om de naam te wijzigen.');
      await splitsAf();
      setMelding(`Enkel ${items.length === 1 ? 'dit item' : `deze ${items.length} items`} aangepast: ${dagNaam(p, dk.anker, dk.dag)}${u ? ` · ${u}` : ''}. De andere items blijven op hun regel.`); setBewerk(null); return;
    }
    if (r.leveringId) {
      const z = zelfdeRegel(r);
      fout(await maps().from('leveringen').update({ ...dk, uur_van: u, naam: bewerk.titel.trim() || null, ...(bewerk.tot || bewerk.hadTot ? vrijVelden(bewerk.k, bewerk.tot) : {}) }).eq('id', r.leveringId));
      if (z) { fout(await maps().rpc('leveringen_samenvoegen', { p_doel: z.id, p_bron: r.leveringId })); setMelding(`Samengevoegd met ${z.naam || SOORT_NAAM[r.soort]}: die leverancier rijdt al op ${dagNaam(p, dk.anker, dk.dag)}${u ? ` · ${u}` : ''}.`); setBewerk(null); return; }
    }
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

  // ---------- Planning overnemen: deze items bij bestaande momenten zetten ----------
  // Geen kopie: ze komen in dezelfde levering, ophaling of taak, dus verschuift het moment, dan schuift alles mee.
  const startOver = () => { setOpen(null); setBewerk(null); setMelding(''); setOver(over ? null : { zoek: '', gekozen: new Set(), van: '' }); };
  const kiesOpKaart = () => {
    const detail = { niet: items.map((i) => i.id), terug: (it) => {
        if (!it) { setOver((o) => (o ? { ...o, kiest: false } : o)); return; }
        const al = new Set(regelsVoor(d, items).filter((r) => r.n >= items.length).map(momentSleutel));
        const hun = regelsVoor(d, [it]).map(momentSleutel).filter((k) => k && !al.has(k));
        setOver((o) => (o ? { ...o, kiest: false, van: it.naam || 'item', gekozen: new Set(hun), zoek: '' } : o));
      } };
    setOver((o) => ({ ...o, kiest: true }));
    try { window.dispatchEvent(new CustomEvent('fm-kies-item', { detail })); } catch { /* geen venster */ }
    if (!detail.ontvangen) { setOver((o) => ({ ...o, kiest: false })); setMelding('Kiezen op de kaart kan enkel in de kaart.'); }
  };
  const bewaarOver = async () => {
    const keuze = alleMomenten(d).filter((r) => over.gekozen.has(r.sleutel));
    if (!keuze.length) throw new Error('Vink minstens één moment aan.');
    const ids = items.map((i) => i.id); const lps = new Set(); let n = 0;
    for (const r of keuze) {
      if (r.leveringId) {
        const lp = lpLijst.find((l) => l.levering_id === r.leveringId || l.ophaling_id === r.leveringId);
        if (lp) { if (!lps.has(lp.id)) { lps.add(lp.id); leverActie({ actie: 'koppel', id: lp.id, ids, velden: {} }); } n++; continue; }
        const l = fout(await maps().from('leveringen').select('item_ids').eq('id', r.leveringId).single()).data;
        fout(await maps().from('leveringen').update({ item_ids: [...new Set([...(l.item_ids || []), ...ids])] }).eq('id', r.leveringId)); n++;
      } else {
        const al = fout(await maps().from('taak_koppelingen').select('item_id, groep_id').eq('taak_id', r.taakId));
        const rijen = koppelRijen(r.taakId, new Set((al.data || []).map((x) => x.item_id || `g:${x.groep_id}`)));
        if (rijen.length) fout(await maps().from('taak_koppelingen').insert(rijen)); n++;
      }
    }
    setMelding(`${items.length === 1 ? 'Dit item zit' : `Deze ${items.length} items zitten`} nu in ${n === 1 ? 'dat moment' : `die ${n} momenten`}${over.van ? `, net als ${over.van}` : ''}.`);
    setOver(null); if (lps.size) setTimeout(() => planningVerouderd(planId), 3500);
  };
  const overForm = () => {
    const mijn = new Set(regels.filter((r) => r.n >= items.length).map(momentSleutel).filter(Boolean));
    const lijst = alleMomenten(d).filter((r) => !mijn.has(r.sleutel));
    const getoond = over.van ? lijst.filter((r) => over.gekozen.has(r.sleutel)) : lijst.filter((r) => zoekPast(`${r.titel} ${dagNaam(p, r.anker, r.dag)}`, over.zoek));
    const wissel = (k) => setOver((o) => { const g = new Set(o.gekozen); if (g.has(k)) g.delete(k); else g.add(k); return { ...o, gekozen: g }; });
    return (
      <div className="fm-planform fm-planover">
        {over.kiest
          ? <div className="fm-planover-kies"><b>Klik op de kaart een item</b><button className="fm-knop klein" onClick={() => { window.dispatchEvent(new CustomEvent('fm-kies-item', { detail: { stop: true } })); setOver({ ...over, kiest: false }); }}>Annuleren</button></div>
          : over.van
            ? <div className="fm-planover-kies"><span>Van <b>{over.van}</b></span><button className="fm-planpen" onClick={() => setOver({ ...over, van: '', gekozen: new Set() })}>Andere kiezen</button></div>
            : <>
              <ZoekVeld waarde={over.zoek} onChange={(z) => setOver({ ...over, zoek: z })} label="Zoek levering of taak" autoFocus={false} />
              <button className="fm-knop klein breed" onClick={kiesOpKaart}>Kies op de kaart</button>
            </>}
        {!over.kiest && (
          <div className="fm-planover-lijst">
            {getoond.map((r) => (
              <label key={r.sleutel} className={`fm-planlpkeuze${over.gekozen.has(r.sleutel) ? ' aan' : ''}`}>
                <input type="checkbox" checked={over.gekozen.has(r.sleutel)} onChange={() => wissel(r.sleutel)} />
                <span><b>{r.titel}</b><span>{[dagNaam(p, r.anker, r.dag), r.uur, `${r.n} ${r.n === 1 ? 'item' : 'items'}`].filter(Boolean).join(' · ')}</span></span>
              </label>
            ))}
            {!getoond.length && <span className="niet">{over.van ? `${over.van} heeft nog geen planning waar dit item niet al in zit.` : lijst.length ? 'Niets gevonden.' : 'Er is nog niets gepland.'}</span>}
          </div>
        )}
        {!over.kiest && knoppen(bewaarOver, over.gekozen.size ? `Overnemen · ${over.gekozen.size} ${over.gekozen.size === 1 ? 'moment' : 'momenten'}` : 'Overnemen', () => setOver(null))}
      </div>
    );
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
  // ---------- Opbouw van het blok: vier vaste stappen, met het leverpunt bij levering en ophaling ----------
  const lpLijst = leverLijst(plan);
  const lpVanRegel = (r) => (r.leveringId ? lpLijst.find((l) => l.levering_id === r.leveringId || l.ophaling_id === r.leveringId) || null : null);
  const lpVanItems = leverpuntVan(lpLijst, items[0]?.id) || null;
  const stapVan = (r) => {
    if (r.soort === 'levering' || r.soort === 'ophaling' || r.soort === 'weghalen') return r.soort;
    const t = (d?.taken || []).find((x) => x.id === r.taakId);
    return r.soort === 'plaatsen' && (t?.relatie === 'plaatsing' || t?.levering_id || /^plaatsen\b/i.test(r.titel || '')) ? 'plaatsen' : 'ander';
  };
  const lpVak = (l, tekst) => (
    <button type="button" className="fm-planlp" onClick={() => leverActie({ actie: 'open', id: l.id })} title="Leverpunt openen">
      <span className="vak">{leverLabel(l)}</span><span>{tekst || l.naam || leverTitel(l)}</span>
    </button>
  );
  const regelRij = (r, i) => { const aan = bewerk?.sleutel === rijSleutel(r); const lp = lpVanRegel(r); const splitsbaar = aan && !lp && andereIn(r) > 0 && kanSplitsen(r); return (
    <div key={`${rijSleutel(r)}-${i}`} className={`fm-planregel${aan ? ' open' : ''}`}>
      <div className="fm-planrij">
        <span className="tekst"><b>{lp ? lp.leverancier || r.titel : r.titel}</b><span>{wanneerTekst(p, r)}{r.n < items.length ? ` · ${r.n} van ${items.length} items` : ''}{r.status === 'klaar' ? ' · klaar' : ''}</span>{lp && lpVak(lp, r.soort === 'ophaling' && lp.levering_id ? `${lp.naam || leverTitel(lp)} · zelfde plek als de levering` : '')}{lp && r.soort === 'levering' && leverExtra(lp).length > 0 && <span>Meegeleverd: {leverExtra(lp).map((x) => `${x.aantal} ${x.naam}`).join(', ')}</span>}</span>
        {schrijven && <button className="fm-planpen" aria-expanded={aan} aria-label={`${r.titel} aanpassen`} title="Aanpassen" onClick={() => startBewerk(r)}>{aan ? 'Sluiten' : 'Aanpassen'}</button>}
      </div>
      {aan && (
        <div className="fm-planform">
          {!(bewerk.enkel && bewerk.naar) && <>
          {!lp && <label className="fm-planlab">{r.leveringId ? 'Naam (vrij)' : 'Titel'}<input value={bewerk.titel} onChange={(e) => setBewerk({ ...bewerk, titel: e.target.value })} placeholder={r.leveringId ? 'bv. Rijplaten Kinepolis' : ''} /></label>}
          {dagUur(bewerk.k, bewerk.uur, (k) => setBewerk({ ...bewerk, k, tot: schuifTot(bewerk.k, k, bewerk.tot) }), (uur) => setBewerk({ ...bewerk, uur }))}
          </>}
          {lp && <label className="fm-planlab">Uur tot<input value={bewerk.uurTot || ''} onChange={(e) => setBewerk({ ...bewerk, uurTot: e.target.value })} placeholder="10:00" aria-label="Uur tot" /></label>}
          {r.leveringId && !r.taakId && !(bewerk.enkel && bewerk.naar) && kanTotVeld(bewerk.k, bewerk.tot, (tot) => setBewerk({ ...bewerk, tot }), r.soort)}
          {lp && (() => {
            // Alles van de levering staat hier bij het element: de losplek, wie uitzet, het contact en de opmerking.
            const w = { naam: lp.naam || '', bestemming: lp.bestemming || '', uitzetten: lp.uitzetten || '', contact: lp.contact || '', tel: lp.tel || '', opmerking: lp.opmerking || '', ...(bewerk.lpv || {}) };
            const zetW = (k, x) => setBewerk({ ...bewerk, lpv: { ...(bewerk.lpv || {}), [k]: x } });
            const inv = (k, titel, ph = '') => <label className="fm-planlab">{titel}<input value={w[k]} onChange={(e) => zetW(k, e.target.value)} placeholder={ph} /></label>;
            return (<>
              {inv('naam', r.soort === 'ophaling' ? 'Waar ophalen' : 'Waar lossen', 'bv. Stuiverstraat, parking')}
              {r.soort === 'levering' && inv('bestemming', 'Komt te staan', 'bv. Fietsstalling Kursaal')}
              <div className="fm-plandag" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)' }}>{inv('contact', 'Contact ter plaatse')}{inv('tel', 'Telefoon')}</div>
              {inv('uitzetten', 'Uitzetten door')}
              <label className="fm-planlab">Opmerking voor de chauffeur<textarea value={w.opmerking} onChange={(e) => zetW('opmerking', e.target.value)} rows={2} style={{ font: 'inherit', padding: 8, resize: 'vertical' }} /></label>
              <button type="button" className="fm-planpen" style={{ alignSelf: 'flex-start' }} onClick={() => leverActie({ actie: 'open', id: lp.id })}>{lp.foto ? 'Foto van de plek bekijken of wijzigen' : 'Foto van de plek toevoegen (Street View of eigen foto)'}</button>
            </>);
          })()}
          {lp && r.soort === 'levering' && (
            <div className="fm-plandag" style={{ gridTemplateColumns: '64px minmax(0, 1fr) auto', alignItems: 'end' }}>
              <label className="fm-planlab">Aantal<input value={bewerk.xAantal ?? '1'} onChange={(e) => setBewerk({ ...bewerk, xAantal: e.target.value })} inputMode="numeric" aria-label="Aantal meegeleverd" /></label>
              <label className="fm-planlab">Wordt meegeleverd<input value={bewerk.xNaam || ''} onChange={(e) => setBewerk({ ...bewerk, xNaam: e.target.value })} placeholder="bv. Verstraler" /></label>
              <button type="button" className="fm-knop klein" disabled={!String(bewerk.xNaam || '').trim()} onClick={() => { leverActie({ actie: 'extra', id: lp.id, naam: bewerk.xNaam, aantal: bewerk.xAantal ?? 1 }); setBewerk({ ...bewerk, xNaam: '', xAantal: '1' }); setMelding(`Toegevoegd aan ${leverTitel(lp)}. Het staat zo meteen ook in de bestelling van ${lp.leverancier || 'de leverancier'}.`); }}>Toevoegen</button>
            </div>
          )}
          {lp && <span className="fm-planhulp">Dag en uur verschuiven voor alle elementen in deze {r.soort} op {leverTitel(lp)}. De gegevens van de plek gelden voor alle leveringen daar.</span>}
          {splitsbaar && (
            <div className="fm-planlab">Geldt voor
              <div className="fm-plankeuze" role="radiogroup" aria-label="Voor welke items">
                <button role="radio" aria-checked={!bewerk.enkel} className={!bewerk.enkel ? 'aan' : ''} onClick={() => setBewerk({ ...bewerk, enkel: false, naar: '' })}>Hele {SOORT_NAAM[r.soort]?.toLowerCase() || 'regel'} ({heelAantal(r)})</button>
                <button role="radio" aria-checked={!!bewerk.enkel} className={bewerk.enkel ? 'aan' : ''} onClick={() => setBewerk({ ...bewerk, enkel: true })}>{items.length === 1 ? 'Enkel dit item' : `Enkel deze ${items.length}`}</button>
              </div>
              {bewerk.enkel && r.leveringId && naarOpties(r).length > 0 && (
                <div role="radiogroup" aria-label="Waarheen" className="fm-planlplijst" style={{ marginTop: 6 }}>
                  <label className="fm-planlpkeuze"><input type="radio" name="fm-plan-naar" checked={!bewerk.naar} onChange={() => setBewerk({ ...bewerk, naar: '' })} /><span><b>Andere dag</b><span>Een eigen regel, of bij de rit die op die dag al rijdt</span></span></label>
                  {naarOpties(r).map((l) => (
                    <label key={l.id} className="fm-planlpkeuze"><input type="radio" name="fm-plan-naar" checked={bewerk.naar === l.id} onChange={() => setBewerk({ ...bewerk, naar: l.id })} />
                      <span><b>Naar {l.naam || SOORT_NAAM[r.soort]}</b><span>{dagNaam(p, l.anker, l.dag)}{l.uur_van ? ` · ${String(l.uur_van).slice(0, 5)}` : ''} · {(l.item_ids || []).length} items</span></span></label>
                  ))}
                </div>
              )}
              <span className="fm-planhulp">{bewerk.enkel && bewerk.naar ? `${items.length === 1 ? 'Dit item gaat' : `Deze ${items.length} gaan`} uit ${r.titel} naar die ${SOORT_NAAM[r.soort]?.toLowerCase()}, met haar dag en uur.` : bewerk.enkel ? splitsUitleg(r) : `Naam en dag gelden voor de hele ${SOORT_NAAM[r.soort]?.toLowerCase() || 'regel'}, ook voor de ${andereIn(r)} andere.`}</span>
            </div>
          )}
          {!splitsbaar && !lp && andereIn(r) > 0 && <span className="fm-planhulp">Geldt voor de hele regel: deze items hangen er via hun groep of laag aan.</span>}
          {knoppen(lp ? async () => { const dk = uitSleutel(bewerk.k); const u = leesUur(bewerk.uur); if (bewerk.uur && !u) throw new Error('Uur niet herkend, bv. 07:30'); const ut = leesUur(bewerk.uurTot); if (bewerk.uurTot && !ut) throw new Error('Uur niet herkend, bv. 10:00'); const dt = isoDag(datumVan(p, dk.anker, dk.dag)); const tk = bewerk.tot ? uitSleutel(bewerk.tot) : null; const tt = tk ? isoDag(datumVan(p, tk.anker, tk.dag)) : ''; leverActie({ actie: 'velden', id: lp.id, velden: { ...(bewerk.lpv || {}), ...(r.soort === 'ophaling' ? { ophaal_dag: dt, ophaal_uur: u || '', ophaal_uur_tot: ut || '', ophaal_dag_tot: tt } : { dag: dt, uur: u || '', uur_tot: ut || '', dag_tot: tt }) } }); setMelding(`${leverTitel(lp)} aangepast: ${dagNaam(p, dk.anker, dk.dag)}${u ? ` · ${u}` : ''}. De planning volgt zo meteen.`); setBewerk(null); setTimeout(() => planningVerouderd(planId), 3500); } : bewaarBewerk, bewerk.enkel && bewerk.naar ? 'Verplaatsen' : 'Bewaren', () => setBewerk(null))}
          <details className="fm-planmeer">
            <summary>Meer: loskoppelen{lp ? '' : ', samenvoegen'}</summary>
            <div className="fm-planmeer-in">
              {r.leveringId && !lp && (() => {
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
                {r.leveringId && !lp && <button className="fm-knop klein" disabled={!bewerk.metLev || bezig} onClick={eenKeer(voegSamen)}>Samenvoegen</button>}
                <button className="fm-knop klein" disabled={bezig} onClick={eenKeer(async () => { await koppelLos(); if (lp) leverActie({ actie: 'ontkoppel', ids: items.map((x) => x.id) }); })} title={lp ? 'Haalt deze items uit het leverpunt en uit de regel' : 'Haalt deze items uit de regel; de regel zelf blijft staan'}>Loskoppelen</button>
                <a className="fm-planpen" href={`/maps/${planId}/fiche?tab=planning`} style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>Open in de fiche <Icoon naam="chevronrechts" maat={14} /></a>
              </div>
            </div>
          </details>
        </div>
      )}
    </div>
  ); };
  const isLevOpen = open === 'levering' || open === 'ophaling';
  const levNaamNu = () => (levKeuze.find((x) => x.l.id === v.levId) || levKeuze[0])?.l.naam || '';
  const kiesLp = (id) => {
    if (id === 'plek') { const r = rittenOpPlek(lpLijst, levNaamNu()); setV({ ...v, lp: 'plek', bij: '', eigen: false, rit: r[0]?.id || '' }); return; }
    const l = lpLijst.find((x) => x.id === id); const dag = l ? (open === 'ophaling' ? l.ophaal_dag : l.dag) : ''; const uur = l ? (open === 'ophaling' ? l.ophaal_uur : l.uur) : '';
    const x = dag ? vanDatum(p, dag) : null;
    const dt = l ? (open === 'ophaling' ? l.ophaal_dag_tot : l.dag_tot) : ''; const y = dt ? vanDatum(p, dt) : null;
    setV({ ...v, lp: id, bij: '', eigen: false, ...(x ? { k: dagSleutel(x.anker, x.dag), uur: uur || '', uurTot: (l && (open === 'ophaling' ? l.ophaal_uur_tot : l.uur_tot)) || '', tot: y ? dagSleutel(y.anker, y.dag) : '' } : {}) });
  };
  const lpKeuze = (id, naam, uitleg) => (
    <label key={id || 'geen'} className="fm-planlpkeuze"><input type="radio" name="fm-plan-lp" checked={(v.lp || '') === id} onChange={() => kiesLp(id)} /><span><b>{naam}</b>{uitleg && <span>{uitleg}</span>}</span></label>
  );
  const formulier = () => (
    <div className="fm-planform">
      {isLevOpen
        ? (levKeuze.length > 1
          ? <label className="fm-planlab">Leverancier<select value={v.levId || levKeuze[0].l.id} onChange={(e) => setV({ ...v, levId: e.target.value, bij: bestaandeLev(open, e.target.value)[0]?.id || '', rit: '', apart: false })}>{levKeuze.map((x) => <option key={x.l.id} value={x.l.id}>{x.l.naam} · {x.a} items</option>)}</select></label>
          : <b className="fm-plantitel">{SOORT_NAAM[open]} van {levKeuze[0].l.naam}</b>)
        : <label className="fm-planlab">Titel<input value={v.titel} onChange={(e) => setV({ ...v, titel: e.target.value })} /></label>}
      {isLevOpen && (() => {
        // Eerst de bestaande ritten van die leverancier: daar horen deze items meestal bij. Onderaan een nieuwe.
        const lijst = bestaandeLev(open, v.levId || levKeuze[0]?.l.id);
        if (!lijst.length) return null;
        return (
          <div className="fm-planlab">Bestaande {open === 'ophaling' ? 'ophalingen' : 'leveringen'} van {levNaamNu()}
            <div role="radiogroup" aria-label={`Kies een ${open}`} className="fm-planlplijst">
              {lijst.map((l) => (
                <label key={l.id} className="fm-planlpkeuze"><input type="radio" name="fm-plan-bij" checked={v.bij === l.id} onChange={() => setV({ ...v, bij: l.id, lp: '', rit: '', eigen: false })} />
                  <span><b>{l.naam || SOORT_NAAM[open]}</b><span>{dagNaam(p, l.anker, l.dag)}{l.uur_van ? ` · ${String(l.uur_van).slice(0, 5)}` : ''} · {(l.item_ids || []).length} items</span></span></label>
              ))}
              <label className="fm-planlpkeuze"><input type="radio" name="fm-plan-bij" checked={!v.bij} onChange={() => setV({ ...v, bij: '' })} /><span><b>Nieuwe {open}</b><span>Een aparte rit met een eigen dag</span></span></label>
            </div>
            {v.bij && <span className="fm-planhulp">Dag, uur en leverpunt horen bij die {open}. Wijzig je ze later, dan schuift {items.length === 1 ? 'dit item' : 'alles'} mee.</span>}
          </div>
        );
      })()}
      {!(isLevOpen && v.bij) && <>
      {isLevOpen && (
        <div className="fm-planlab">{open === 'ophaling' ? 'Waar ophalen' : 'Waar lossen'}
          <div role="radiogroup" aria-label={open === 'ophaling' ? 'Waar ophalen' : 'Waar lossen'} className="fm-planlplijst">
            {plekkenVan(lpLijst.filter((l) => !isOpPlek(l))).map((pl) => { const gekozenHier = lpLijst.some((l) => l.id === v.lp && plekVan(l) === pl.id); const eerste = pl.leveringen.find((l) => l.id === lpVanItems?.id) || pl.leveringen[0]; return (
              <label key={pl.id} className="fm-planlpkeuze"><input type="radio" name="fm-plan-lp" checked={gekozenHier} onChange={() => kiesLp(eerste.id)} /><span><b>{leverLabel(eerste)} · {pl.naam || leverTitel(eerste)}</b><span>{[pl.leveringen.length > 1 ? `${pl.leveringen.length} leveringen` : [eerste.leverancier, (open === 'ophaling' ? leverOphaal(eerste) : leverWanneer(eerste))].filter(Boolean).join(' · '), plekVan(lpVanItems) === pl.id ? 'hoort hier al bij' : ''].filter(Boolean).join(' · ')}</span></span></label>
            ); })}
            {open === 'levering' && lpKeuze('plek', 'Op de plek zelf', 'Leveren en plaatsen waar het element staat')}
            {open === 'levering' && lpKeuze('nieuw', 'Nieuw leverpunt', 'Klik daarna op de kaart waar het gelost wordt')}
            {lpKeuze('', 'Geen leverpunt', 'Enkel een regel in de planning')}
          </div>
        </div>
      )}
      {isLevOpen && v.lp === 'plek' && rittenOpPlek(lpLijst, levNaamNu()).length > 0 && (
        <div className="fm-planlab">Moment
          <div role="radiogroup" aria-label="Welk moment" className="fm-planlplijst">
            {rittenOpPlek(lpLijst, levNaamNu()).map((r) => { const n = (r.items || []).length; return (
              <label key={r.id} className="fm-planlpkeuze"><input type="radio" name="fm-plan-rit" checked={v.rit === r.id} onChange={() => setV({ ...v, rit: r.id })} /><span><b>Bij {leverTitel(r)}{leverWanneer(r) ? ` · ${leverWanneer(r)}` : ''}</b><span>{n} {n === 1 ? 'plek' : 'plekken'}{r.naam ? ` · ${r.naam}` : ''}</span></span></label>
            ); })}
            <label className="fm-planlpkeuze"><input type="radio" name="fm-plan-rit" checked={!v.rit} onChange={() => setV({ ...v, rit: '' })} /><span><b>Nieuw moment</b><span>Een aparte rit van {levNaamNu() || 'de leverancier'}</span></span></label>
          </div>
        </div>
      )}
      {isLevOpen && ((v.lp === 'plek' && !v.rit) || v.lp === 'nieuw') && (<>
        <label className="fm-planlab">Waar lossen<input value={v.lpNaam || ''} onChange={(e) => setV({ ...v, lpNaam: e.target.value })} placeholder="bv. Stuiverstraat, parking" /></label>
        <div className="fm-plandag" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)' }}>
          <label className="fm-planlab">Contact ter plaatse<input value={v.lpContact || ''} onChange={(e) => setV({ ...v, lpContact: e.target.value })} /></label>
          <label className="fm-planlab">Telefoon<input value={v.lpTel || ''} onChange={(e) => setV({ ...v, lpTel: e.target.value })} /></label>
        </div>
        <label className="fm-planlab">Opmerking voor de chauffeur<textarea value={v.lpOpm || ''} onChange={(e) => setV({ ...v, lpOpm: e.target.value })} rows={2} style={{ font: 'inherit', padding: 8, resize: 'vertical' }} /></label>
      </>)}
      {isLevOpen && lpLijst.some((l) => l.id === v.lp) && (
        <div className="fm-planlab">Moment
          <div className="fm-plankeuze" role="radiogroup" aria-label="Welk moment" style={{ flexWrap: 'wrap' }}>
            {leveringenOp(lpLijst, lpLijst.find((l) => l.id === v.lp)).map((l) => { const m = open === 'ophaling' ? leverOphaal(l) || leverWanneer(l) : leverWanneer(l); return <button key={l.id} role="radio" aria-checked={!v.eigen && v.lp === l.id} className={!v.eigen && v.lp === l.id ? 'aan' : ''} onClick={() => kiesLp(l.id)}>{[m || 'Nog zonder dag', l.leverancier].filter(Boolean).join(' · ')}</button>; })}
            <button role="radio" aria-checked={!!v.eigen} className={v.eigen ? 'aan' : ''} onClick={() => setV({ ...v, eigen: true })}>Ander moment</button>
          </div>
        </div>
      )}
      {!(isLevOpen && v.bij && !v.lp) && !(isLevOpen && v.lp === 'plek' && v.rit) && <>
        {dagUur(v.k, v.uur, (k) => setV({ ...v, k, tot: schuifTot(v.k, k, v.tot) }), (uur) => setV({ ...v, uur }))}
        {isLevOpen && v.lp && <label className="fm-planlab">Uur tot<input value={v.uurTot || ''} onChange={(e) => setV({ ...v, uurTot: e.target.value })} placeholder="10:00" aria-label="Uur tot" /></label>}
        {isLevOpen && kanTotVeld(v.k, v.tot, (tot) => setV({ ...v, tot }), open)}
        <span className="fm-planhulp">{isLevOpen && v.lp && lpLijst.some((l) => l.id === v.lp) ? (v.eigen ? 'Er komt een nieuwe levering op dit leverpunt, met haar eigen moment en deze elementen.' : 'Dag en uur gelden voor die hele levering: wijzig je ze hier, dan verschuift ze voor alle elementen erin.') : "Staat er die dag al zo'n regel, dan komen de items erbij."}</span>
      </>}
      {(() => { const b = botsing(); if (!b) return null; return (
        <div className="fm-planbots">
          <b>{levNaamNu()} {open === 'ophaling' ? 'haalt' : 'levert'} al op {dagNaam(p, b.anker, b.dag)}{b.uur_van ? ` · ${String(b.uur_van).slice(0, 5)}` : ''}</b>
          <span>{b.naam || SOORT_NAAM[open]}, {(b.item_ids || []).length} items. Dezelfde rit?</span>
          <div className="fm-plankeuze" role="radiogroup" aria-label="Dezelfde rit">
            <button role="radio" aria-checked={!v.apart} className={!v.apart ? 'aan' : ''} onClick={() => setV({ ...v, apart: false })}>Ja, erbij zetten</button>
            <button role="radio" aria-checked={!!v.apart} className={v.apart ? 'aan' : ''} onClick={() => setV({ ...v, apart: true })}>Nee, aparte rit</button>
          </div>
        </div>
      ); })()}
      </>}
      {knoppen(bewaar, isLevOpen && v.bij ? `Bij deze ${open} zetten` : 'Bewaren', () => setOpen(null))}
    </div>
  );
  const stappen = KETEN.map((s) => ({ s, rijen: regels.filter((r) => stapVan(r) === s) }));
  // Ritten die op hetzelfde moment rijden (zelfde leverancier, dag en uur): voorstellen om samen te voegen.
  const mijnIds = new Set(items.map((i) => i.id));
  const ritGroep = samenTeVoegen(lpLijst).find((g) => g.some((l) => (l.items || []).some((id) => mijnIds.has(id)))) || null;
  const bezetLp = new Set(lpLijst.flatMap((l) => [l.levering_id, l.ophaling_id]).filter(Boolean));
  const rijTwee = (() => {
    for (const r of regels) {
      const l = r.leveringId && !bezetLp.has(r.leveringId) ? (d?.leveringen || []).find((x) => x.id === r.leveringId) : null; if (!l) continue;
      const tw = (d.leveringen || []).filter((x) => x.id !== l.id && !bezetLp.has(x.id) && x.site_leverancier_id === l.site_leverancier_id && x.soort === l.soort && x.anker === l.anker && x.dag === l.dag && String(x.uur_van || '').slice(0, 5) === String(l.uur_van || '').slice(0, 5));
      if (tw.length) return { l, tw };
    }
    return null;
  })();
  const samenTekst = (n, soort, lev, wanneer) => `${lev || 'Deze leverancier'} heeft ${n} ${soort === 'ophaling' ? 'ophalingen' : 'leveringen'} op ${wanneer}`;
  const voegRijenSamen = async () => {
    for (const x of rijTwee.tw) fout(await maps().rpc('leveringen_samenvoegen', { p_doel: rijTwee.l.id, p_bron: x.id }));
    setMelding(`${rijTwee.tw.length + 1} regels samengevoegd tot één rit.`); planningVerouderd(planId);
  };
  const andere = regels.filter((r) => stapVan(r) === 'ander');
  const gepland = stappen.filter((x) => x.rijen.length).length;
  return (
    <div className="fm-sectie fm-planblok">
      <div className="fm-mat-lab" style={{ display: 'flex', alignItems: 'center', gap: 8 }}><span style={{ flex: 1 }}>Planning{items.length > 1 ? ` van ${items.length} items` : ''}</span>{d && !d.fout && <span>{gepland} van 4 gepland</span>}{schrijven && d && !d.fout && <button className="fm-knop klein fm-planover-knop" aria-expanded={!!over} onClick={startOver}>{over ? 'Sluiten' : 'Overnemen'}</button>}</div>
      {over && overForm()}
      {schrijven && een && een.groep_id && groepAantal > 1 && <label className="fm-vink"><input type="checkbox" checked={heleGroep} onChange={() => setHeleGroep(!heleGroep)} />Voor de hele groep ({groepAantal} items)</label>}
      {stappen.map(({ s, rijen }, n) => { const kanLev = (s !== 'levering' && s !== 'ophaling') || levKeuze.length > 0; return (
        <div key={s} className={`fm-planstaprij${rijen.length ? '' : ' leeg'}`}>
          <span className="nr" aria-hidden="true">{n + 1}</span>
          <div className="in">
            <div className="kop"><b>{SOORT_NAAM[s]}</b>
              {schrijven && kanLev && (!rijen.length || open === s) && <button className={`fm-knop klein${open === s ? '' : n === stappen.findIndex((x) => !x.rijen.length) ? ' zwart' : ''}`} aria-expanded={open === s} onClick={() => start(s)}>{open === s ? 'Sluiten' : 'Plannen'}</button>}
              {schrijven && kanLev && rijen.length > 0 && open !== s && <button className="fm-planpen" onClick={() => start(s)} title={`Nog een ${SOORT_NAAM[s].toLowerCase()} erbij`}><Icoon naam="plus" maat={14} /> Nog een</button>}
            </div>
            {rijen.map(regelRij)}
            {!rijen.length && <span className="niet">{d ? 'Nog niet gepland' : ''}</span>}
            {!rijen.length && !kanLev && <span className="fm-planhulp">Kies eerst een leverancier voor {items.length > 1 ? 'deze items' : 'dit item'}.</span>}
            {!rijen.length && s === 'levering' && lpVanItems && open !== s && lpVak(lpVanItems, `${lpVanItems.naam || leverTitel(lpVanItems)} · nog zonder leverdag`)}
            {open === s && formulier()}
          </div>
        </div>
      ); })}
      {schrijven && ritGroep && (
        <div className="fm-plansamen"><span>{samenTekst(ritGroep.length, 'levering', ritGroep[0].leverancier, leverWanneer(ritGroep[0]) || leverOphaal(ritGroep[0]))}</span>
          <button className="fm-knop klein" disabled={bezig} onClick={() => { leverActie({ actie: 'samenvoegen', ids: ritGroep.map((l) => l.id) }); setTimeout(() => planningVerouderd(planId), 3500); }}>Samenvoegen</button></div>
      )}
      {schrijven && !ritGroep && rijTwee && (
        <div className="fm-plansamen"><span>{samenTekst(rijTwee.tw.length + 1, rijTwee.l.soort, d.levNaam?.get(rijTwee.l.site_leverancier_id), `${dagNaam(p, rijTwee.l.anker, rijTwee.l.dag)}${rijTwee.l.uur_van ? ` ${String(rijTwee.l.uur_van).slice(0, 5)}` : ''}`)}</span>
          <button className="fm-knop klein" disabled={bezig} onClick={eenKeer(voegRijenSamen)}>Samenvoegen</button></div>
      )}
      {schrijven && <>
        <div className="fm-planknoppen">
          <button className={`fm-knop klein breed${open === 'keten' ? ' zwart' : ''}`} aria-expanded={open === 'keten'} onClick={startKeten}>Alles in één keer plannen</button>
        </div>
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
                  {s.soort === 'taak' && <button className="fm-planpen" aria-label="Stap weghalen" onClick={() => setKeten({ ...keten, stappen: keten.stappen.filter((_, j) => j !== i) })}><Icoon naam="sluit" maat={14} /></button>}
                </div>
                {s.aan && dagUur(s.k, s.uur, (k) => zetStap(i, { k }), (uur) => zetStap(i, { uur }), false, SOORT_NAAM[s.soort] || 'stap')}
              </div>
            ))}
            <button className="fm-knop klein" onClick={() => setKeten({ ...keten, stappen: [...keten.stappen, { soort: 'taak', aan: true, titel: '', k: 'start:-1', uur: '' }] })}><Icoon naam="plus" maat={14} /> Eigen stap</button>
            <span className="fm-planhulp">Elke aangevinkte stap wordt één regel. Weghalen en eigen stappen hangen aan Plaatsen.</span>
            {knoppen(bewaarKeten, `${keten.stappen.filter((s) => s.aan).length} regels maken`, () => setOpen(null))}
          </div>
        )}
      </>}
      {(andere.length > 0 || (schrijven && andereTaken.length > 0)) && <div className="fm-mat-lab" style={{ marginTop: 12 }}>Andere taken</div>}
      {andere.map(regelRij)}
      {schrijven && andereTaken.length > 0 && !open && !bewerk && (
        <div className="fm-plankoppel">
          <select value={bestaand} onChange={(e) => setBestaand(e.target.value)} aria-label="Bestaande taak"><option value="">Koppel aan een bestaande taak…</option>{andereTaken.map((t) => <option key={t.id} value={t.id}>{t.titel}</option>)}</select>
          {bestaand && <button className="fm-knop klein" disabled={bezig} onClick={eenKeer(koppel)}>Koppelen</button>}
        </div>
      )}
      {melding && <div className="fm-planmelding" role="status">{melding}</div>}
    </div>
  );
}
