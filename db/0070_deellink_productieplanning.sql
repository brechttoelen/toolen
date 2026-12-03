-- Deellink met productieplanning (opties.planning = true), bv. voor de stad:
-- alle taken en leveringen per dag met wat, waar en wie (firma of vrije tekst, nooit namen of nummers
-- van personen). Zonder die optie blijft het zoals voor een leverancier: enkel zijn eigen momenten.
create or replace function maps.deel_link_planning(p_token text)
 returns jsonb language plpgsql security definer set search_path to 'maps', 'public' as $function$
declare
  dl maps.deel_links%rowtype;
  pl maps.plannen%rowtype;
  lev text;
begin
  if p_token is null or length(p_token) < 20 then return null; end if;
  select * into dl from maps.deel_links
   where token = p_token and ingetrokken_op is null and (geldig_tot is null or geldig_tot > now());
  if not found then return null; end if;
  if not maps.org_deelbaar(dl.organisatie_id) then return null; end if;
  select * into pl from maps.plannen where id = dl.plan_id;
  if not found then return null; end if;

  if coalesce((dl.opties->>'planning')::boolean, false) and maps.org_heeft_module(dl.organisatie_id, 'fiche') then
    return jsonb_build_object(
      'volledig', true,
      'plan', jsonb_build_object('wedstrijd_van', pl.wedstrijd_van, 'wedstrijd_tot', pl.wedstrijd_tot),
      'momenten', coalesce((
        with in_taak as (
          select l.* from maps.leveringen l
           where l.plan_id = pl.id and l.taak_id is not null
             and exists (select 1 from maps.taken t join maps.taak_dagen d on d.taak_id = t.id where t.id = l.taak_id and not t.voorbereiding)
        )
        select jsonb_agg(m.j) from (
          select jsonb_build_object('id', l.id, 'soort', l.soort, 'titel', nullif(btrim(l.naam), ''), 'anker', l.anker, 'dag', l.dag, 'dagen', l.dagen, 'vrije_dag', l.vrije_dag,
                   'uur_van', l.uur_van, 'uur_tot', l.uur_tot, 'wat', l.wat, 'status', l.status, 'wie', lv.naam, 'waar', null,
                   'item_ids', coalesce((select jsonb_agg(i.id) from maps.items i
                                          where i.plan_id = pl.id and not coalesce(i.verborgen, false)
                                            and (i.id = any(l.item_ids) or i.laag_id = any(l.laag_ids))), '[]'::jsonb)) as j
            from maps.leveringen l
            left join maps.site_leveranciers sl on sl.id = l.site_leverancier_id
            left join maps.leveranciers lv on lv.id = sl.leverancier_id
           where l.plan_id = pl.id and l.anker is not null and l.id not in (select x.id from in_taak x)
          union all
          select jsonb_build_object('id', d.id, 'soort', case when t.relatie = 'afbraak' then 'weghalen' else 'plaatsen' end, 'titel', t.titel, 'label', nullif(btrim(t.soort), ''),
                   'anker', d.anker, 'dag', d.dag, 'uur_van', d.uur_van, 'uur_tot', d.uur_tot, 'status', d.status,
                   'wat', (select string_agg(nullif(btrim(x.wat), ''), ' · ') from in_taak x where x.taak_id = t.id),
                   'met', (select jsonb_agg(distinct x.soort) from in_taak x where x.taak_id = t.id),
                   'wie', coalesce(lv.naam, nullif(btrim(t.wie_tekst), '')),
                   'waar', nullif(btrim(t.waar_tekst), ''),
                   'item_ids', coalesce((select jsonb_agg(distinct i.id) from maps.items i
                                          where i.plan_id = pl.id and not coalesce(i.verborgen, false)
                                            and (exists (select 1 from maps.taak_koppelingen k where k.taak_id = t.id
                                                          and (i.id = k.item_id or (k.groep_id is not null and i.groep_id = k.groep_id) or (k.laag_id is not null and i.laag_id = k.laag_id)))
                                                 or exists (select 1 from in_taak x where x.taak_id = t.id and (i.id = any(x.item_ids) or i.laag_id = any(x.laag_ids))))), '[]'::jsonb)) as j
            from maps.taken t
            join maps.taak_dagen d on d.taak_id = t.id
            left join maps.leveranciers lv on lv.id = t.wie_leverancier_id
           where t.plan_id = pl.id and not t.voorbereiding
        ) m), '[]'::jsonb)
    );
  end if;

  lev := lower(btrim(coalesce(nullif(btrim(dl.opties->>'leverancier'), ''),
                              case when lower(dl.opties->'ontvanger'->>'soort') = 'leverancier' then coalesce(nullif(btrim(dl.opties->'ontvanger'->>'naam'), ''), dl.naam) end, '')));
  if lev = '' then return null; end if;

  return jsonb_build_object(
    'plan', jsonb_build_object('wedstrijd_van', pl.wedstrijd_van, 'wedstrijd_tot', pl.wedstrijd_tot),
    'momenten', coalesce((
      with mijn_lev as (
        select l.* from maps.leveringen l
          join maps.site_leveranciers sl on sl.id = l.site_leverancier_id
          join maps.leveranciers lv on lv.id = sl.leverancier_id
         where l.plan_id = pl.id and lower(btrim(lv.naam)) = lev
      ), in_taak as (
        select l.* from mijn_lev l
         where l.taak_id is not null
           and exists (select 1 from maps.taken t join maps.taak_dagen d on d.taak_id = t.id where t.id = l.taak_id and not t.voorbereiding)
      )
      select jsonb_agg(m.j) from (
        select jsonb_build_object('id', l.id, 'soort', l.soort, 'titel', nullif(btrim(l.naam), ''), 'anker', l.anker, 'dag', l.dag, 'dagen', l.dagen, 'vrije_dag', l.vrije_dag,
                 'uur_van', l.uur_van, 'uur_tot', l.uur_tot, 'wat', l.wat, 'status', l.status,
                 'item_ids', coalesce((select jsonb_agg(i.id) from maps.items i
                                        where i.plan_id = pl.id and not coalesce(i.verborgen, false)
                                          and (i.id = any(l.item_ids) or i.laag_id = any(l.laag_ids))), '[]'::jsonb)) as j
          from mijn_lev l
         where l.id not in (select x.id from in_taak x)
        union all
        select jsonb_build_object('id', d.id, 'soort', case when t.relatie = 'afbraak' then 'weghalen' else 'plaatsen' end, 'titel', t.titel,
                 'anker', d.anker, 'dag', d.dag, 'uur_van', d.uur_van, 'uur_tot', d.uur_tot,
                 'wat', (select string_agg(nullif(btrim(x.wat), ''), ' · ') from in_taak x where x.taak_id = t.id), 'status', d.status,
                 'met', (select jsonb_agg(distinct x.soort) from in_taak x where x.taak_id = t.id),
                 'item_ids', coalesce((select jsonb_agg(distinct i.id) from maps.items i
                                        where i.plan_id = pl.id and not coalesce(i.verborgen, false)
                                          and (exists (select 1 from maps.taak_koppelingen k where k.taak_id = t.id
                                                        and (i.id = k.item_id or (k.groep_id is not null and i.groep_id = k.groep_id) or (k.laag_id is not null and i.laag_id = k.laag_id)))
                                               or exists (select 1 from in_taak x where x.taak_id = t.id and (i.id = any(x.item_ids) or i.laag_id = any(x.laag_ids))))), '[]'::jsonb)) as j
          from maps.taken t
          join maps.taak_dagen d on d.taak_id = t.id
          left join maps.leveranciers lv on lv.id = t.wie_leverancier_id
         where t.plan_id = pl.id and not t.voorbereiding
           and (lower(btrim(coalesce(lv.naam, ''))) = lev or t.id in (select x.taak_id from in_taak x))
      ) m), '[]'::jsonb)
  );
end $function$;
