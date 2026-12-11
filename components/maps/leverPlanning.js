'use client';

// Leverpunten in de planning. Per leverpunt met een leverancier uit de lijst en een dag komt er een levering in de
// planning (tabel leveringen), en met een ophaaldag ook een ophaling. Ze dragen de elementen van het leverpunt en
// volgen mee als het moment, de leverancier of de elementen wijzigen. Het leverpunt onthoudt welke rijen van hem
// zijn (levering_id, ophaling_id) en met welke stand ze laatst gelijkgezet zijn (plan_sig).
import { maps } from './db';
import { vanDatum, wedstrijd } from '../fiche/dagen';
import { planningVerouderd } from '../fiche/itemPlanning';
import { leverExtra } from './leverpunten';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const planSig = (lp) => JSON.stringify([String(lp.leverancier || '').trim().toLowerCase(), lp.dag || '', lp.uur || '', lp.uur_tot || '', lp.dag_tot || '', lp.ophaal_dag || '', lp.ophaal_uur || '', lp.ophaal_uur_tot || '', lp.ophaal_dag_tot || '', lp.naam || '', [...(lp.items || [])].sort(), leverExtra(lp).map((x) => `${x.aantal} ${x.naam}`)]);
export const moetNaarPlanning = (lp) => (lp.plan_sig || '') !== planSig(lp) && (!!lp.dag || !!lp.ophaal_dag || !!lp.levering_id || !!lp.ophaling_id || leverExtra(lp).length > 0 || (lp.extra_regels || []).length > 0);

// Zet de planning gelijk met dit leverpunt. Geeft de velden terug die op het leverpunt bewaard moeten worden.
export async function leverNaarPlanning(plan, lp, itemIds = null) {
  const sig = planSig(lp); const uit = { plan_sig: sig };
  const naam = String(lp.leverancier || '').trim();
  if (!naam) return { ...uit, plan_stand: 'Kies een leverancier om dit in de planning en de bestelling te zetten.' };
  const lev = await maps().from('leveranciers').select('id, naam').ilike('naam', naam.replace(/[%_\\]/g, (c) => `\\${c}`)).limit(1);
  if (lev.error) throw lev.error;
  const levId = lev.data?.[0]?.id;
  if (!levId) return { ...uit, plan_stand: `"${naam}" staat niet in de lijst van leveranciers: niet in de planning en de bestelling.` };
  let sl = await maps().from('site_leveranciers').select('id').eq('plan_id', plan.id).eq('leverancier_id', levId).maybeSingle();
  if (sl.error) throw sl.error;
  if (!sl.data) { sl = await maps().from('site_leveranciers').insert({ plan_id: plan.id, leverancier_id: levId }).select('id').single(); if (sl.error) throw sl.error; }
  const items = (lp.items || []).filter((id) => UUID.test(id) && (!itemIds || itemIds.has(id)));
  // In de planning heet het naar wie levert: Levering Stad Oostende, Ophaling Stad Oostende. Waar staat in Waar.
  const titelVan = (soort) => `${soort === 'ophaling' ? 'Ophaling' : 'Levering'} ${naam}`;
  const metDag = !!wedstrijd(plan);
  // Rijen die al van een (ander) leverpunt zijn.
  const bezet = new Set((Array.isArray(plan.instellingen?.leverpunten) ? plan.instellingen.leverpunten : []).flatMap((l) => [l.levering_id, l.ophaling_id]).filter(Boolean));
  const dagen = (van, tot) => { if (!tot || tot <= van) return 1; const n = Math.round((new Date(`${tot}T12:00:00`) - new Date(`${van}T12:00:00`)) / 86400000) + 1; return n > 1 && n < 120 ? n : 1; };
  for (const [soort, dag, uur, sleutel, uurTot, dagTot] of [['levering', lp.dag, lp.uur, 'levering_id', lp.uur_tot, lp.dag_tot], ['ophaling', lp.ophaal_dag, lp.ophaal_uur, 'ophaling_id', lp.ophaal_uur_tot, lp.ophaal_dag_tot]]) {
    if (!dag || !metDag) continue; // zonder dag blijft een eerdere rij staan zoals ze is
    const dk = vanDatum(plan, dag);
    const rij = { site_leverancier_id: sl.data.id, soort, anker: dk.anker, dag: dk.dag, uur_van: uur || null, uur_tot: uurTot || null, item_ids: items, wat: null, naam: titelVan(soort), leverpunt_tekst: lp.naam || null, dagen: dagen(dag, dagTot), vrije_dag: dagen(dag, dagTot) > 1 };
    let id = lp[sleutel] || null;
    if (id) { const r = await maps().from('leveringen').update(rij).eq('id', id).select('id'); if (r.error) throw r.error; if (!r.data?.length) id = null; }
    if (!id) {
      // Twee schermen (of twee beurten kort na elkaar) mogen niet elk een rij maken: bestaat er al net zo'n rij die
      // bij geen enkel leverpunt hoort, dan is dat de onze.
      const b = await maps().from('leveringen').select('id').eq('site_leverancier_id', sl.data.id).eq('soort', soort).eq('naam', titelVan(soort)).eq('anker', dk.anker).eq('dag', dk.dag).order('created_at');
      if (b.error) throw b.error;
      id = (b.data || []).map((x) => x.id).find((x) => !bezet.has(x)) || null;
      if (id) { const r = await maps().from('leveringen').update(rij).eq('id', id); if (r.error) throw r.error; }
    }
    if (!id) { const r = await maps().from('leveringen').insert(rij).select('id').single(); if (r.error) throw r.error; id = r.data.id; }
    bezet.add(id);
    uit[sleutel] = id;
  }
  // Wat meegeleverd wordt zonder dat het op het plan staat: een vrije regel in de bestelling van de leverancier,
  // gekoppeld aan de levering en de ophaling van dit leverpunt. Zo staat het ook in zijn bestelling en leverfiche.
  const extra = [];
  for (const x of leverExtra(lp)) {
    const rij = { site_leverancier_id: sl.data.id, wat: x.naam, aantal: x.aantal, eenheid: 'st', levering_id: uit.levering_id || lp.levering_id || null, ophaling_id: uit.ophaling_id || lp.ophaling_id || null, locatie_tekst: lp.bestemming || lp.naam || null };
    let id = x.regel_id || null;
    if (id) { const r = await maps().from('bestelregels').update(rij).eq('id', id).select('id'); if (r.error) throw r.error; if (!r.data?.length) id = null; }
    if (!id) { const r = await maps().from('bestelregels').insert({ plan_id: plan.id, ...rij }).select('id').single(); if (r.error) throw r.error; id = r.data.id; }
    extra.push({ ...x, regel_id: id });
  }
  // Een regel die je bij het leverpunt weghaalde, verdwijnt ook uit de bestelling.
  const weg = (Array.isArray(lp.extra_regels) ? lp.extra_regels : []).filter((id) => UUID.test(id) && !extra.some((x) => x.regel_id === id));
  if (weg.length) { const r = await maps().from('bestelregels').delete().in('id', weg); if (r.error) throw r.error; }
  if (extra.length || weg.length || (lp.extra || []).length) { uit.extra = extra; uit.extra_regels = extra.map((x) => x.regel_id); }
  planningVerouderd(plan.id);
  return { ...uit, plan_stand: metDag ? '' : 'Het plan heeft nog geen wedstrijddag: nog niet in de planning.' };
}
