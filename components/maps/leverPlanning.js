'use client';

// Leverpunten in de planning. Per leverpunt met een leverancier uit de lijst en een dag komt er een levering in de
// planning (tabel leveringen), en met een ophaaldag ook een ophaling. Ze dragen de elementen van het leverpunt en
// volgen mee als het moment, de leverancier of de elementen wijzigen. Het leverpunt onthoudt welke rijen van hem
// zijn (levering_id, ophaling_id) en met welke stand ze laatst gelijkgezet zijn (plan_sig).
import { maps } from './db';
import { vanDatum, wedstrijd } from '../fiche/dagen';
import { planningVerouderd } from '../fiche/itemPlanning';
import { leverTitel, leverExtra } from './leverpunten';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const planSig = (lp) => JSON.stringify([String(lp.leverancier || '').trim().toLowerCase(), lp.dag || '', lp.uur || '', lp.uur_tot || '', lp.dag_tot || '', lp.ophaal_dag || '', lp.ophaal_uur || '', lp.ophaal_uur_tot || '', lp.ophaal_dag_tot || '', lp.naam || '', [...(lp.items || [])].sort(), leverExtra(lp).map((x) => `${x.aantal} ${x.naam}`)]);
export const moetNaarPlanning = (lp) => (lp.plan_sig || '') !== planSig(lp) && (!!lp.dag || !!lp.ophaal_dag || !!lp.levering_id || !!lp.ophaling_id);

// Zet de planning gelijk met dit leverpunt. Geeft de velden terug die op het leverpunt bewaard moeten worden.
export async function leverNaarPlanning(plan, lp, itemIds = null) {
  const sig = planSig(lp); const uit = { plan_sig: sig };
  const naam = String(lp.leverancier || '').trim();
  if (!naam || !wedstrijd(plan)) return { ...uit, plan_stand: !naam ? 'Kies een leverancier om dit in de planning te zetten.' : 'Het plan heeft nog geen wedstrijddag.' };
  const lev = await maps().from('leveranciers').select('id, naam').ilike('naam', naam.replace(/[%_\\]/g, (c) => `\\${c}`)).limit(1);
  if (lev.error) throw lev.error;
  const levId = lev.data?.[0]?.id;
  if (!levId) return { ...uit, plan_stand: `"${naam}" staat niet in de lijst van leveranciers: niet in de planning.` };
  let sl = await maps().from('site_leveranciers').select('id').eq('plan_id', plan.id).eq('leverancier_id', levId).maybeSingle();
  if (sl.error) throw sl.error;
  if (!sl.data) { sl = await maps().from('site_leveranciers').insert({ plan_id: plan.id, leverancier_id: levId }).select('id').single(); if (sl.error) throw sl.error; }
  const items = (lp.items || []).filter((id) => UUID.test(id) && (!itemIds || itemIds.has(id)));
  const titel = [leverTitel(lp), lp.naam].filter(Boolean).join(' · ');
  const dagen = (van, tot) => { if (!tot || tot <= van) return 1; const n = Math.round((new Date(`${tot}T12:00:00`) - new Date(`${van}T12:00:00`)) / 86400000) + 1; return n > 1 && n < 120 ? n : 1; };
  for (const [soort, dag, uur, sleutel, uurTot, dagTot] of [['levering', lp.dag, lp.uur, 'levering_id', lp.uur_tot, lp.dag_tot], ['ophaling', lp.ophaal_dag, lp.ophaal_uur, 'ophaling_id', lp.ophaal_uur_tot, lp.ophaal_dag_tot]]) {
    if (!dag) continue; // zonder dag blijft een eerdere rij staan zoals ze is
    const dk = vanDatum(plan, dag);
    const rij = { site_leverancier_id: sl.data.id, soort, anker: dk.anker, dag: dk.dag, uur_van: uur || null, uur_tot: uurTot || null, item_ids: items, wat: leverExtra(lp).map((x) => `${x.aantal} ${x.naam}`).join(', ') || null, naam: titel, leverpunt_tekst: lp.naam || null, dagen: dagen(dag, dagTot), vrije_dag: dagen(dag, dagTot) > 1 };
    let id = lp[sleutel] || null;
    if (id) { const r = await maps().from('leveringen').update(rij).eq('id', id).select('id'); if (r.error) throw r.error; if (!r.data?.length) id = null; }
    if (!id) { const r = await maps().from('leveringen').insert(rij).select('id').single(); if (r.error) throw r.error; id = r.data.id; }
    uit[sleutel] = id;
  }
  planningVerouderd(plan.id);
  return { ...uit, plan_stand: '' };
}
