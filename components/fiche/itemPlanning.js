'use client';

// Planning per item op de kaart: wat er in de fiche gepland staat voor een item (levering, plaatsen,
// weghalen, ophaling en andere taken). Eén bron voor het planningsblok in de kaart, de popup, de
// mobiele kaart, de leverlijst en de kaartfilter "niet gepland".
//
//   Plaatsen  = een taak die aan het item hangt (taak_koppelingen)
//   Weghalen  = zo'n taak met relatie 'afbraak'
//   Levering / ophaling = een rij in leveringen met het item in item_ids (of zijn laag in laag_ids)
import { useCallback, useEffect, useState } from 'react';
import { maps } from '../maps/db';
import { dagNaam, datumVan, uurKort, kanTot } from './dagen';

export const SOORTEN = [
  ['levering', 'Levering', '#D97706'],
  ['plaatsen', 'Plaatsen', '#2563EB'],
  ['weghalen', 'Weghalen', '#7C3AED'],
  ['ophaling', 'Ophaling', '#D97706'],
];
export const SOORT_NAAM = Object.fromEntries(SOORTEN.map(([k, n]) => [k, n]));
export const SOORT_KLEUR = { ...Object.fromEntries(SOORTEN.map(([k, , c]) => [k, c])), taak: '#2563EB' };
// Standaarddag per soort, tegenover de wedstrijd.
export const STANDAARD_DAG = { levering: 'start:-2', plaatsen: 'start:-1', weghalen: 'einde:1', ophaling: 'einde:2', taak: 'start:-1' };
export const taakSoort = (t) => (t?.relatie === 'afbraak' ? 'weghalen' : t?.relatie === 'vervolg' ? 'taak' : 'plaatsen');

const cache = new Map(); // planId → { op, d }
const luisteraars = new Set();
export async function laadPlanning(planId, { vers = false } = {}) {
  const c = cache.get(planId);
  if (c && !vers && Date.now() - c.op < 20000) return c.d;
  const t = (naam, velden = '*') => maps().from(naam).select(velden).eq('plan_id', planId);
  const [plan, taken, dagen, kop, lev, sl] = await Promise.all([
    maps().from('plannen').select('id, naam, wedstrijd_van, wedstrijd_tot').eq('id', planId).maybeSingle(),
    t('taken', 'id, titel, soort, relatie, ouder_id, levering_id, voorbereiding'), t('taak_dagen', 'id, taak_id, anker, dag, uur_van, status'),
    t('taak_koppelingen', 'id, taak_id, soort, item_id, groep_id, laag_id'), t('leveringen', 'id, site_leverancier_id, soort, anker, dag, dagen, vrije_dag, uur_van, uur_tot, status, item_ids, laag_ids, wat, naam, taak_id'),
    t('site_leveranciers', 'id, leverancier_id'),
  ]);
  const levIds = [...new Set((sl.data || []).map((x) => x.leverancier_id).filter(Boolean))];
  const namen = levIds.length ? await maps().from('leveranciers').select('id, naam').in('id', levIds) : { data: [] };
  const naamVan = new Map((namen.data || []).map((x) => [x.id, x.naam]));
  const d = {
    plan: plan.data || { id: planId }, taken: taken.data || [], dagen: dagen.data || [], koppelingen: kop.data || [], leveringen: lev.data || [],
    levNaam: new Map((sl.data || []).map((x) => [x.id, naamVan.get(x.leverancier_id) || 'Leverancier'])),
    slLev: new Map((sl.data || []).map((x) => [x.id, x.leverancier_id])),
    // Geen toegang (bv. een deellink): niets tonen in plaats van "niet gepland".
    fout: !!(taken.error || lev.error),
  };
  cache.set(planId, { op: Date.now(), d });
  luisteraars.forEach((l) => l(planId));
  return d;
}
export const planningVerouderd = (planId) => { cache.delete(planId); luisteraars.forEach((l) => l(planId)); };

// Gegevens van een plan, live bijgewerkt als het planningsblok iets bewaart.
export function usePlanning(planId) {
  const [d, setD] = useState(() => cache.get(planId)?.d || null);
  const herlaad = useCallback((vers = true) => { if (planId) laadPlanning(planId, { vers }).then(setD).catch(() => {}); }, [planId]);
  useEffect(() => {
    if (!planId) return undefined;
    herlaad(false);
    const l = (id) => { if (id === planId) laadPlanning(planId).then(setD).catch(() => {}); };
    luisteraars.add(l); return () => luisteraars.delete(l);
  }, [planId, herlaad]);
  return { d, herlaad };
}

const volg = (plan, a, b) => {
  const da = datumVan(plan, a.anker, a.dag), db = datumVan(plan, b.anker, b.dag);
  const dag = da && db ? da - db : a.anker !== b.anker ? (a.anker === 'start' ? -1 : 1) : a.dag - b.dag;
  return dag || String(a.uur || '99').localeCompare(String(b.uur || '99'));
};

// Regels voor een set items: [{ soort, titel, anker, dag, uur, status, taakId?, leveringId?, n }], n = hoeveel van de items.
export function regelsVoor(d, items) {
  if (!d || !items?.length) return [];
  const ids = new Set(items.map((i) => i.id));
  const groepen = new Set(items.map((i) => i.groep_id).filter(Boolean));
  const lagen = new Set(items.map((i) => i.laag_id).filter(Boolean));
  const raakt = (k) => (k.item_id ? (ids.has(k.item_id) ? [k.item_id] : []) : k.groep_id ? items.filter((i) => i.groep_id === k.groep_id).map((i) => i.id) : k.laag_id ? items.filter((i) => i.laag_id === k.laag_id).map((i) => i.id) : []);
  const perTaak = new Map();
  for (const k of d.koppelingen) {
    if (!(k.item_id ? ids.has(k.item_id) : k.groep_id ? groepen.has(k.groep_id) : k.laag_id ? lagen.has(k.laag_id) : false)) continue;
    const s = perTaak.get(k.taak_id) || new Set(); raakt(k).forEach((x) => s.add(x)); perTaak.set(k.taak_id, s);
  }
  const uit = [];
  for (const [taakId, set] of perTaak) {
    const t = d.taken.find((x) => x.id === taakId); if (!t || !set.size) continue;
    const dagen = d.dagen.filter((x) => x.taak_id === taakId);
    for (const dg of dagen) uit.push({ soort: taakSoort(t), titel: t.titel, anker: dg.anker, dag: dg.dag, uur: uurKort(dg.uur_van), status: dg.status, taakId, dagId: dg.id, n: set.size });
    if (!dagen.length) uit.push({ soort: taakSoort(t), titel: t.titel, anker: null, dag: null, uur: '', status: 'open', taakId, n: set.size, voorbereiding: true });
  }
  for (const l of d.leveringen) {
    // Samen met een taak op één regel: de taak toont ze.
    if (l.taak_id && uit.some((r) => r.taakId === l.taak_id)) { for (const r of uit) if (r.taakId === l.taak_id) r.met = [...(r.met || []), `${l.soort === 'ophaling' ? 'ophaling' : 'levering'} ${d.levNaam.get(l.site_leverancier_id) || ''}`.trim()]; continue; }
    const n = items.filter((i) => (l.item_ids || []).includes(i.id) || (l.laag_ids || []).includes(i.laag_id)).length;
    if (!n) continue;
    const wat = l.soort === 'ophaling' ? 'Ophaling' : 'Levering';
    const std = `${wat} · ${d.levNaam.get(l.site_leverancier_id) || ''}`.replace(/ · $/, '');
    uit.push({ soort: l.soort === 'ophaling' ? 'ophaling' : 'levering', titel: l.naam ? `${l.naam} (${std})` : std, naam: l.naam || '', slId: l.site_leverancier_id, anker: l.anker, dag: l.dag, uur: uurKort(l.uur_van), uurTot: uurKort(l.uur_tot), status: l.status, leveringId: l.id, n, kanTot: kanTot(l) });
  }
  return uit.sort((a, b) => (a.anker == null ? 1 : b.anker == null ? -1 : volg(d.plan, a, b)));
}
// Alle momenten in de planning (leveringen, ophalingen en taken met een dag), om een item bij een bestaand
// moment te zetten: "Planning overnemen". sleutel = 'lev:<id>' of 'taak:<id>:<dagId>'.
export function alleMomenten(d) {
  if (!d || d.fout) return [];
  const uit = [];
  for (const t of d.taken || []) {
    if (t.voorbereiding) continue;
    const n = (d.koppelingen || []).filter((k) => k.taak_id === t.id).length;
    for (const dg of (d.dagen || []).filter((x) => x.taak_id === t.id)) uit.push({ sleutel: `taak:${t.id}:${dg.id}`, soort: taakSoort(t), titel: t.titel, anker: dg.anker, dag: dg.dag, uur: uurKort(dg.uur_van), taakId: t.id, dagId: dg.id, n });
  }
  for (const l of d.leveringen || []) {
    const wat = l.soort === 'ophaling' ? 'Ophaling' : 'Levering';
    const lev = d.levNaam?.get(l.site_leverancier_id) || '';
    uit.push({ sleutel: `lev:${l.id}`, soort: l.soort === 'ophaling' ? 'ophaling' : 'levering', titel: l.naam || `${wat} ${lev}`.trim(), anker: l.anker, dag: l.dag, uur: uurKort(l.uur_van), leveringId: l.id, n: (l.item_ids || []).length + (l.laag_ids || []).length });
  }
  return uit.filter((r) => r.anker != null).sort((a, b) => volg(d.plan, a, b));
}
export const momentSleutel = (r) => (r.leveringId ? `lev:${r.leveringId}` : r.dagId ? `taak:${r.taakId}:${r.dagId}` : null);
export const wanneerTekst = (plan, r) => (r.anker == null ? 'voorbereiding, nog geen dag' : `${dagNaam(plan || {}, r.anker, r.dag)}${r.kanTot ? ` (kan t/m ${dagNaam(plan || {}, r.kanTot.anker, r.kanTot.dag)})` : ''}${r.uur ? ` · ${r.uur}${r.uurTot ? `–${r.uurTot}` : ''}` : r.uurTot ? ` · tot ${r.uurTot}` : ''}${r.met?.length ? ` · met ${r.met.join(', ')}` : ''}`);

// Korte tekst per item voor popup en leverlijst: { plaatsen, weghalen, levering, ophaling } (eerste moment van elke soort).
export function kortPerItem(d, item) {
  const uit = {};
  for (const r of regelsVoor(d, [item])) if (r.anker != null && !uit[r.soort] && SOORT_NAAM[r.soort]) uit[r.soort] = `${dagNaam(d.plan, r.anker, r.dag)}${r.uur ? ` ${r.uur}` : ''}`;
  return uit;
}
// Voor de leverlijst: Map itemId → { plaatsen, weghalen }.
export function kortPerItems(d, items) { return new Map((items || []).map((i) => [i.id, kortPerItem(d, i)])); }

// Staat er een regel van deze soort, ook als een levering mee op de regel van een taak staat?
export const heeftSoort = (regels, soort) => regels.some((x) => x.soort === soort || (x.met || []).some((m) => m.startsWith(soort)));
// Welke items missen nog iets? soort 'gepland' = geen enkele regel; anders geen regel van die soort.
export function zonder(d, items, soort = 'gepland') {
  if (!d || d.fout) return [];
  return (items || []).filter((i) => { const r = regelsVoor(d, [i]); return soort === 'gepland' ? !r.length : !heeftSoort(r, soort); });
}

// Dezelfde gegevens uit de fiche (die alles al geladen heeft).
export function uitFiche(f) {
  const naam = new Map((f.d?.leveranciers || []).map((l) => [l.id, l.naam]));
  return { plan: f.plan || {}, taken: f.d?.taken || [], dagen: f.d?.taak_dagen || [], koppelingen: f.d?.taak_koppelingen || [], leveringen: f.d?.leveringen || [],
    levNaam: new Map((f.d?.site_leveranciers || []).map((x) => [x.id, naam.get(x.leverancier_id) || 'Leverancier'])),
    slLev: new Map((f.d?.site_leveranciers || []).map((x) => [x.id, x.leverancier_id])), fout: false };
}

// Een levering of ophaling samen met een taak op één regel in de planning zetten. De levering blijft bestaan
// (bestelling, leverfiche); ze krijgt de dag en het uur van de taak en haar items hangen ook aan de taak.
export async function leveringInTaak(levering, taak, dagen, koppelingen) {
  const dag = (dagen || []).filter((d) => d.taak_id === taak.id).sort((a, b) => (a.anker === b.anker ? a.dag - b.dag : a.anker === 'start' ? -1 : 1))[0];
  const heeft = new Set((koppelingen || []).filter((k) => k.taak_id === taak.id && k.item_id).map((k) => k.item_id));
  const rijen = (levering.item_ids || []).filter((id) => !heeft.has(id)).map((id) => ({ taak_id: taak.id, soort: 'item', item_id: id }));
  if (rijen.length) { const r = await maps().from('taak_koppelingen').insert(rijen); if (r.error) throw r.error; }
  const a = await maps().from('leveringen').update({ taak_id: taak.id, ...(dag ? { anker: dag.anker, dag: dag.dag, ...(dag.uur_van ? { uur_van: dag.uur_van } : {}) } : {}) }).eq('id', levering.id);
  if (a.error) throw a.error;
  if (!taak.levering_id) { const b = await maps().from('taken').update({ levering_id: levering.id, ...(taak.relatie ? {} : { relatie: 'plaatsing' }) }).eq('id', taak.id); if (b.error) throw b.error; }
}
export async function leveringUitTaak(leveringId) {
  const r = await maps().from('leveringen').update({ taak_id: null }).eq('id', leveringId);
  if (r.error) throw r.error;
}
