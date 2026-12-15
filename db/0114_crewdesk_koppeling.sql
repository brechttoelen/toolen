-- Koppeling met Crewdesk: stewardposten op de kaart, bezetting per tijdvak, inplannen in Crewdesk.
--
-- Een post is een punt met velden.post = { taak_id, taak, instructie, slots: [{ id, dag, van, tot, aantal, toch_wijzigen }] }.
-- Crewdesk schrijft velden.crewdesk (stand per tijdvak: shift, bezet, verzonden) en plan.instellingen.crewdesk
-- (takenlijst, laatste synchronisatie). Crewdesk spreekt de databank aan via drie functies met een sleutel;
-- hier staat enkel de hash van die sleutel.

-- Module (koppeling) per organisatie.
create or replace function maps.module_ids()
returns text[] language sql immutable set search_path to ''
as $$
  select array['stroom','signalisatie','stelling','branding','veiligheid','binnen','groot','terrein','leveranciers','integraties','huisstijl','feedback','mobiel','fiche','stock','gridlab','crewdesk'];
$$;

update maps.organisaties set modules = array_append(modules, 'crewdesk')
 where slug in ('flcs', 'proeftuin') and not ('crewdesk' = any (modules));

-- Werkplek Crew: items met een post.
create or replace function maps.werkplekken_van(v jsonb, p_element uuid, p_laag uuid, p_naam text)
returns text[] language plpgsql stable set search_path to ''
as $function$
declare
  eig jsonb := '{}'; l text := ''; en text := ''; cat text := ''; tw text := ''; r text[] := '{}';
begin
  v := coalesce(v, '{}');
  if p_element is not null then
    select coalesce(b.eigenschappen, '{}'), coalesce(b.categorie, ''), coalesce(b.naam, ''), coalesce(b.tekenwijze, '')
      into eig, cat, en, tw from maps.bibliotheek b where b.id = p_element;
    eig := coalesce(eig, '{}'); cat := coalesce(cat, ''); en := coalesce(en, ''); tw := coalesce(tw, '');
  end if;
  if p_laag is not null then select lower(naam) into l from maps.lagen where id = p_laag; l := coalesce(l, ''); end if;
  if v ? 'sign' or (v -> 'verkeer') ? 'soort' or l ~ '(signali|bord|parking|^verkeer$)' or coalesce(p_naam, '') ~* '^ppo\y' then
    r := array_append(r, 'sign'); end if;
  if (v -> 'stroom') ? 'rol' or coalesce((eig ->> 'kva') ~ '^[0-9.]+$' and (eig ->> 'kva')::numeric > 0, false) or eig ? 'ampere' or eig ? 'stekkerdoos'
     or jsonb_typeof(eig -> 'aansluitingen') = 'array' and jsonb_array_length(eig -> 'aansluitingen') > 0 or eig ? 'kw'
     or l ~ '(stroom|elektr)' or en ~* '(kabelgoot|kabelbrug)' then
    r := array_append(r, 'stroom'); end if;
  if eig ? 'veiligheid' or cat = 'Veiligheid' or v ? 'attesten' or v ? 'publiek' or v ? 'personen'
     or coalesce((eig ->> 'kva') ~ '^[0-9.]+$' and (eig ->> 'kva')::numeric > 0, false)
     or cat ~* '(tent|chapiteau|paviljoen)'
     or l ~ '(veiligheid|ehbo|hulpdienst|nood|evacuatie|brandweer)' then
    r := array_append(r, 'veiligheid'); end if;
  if eig ?| array['wand','totem','frame','drape','vlag','doek','vlaghouder'] or eig ->> 'truss_doek' in ('kubus','boog')
     or (tw = 'lijn' and en ~* '(heras|bouwhek|werfhek)') or v ? 'doeken' or v ? 'doek'
     or l ~ '(branding|doek|sponsor)' then
    r := array_append(r, 'branding'); end if;
  if v ? 'tvcamera' or (v -> 'stelling') ? 'camera' or v ? 'tvkabel' or eig ?| array['kabelcam','tvcamera','kraan']
     or cat = 'TV-compound' or eig ->> 'subgroep' = 'Camera''s' or (eig -> 'stelling3d') ? 'camera'
     or l ~ '^(tv|camera|broadcast|compound)' then
    r := array_append(r, 'tv'); end if;
  if v ? 'post' then
    r := array_append(r, 'crew'); end if;
  return r;
end $function$;

create or replace function maps.plan_werkplek_sleutels(p_wp text[])
returns text[] language sql immutable set search_path to ''
as $$
  select array['claims', 'groepen', 'verborgen_elementen']
      || case when 'sign' = any (p_wp) then array['signalisatie', 'verkeer'] else '{}'::text[] end
      || case when 'stroom' = any (p_wp) then array['stroom'] else '{}'::text[] end
      || case when 'veiligheid' = any (p_wp) then array['brandveiligheid', 'attesten'] else '{}'::text[] end
      || case when 'branding' = any (p_wp) then array['branding'] else '{}'::text[] end
      || case when 'tv' = any (p_wp) then array['tv'] else '{}'::text[] end
      || case when 'crew' = any (p_wp) then array['crew'] else '{}'::text[] end;
$$;

-- Sleutels van koppelingen (enkel de hash). Geen policies: enkel de functies hieronder lezen ze.
create table if not exists maps.koppeling_sleutels (
  id uuid primary key default gen_random_uuid(),
  organisatie_id uuid not null references maps.organisaties(id) on delete cascade,
  soort text not null check (soort in ('crewdesk')),
  sleutel_hash text not null,
  created_at timestamptz not null default now(),
  unique (organisatie_id, soort)
);
alter table maps.koppeling_sleutels enable row level security;
revoke all on maps.koppeling_sleutels from anon, authenticated;

create or replace function maps.koppeling_org(p_sleutel text, p_soort text)
returns uuid language sql stable security definer set search_path to ''
as $$
  select k.organisatie_id from maps.koppeling_sleutels k
   where k.soort = p_soort and length(coalesce(p_sleutel, '')) >= 32
     and k.sleutel_hash = encode(extensions.digest(p_sleutel, 'sha256'), 'hex')
     and maps.org_heeft_module(k.organisatie_id, p_soort);
$$;
revoke all on function maps.koppeling_org(text, text) from public, anon, authenticated;

-- Plannen van de organisatie, om in Crewdesk een event aan een plan te koppelen.
create or replace function maps.crewdesk_plannen(p_sleutel text)
returns jsonb language plpgsql stable security definer set search_path to ''
as $$
declare v_org uuid := maps.koppeling_org(p_sleutel, 'crewdesk');
begin
  if v_org is null then raise exception 'Ongeldige sleutel.' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', p.id, 'naam', p.naam, 'event', e.naam, 'van', coalesce(p.wedstrijd_van, e.datum), 'tot', coalesce(p.wedstrijd_tot, e.einddatum), 'gewijzigd', p.updated_at) order by p.updated_at desc)
      from maps.plannen p left join maps.events e on e.id = p.event_id
     where p.organisatie_id = v_org and p.verwijderd_op is null), '[]'::jsonb);
end $$;

-- Posten en zones van één plan. Zones = lagen in de map "Crew".
create or replace function maps.crewdesk_lezen(p_sleutel text, p_plan uuid)
returns jsonb language plpgsql stable security definer set search_path to ''
as $$
declare v_org uuid := maps.koppeling_org(p_sleutel, 'crewdesk'); v_plan maps.plannen;
begin
  if v_org is null then raise exception 'Ongeldige sleutel.' using errcode = '42501'; end if;
  select * into v_plan from maps.plannen where id = p_plan and organisatie_id = v_org and verwijderd_op is null;
  if v_plan.id is null then raise exception 'Plan niet gevonden.' using errcode = 'P0002'; end if;
  return jsonb_build_object(
    'plan', jsonb_build_object('id', v_plan.id, 'naam', v_plan.naam, 'van', v_plan.wedstrijd_van, 'tot', v_plan.wedstrijd_tot, 'crew', v_plan.instellingen -> 'crew'),
    'zones', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'naam', l.naam, 'kleur', l.kleur) order by l.volgorde)
                         from maps.lagen l where l.plan_id = p_plan and l.map = 'Crew'), '[]'::jsonb),
    'posten', coalesce((select jsonb_agg(jsonb_build_object(
                           'id', i.id, 'naam', i.naam, 'laag_id', i.laag_id,
                           'lng', i.geometrie -> 'coordinates' -> 0, 'lat', i.geometrie -> 'coordinates' -> 1,
                           'post', i.velden -> 'post', 'crewdesk', i.velden -> 'crewdesk', 'gewijzigd', i.updated_at))
                         from maps.items i
                        where i.plan_id = p_plan and i.velden ? 'post' and i.geometrie ->> 'type' = 'Point'), '[]'::jsonb)
  );
end $$;

-- Crewdesk schrijft terug: takenlijst en status in het plan, per post de bezetting (als Crewdesk ze wijzigde) en de stand.
-- p_data = { instellingen: {...}, posten: [{ id, gewijzigd, post?: {...}, crewdesk: {...} }] }
create or replace function maps.crewdesk_schrijven(p_sleutel text, p_plan uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path to ''
as $$
declare v_org uuid := maps.koppeling_org(p_sleutel, 'crewdesk'); r jsonb; n int := 0;
begin
  if v_org is null then raise exception 'Ongeldige sleutel.' using errcode = '42501'; end if;
  if not exists (select 1 from maps.plannen where id = p_plan and organisatie_id = v_org and verwijderd_op is null) then
    raise exception 'Plan niet gevonden.' using errcode = 'P0002';
  end if;
  if p_data ? 'instellingen' then
    update maps.plannen set instellingen = jsonb_set(coalesce(instellingen, '{}'::jsonb), '{crew}', p_data -> 'instellingen', true)
     where id = p_plan and (instellingen -> 'crew') is distinct from (p_data -> 'instellingen');
  end if;
  for r in select * from jsonb_array_elements(coalesce(p_data -> 'posten', '[]'::jsonb)) loop
    -- Met een post: enkel als niemand hem intussen in Toolen wijzigde (anders volgt het bij de volgende synchronisatie).
    update maps.items i
       set velden = case when r ? 'post' then jsonb_set(coalesce(i.velden, '{}'::jsonb), '{post}', r -> 'post', true) else coalesce(i.velden, '{}'::jsonb) end
                    || jsonb_build_object('crewdesk', r -> 'crewdesk'),
           bewerkt_door = null
     where i.id = (r ->> 'id')::uuid and i.plan_id = p_plan and i.velden ? 'post'
       and (not r ? 'post' or i.updated_at = (r ->> 'gewijzigd')::timestamptz)
       and ((r ? 'post' and (i.velden -> 'post') is distinct from (r -> 'post')) or (i.velden -> 'crewdesk') is distinct from (r -> 'crewdesk'));
    if found then n := n + 1; end if;
  end loop;
  return jsonb_build_object('bijgewerkt', n);
end $$;

revoke all on function maps.crewdesk_plannen(text) from public;
revoke all on function maps.crewdesk_lezen(text, uuid) from public;
revoke all on function maps.crewdesk_schrijven(text, uuid, jsonb) from public;
grant execute on function maps.crewdesk_plannen(text) to anon;
grant execute on function maps.crewdesk_lezen(text, uuid) to anon;
grant execute on function maps.crewdesk_schrijven(text, uuid, jsonb) to anon;

-- Een bewerker kan beperkt worden tot de werkplek Crew.
alter table maps.leden drop constraint if exists leden_werkplekken_check;
alter table maps.leden add constraint leden_werkplekken_check check (werkplekken <@ array['sign','stroom','veiligheid','branding','tv','crew']::text[]);
alter table maps.uitnodigingen drop constraint if exists uitnodigingen_werkplekken_check;
alter table maps.uitnodigingen add constraint uitnodigingen_werkplekken_check check (werkplekken <@ array['sign','stroom','veiligheid','branding','tv','crew']::text[]);
