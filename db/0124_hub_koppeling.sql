-- Koppeling met de FLCS Hub: het live-dashboard (hub.flcs.app/live) toont lagen van een plan op zijn kaart.
--
-- De Hub kiest per wedstrijd een plan en vinkt de lagen aan; de Hub leest enkel (geen schrijven).
-- Zelfde opbouw als de Crewdesk-koppeling (0114): de Hub spreekt de databank aan met een sleutel, hier staat enkel
-- de hash in maps.koppeling_sleutels (soort 'hub'), en de module 'hub' moet aan staan bij de organisatie.

create or replace function maps.module_ids()
returns text[] language sql immutable set search_path to ''
as $$
  select array['stroom','signalisatie','stelling','branding','veiligheid','binnen','groot','terrein','leveranciers','integraties','huisstijl','feedback','mobiel','fiche','stock','gridlab','crewdesk','hub'];
$$;

update maps.organisaties set modules = array_append(modules, 'hub')
 where slug = 'flcs' and not ('hub' = any (modules));

alter table maps.koppeling_sleutels drop constraint if exists koppeling_sleutels_soort_check;
alter table maps.koppeling_sleutels add constraint koppeling_sleutels_soort_check check (soort in ('crewdesk', 'hub'));

-- Plannen van de organisatie, met hun lagen (en het aantal zichtbare items per laag), om in de Hub te kiezen.
create or replace function maps.hub_plannen(p_sleutel text)
returns jsonb language plpgsql stable security definer set search_path to ''
as $$
declare v_org uuid := maps.koppeling_org(p_sleutel, 'hub');
begin
  if v_org is null then raise exception 'Ongeldige sleutel.' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', p.id, 'naam', p.naam, 'van', coalesce(p.wedstrijd_van, e.datum), 'tot', coalesce(p.wedstrijd_tot, e.einddatum),
             'status', p.status, 'gewijzigd', p.updated_at,
             'lagen', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'naam', l.naam, 'map', l.map, 'kleur', l.kleur,
                                  'items', (select count(*) from maps.items i where i.laag_id = l.id and not coalesce(i.verborgen, false)))
                                  order by l.map nulls first, l.volgorde, l.naam)
                                 from maps.lagen l where l.plan_id = p.id), '[]'::jsonb))
           order by coalesce(p.wedstrijd_van, e.datum) desc nulls last, p.naam)
      from maps.plannen p left join maps.events e on e.id = p.event_id
     where p.organisatie_id = v_org and p.verwijderd_op is null), '[]'::jsonb);
end $$;

-- De gekozen lagen van één plan als GeoJSON (zichtbare items). Per item: naam (van het item of het bibliotheekelement)
-- en kleur (stijl van het item, anders van de laag).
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
                            'soort', i.soort)))
                          order by i.volgorde, i.id)
                   from maps.items i left join maps.bibliotheek b on b.id = i.element_id
                  where i.laag_id = l.id and not coalesce(i.verborgen, false)
                    and i.geometrie ->> 'type' in ('Point', 'LineString', 'Polygon', 'MultiPolygon', 'MultiLineString')), '[]'::jsonb))
             order by l.volgorde)
        from maps.lagen l where l.plan_id = p_plan and l.id = any (p_lagen)), '[]'::jsonb));
end $$;

revoke all on function maps.hub_plannen(text) from public;
revoke all on function maps.hub_lezen(text, uuid, uuid[]) from public;
grant execute on function maps.hub_plannen(text) to anon;
grant execute on function maps.hub_lezen(text, uuid, uuid[]) to anon;

-- De hash van de sleutel komt apart (niet in git):
--   insert into maps.koppeling_sleutels (organisatie_id, soort, sleutel_hash)
--   select id, 'hub', '<sha256-hex>' from maps.organisaties where slug = 'flcs';
