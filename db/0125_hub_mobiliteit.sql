-- 0125: maps.hub_lezen geeft per item ook het id en de mobiliteitsvelden (velden.mob) mee, voor de verkeersstatus
-- per aanrijroute en doelgroep in het live-dashboard van de FLCS Hub. Enkel uitbreiding; de rest blijft gelijk.

-- De gekozen lagen van één plan als GeoJSON (zichtbare items). Per item: naam (van het item of het bibliotheekelement)
-- en kleur (stijl van het item, anders van de laag). Sinds 0125 ook het id van het item en de mobiliteitsvelden.
create or replace function maps.hub_lezen(p_sleutel text, p_plan uuid, p_lagen uuid[])
returns jsonb language plpgsql stable security definer set search_path to ''
as $$
declare v_org uuid := maps.koppeling_org(p_sleutel, 'hub'); v_plan maps.plannen;
begin
  if v_org is null then raise exception 'Ongeldige sleutel.' using errcode = '42501'; end if;
  select * into v_plan from maps.plannen where id = p_plan and organisatie_id = v_org and verwijderd_op is null;
  if v_plan.id is null then raise exception 'Plan niet gevonden.' using errcode = 'P0002'; end if;
  return jsonb_build_object(
    'plan', jsonb_build_object('id', v_plan.id, 'naam', v_plan.naam, 'gewijzigd', v_plan.updated_at),
    'lagen', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', l.id, 'naam', l.naam, 'map', l.map, 'kleur', l.kleur, 'gewijzigd', l.updated_at,
               'features', coalesce((
                 select jsonb_agg(jsonb_build_object(
                          'type', 'Feature', 'geometry', i.geometrie,
                          'properties', jsonb_strip_nulls(jsonb_build_object(
                            'naam', coalesce(nullif(i.naam, ''), b.naam),
                            'kleur', coalesce(i.stijl ->> 'kleur', l.kleur),
                            'soort', i.soort,
                            'id', i.id,
                            -- Mobiliteit (doelgroep, type, aanrijroute van een parking ...), enkel de gekende sleutels.
                            'mob', nullif(jsonb_strip_nulls(jsonb_build_object(
                              'soort', i.velden #>> '{mob,soort}', 'doelgroep', i.velden #>> '{mob,doelgroep}', 'type', i.velden #>> '{mob,type}',
                              'groep', i.velden #>> '{mob,groep}', 'plaatsen', i.velden #> '{mob,plaatsen}', 'route', i.velden #>> '{mob,route}',
                              'deel_van', i.velden #>> '{mob,deel_van}', 'telt', i.velden #>> '{mob,telt}', 'wijze', i.velden #>> '{mob,wijze}')), '{}'::jsonb))))
                          order by i.volgorde, i.id)
                   from maps.items i left join maps.bibliotheek b on b.id = i.element_id
                  where i.laag_id = l.id and not coalesce(i.verborgen, false)
                    and i.geometrie ->> 'type' in ('Point', 'LineString', 'Polygon', 'MultiPolygon', 'MultiLineString')), '[]'::jsonb))
             order by l.volgorde)
        from maps.lagen l where l.plan_id = p_plan and l.id = any (p_lagen)), '[]'::jsonb));
end $$;

