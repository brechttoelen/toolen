-- Crew als onderdeel van een deellink, zoals Constructies en Leverplan: { soort: 'crew', partij: <site_leverancier id> }.
-- Vervangt de aparte briefinglink van 0117 (site_leveranciers.briefing_token, maps.crew_briefing): een bestaande
-- briefinglink wordt een gewone deellink met hetzelfde token, zodat hij blijft werken (/d/b/<token> stuurt door).

create or replace function maps.deel_link_crew(p_token text, p_deel text)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  dl maps.deel_links%rowtype;
  pl maps.plannen%rowtype;
  sl maps.site_leveranciers%rowtype;
  v_deel jsonb;
begin
  if p_token is null or length(p_token) < 20 then return null; end if;
  select * into dl from maps.deel_links
   where token = p_token and ingetrokken_op is null and (geldig_tot is null or geldig_tot > now());
  if not found then return null; end if;
  if not maps.org_deelbaar(dl.organisatie_id) then return null; end if;
  select e into v_deel from jsonb_array_elements(case when jsonb_typeof(dl.opties -> 'onderdelen') = 'array' then dl.opties -> 'onderdelen' else '[]'::jsonb end) e
   where e ->> 'id' = p_deel and e ->> 'soort' = 'crew' limit 1;
  if v_deel is null then return null; end if;
  select * into pl from maps.plannen where id = dl.plan_id and verwijderd_op is null;
  if not found then return null; end if;
  select * into sl from maps.site_leveranciers where id::text = v_deel ->> 'partij' and plan_id = pl.id;
  if not found then return null; end if;
  return jsonb_build_object(
    'partij', jsonb_build_object('naam', (select l.naam from maps.leveranciers l where l.id = sl.leverancier_id), 'kleur', sl.crew_kleur),
    'organisatie', (select coalesce(nullif(o.kort, ''), o.naam) from maps.organisaties o where o.id = dl.organisatie_id),
    'event', (select e.naam from maps.events e where e.id = pl.event_id),
    'plan', jsonb_build_object('id', pl.id, 'naam', pl.naam, 'editie_naam', pl.editie_naam, 'locatie', pl.locatie, 'centrum', pl.centrum,
                               'wedstrijd_van', pl.wedstrijd_van, 'wedstrijd_tot', pl.wedstrijd_tot,
                               'instellingen', jsonb_build_object('fotoVl', pl.instellingen -> 'fotoVl')),
    'posten', coalesce((select jsonb_agg(jsonb_build_object(
                 'id', i.id, 'naam', i.naam, 'geometrie', case when coalesce((i.velden -> 'post' ->> 'algemeen')::boolean, false) then null else i.geometrie end,
                 'zone', case when lg.id is not null then jsonb_build_object('naam', lg.naam, 'kleur', lg.kleur) end,
                 'rol', i.velden -> 'post' -> 'extern' ->> 'rol',
                 'instructie', i.velden -> 'post' ->> 'instructie',
                 'algemeen', coalesce((i.velden -> 'post' ->> 'algemeen')::boolean, false),
                 'slots', coalesce((select jsonb_agg(jsonb_build_object('dag', x ->> 'dag', 'van', x ->> 'van', 'tot', x ->> 'tot', 'aantal', x -> 'aantal'))
                                      from jsonb_array_elements(case when jsonb_typeof(i.velden -> 'post' -> 'slots') = 'array' then i.velden -> 'post' -> 'slots' else '[]'::jsonb end) x), '[]'::jsonb))
                 order by lg.volgorde nulls last, i.naam)
                 from maps.items i left join maps.lagen lg on lg.id = i.laag_id
                where i.plan_id = pl.id and not coalesce(i.verborgen, false)
                  and i.velden -> 'post' -> 'extern' ->> 'sl' = sl.id::text), '[]'::jsonb)
  );
end $$;
revoke all on function maps.deel_link_crew(text, text) from public;
grant execute on function maps.deel_link_crew(text, text) to anon, authenticated;

-- De bundel (tabs van de deelpagina) kent het onderdeel crew.
do $mig$
declare d text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'maps' and p.proname = 'deel_link_bundel';
  if position($a$'constructies', 'crew')$a$ in d) = 0 then
    if position($a$'leverplan', 'constructies')$a$ in d) = 0 then raise exception 'deel_link_bundel: soorten niet gevonden'; end if;
    d := replace(d, $a$'leverplan', 'constructies')$a$, $a$'leverplan', 'constructies', 'crew')$a$);
    execute d;
  end if;
end $mig$;

-- Bestaande briefinglinks worden deellinks met hetzelfde token.
do $mig$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'maps' and table_name = 'site_leveranciers' and column_name = 'briefing_token') then
    -- Het token blijft hetzelfde: de trigger die een nieuw token zet, even uit.
    alter table maps.deel_links disable trigger deel_links_token;
    insert into maps.deel_links (organisatie_id, plan_id, token, naam, laag_ids, live, opties)
    select sl.organisatie_id, sl.plan_id, sl.briefing_token, 'Crew · ' || coalesce(l.naam, 'partij'), '{}'::uuid[], true,
           jsonb_build_object('taal', 'nl', 'pdf', false, 'notities', false, 'attesten', false, 'opmerkingen', false, 'materialen', false,
                              'onderdelen', jsonb_build_array(jsonb_build_object('id', substr(md5(sl.id::text), 1, 8), 'soort', 'crew', 'naam', 'Crew', 'partij', sl.id)))
      from maps.site_leveranciers sl left join maps.leveranciers l on l.id = sl.leverancier_id
     where sl.briefing_token is not null
       and not exists (select 1 from maps.deel_links x where x.token = sl.briefing_token);
    alter table maps.deel_links enable trigger deel_links_token;
    drop function if exists maps.crew_briefing(text);
    drop index if exists maps.site_leveranciers_briefing_token_uniek;
    alter table maps.site_leveranciers drop constraint if exists site_leveranciers_briefing_token_vorm;
    alter table maps.site_leveranciers drop column briefing_token;
  end if;
end $mig$;
