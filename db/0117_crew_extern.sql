-- Crew: een post kan bemand worden door een externe partij (een leverancier van de site, bv. een securityfirma).
-- Zo'n post staat in velden.post.extern = { sl: <site_leverancier id>, rol: <tekst> } en gaat niet naar Crewdesk.
-- Per partij: een kleur (kaart, fiche) en een eigen briefinglink zonder login.
alter table maps.site_leveranciers add column if not exists crew_kleur text;
alter table maps.site_leveranciers add column if not exists briefing_token text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'site_leveranciers_crew_kleur_vorm') then
    alter table maps.site_leveranciers add constraint site_leveranciers_crew_kleur_vorm check (crew_kleur is null or crew_kleur ~ '^#[0-9A-Fa-f]{6}$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'site_leveranciers_briefing_token_vorm') then
    alter table maps.site_leveranciers add constraint site_leveranciers_briefing_token_vorm check (briefing_token is null or length(briefing_token) >= 32);
  end if;
end $$;
create unique index if not exists site_leveranciers_briefing_token_uniek on maps.site_leveranciers (briefing_token) where briefing_token is not null;

-- Briefing voor een externe partij: haar posten met zone, rol, instructie en tijdvakken. Zonder login: het token
-- van de link bewijst de toegang. Geen stand uit Crewdesk en geen andere velden van het item.
create or replace function maps.crew_briefing(p_token text)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $$
  with s as (
    select sl.* from maps.site_leveranciers sl
     where p_token is not null and length(p_token) >= 32 and sl.briefing_token = p_token and maps.org_deelbaar(sl.organisatie_id)
  ), pl as (
    select p.* from maps.plannen p join s on s.plan_id = p.id where p.verwijderd_op is null
  )
  select jsonb_build_object(
    'partij', jsonb_build_object('naam', (select l.naam from maps.leveranciers l where l.id = s.leverancier_id), 'kleur', s.crew_kleur),
    'organisatie', (select coalesce(nullif(o.kort, ''), o.naam) from maps.organisaties o where o.id = s.organisatie_id),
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
                  and i.velden -> 'post' -> 'extern' ->> 'sl' = s.id::text), '[]'::jsonb)
  )
  from s join pl on pl.id = s.plan_id;
$$;
revoke all on function maps.crew_briefing(text) from public;
grant execute on function maps.crew_briefing(text) to anon, authenticated;
