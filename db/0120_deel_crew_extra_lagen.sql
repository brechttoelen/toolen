-- Onderdeel Crew van een deellink: extra lagen op het kaartje en in de PDF (zoals bij Mobiliteit).
-- v_deel.extra_laag_ids = lijst laag-id's; hun items, lagen en elementen komen mee (zonder notities of andere velden).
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
  v_extra uuid[];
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
  -- Extra lagen op het kaartje (zoals bij Mobiliteit): enkel lagen van dit plan, geen binnenplannen en geen crewposten.
  v_extra := array(select l.id from maps.lagen l where l.plan_id = pl.id and l.id::text in (select jsonb_array_elements_text(case when jsonb_typeof(v_deel -> 'extra_laag_ids') = 'array' then v_deel -> 'extra_laag_ids' else '[]'::jsonb end)));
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
                  and i.velden -> 'post' -> 'extern' ->> 'sl' = sl.id::text), '[]'::jsonb),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'naam', i.naam, 'soort', i.soort, 'element_id', i.element_id, 'laag_id', i.laag_id,
                         'geometrie', i.geometrie, 'parameters', i.parameters, 'stijl', i.stijl,
                         'velden', jsonb_strip_nulls(jsonb_build_object('spiegel', i.velden -> 'spiegel', 'nr', i.velden -> 'nr'))))
                         from maps.items i where i.plan_id = pl.id and i.laag_id = any(v_extra) and not coalesce(i.verborgen, false)
                          and not (coalesce(i.velden, '{}'::jsonb) ? 'binnen') and not (coalesce(i.velden, '{}'::jsonb) ? 'post') and i.geometrie is not null), '[]'::jsonb),
    'lagen', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'naam', l.naam, 'kleur', l.kleur, 'stijl', l.stijl, 'zichtbaar', true, 'printbaar', true, 'volgorde', l.volgorde))
                         from maps.lagen l where l.id = any(v_extra)), '[]'::jsonb),
    'elementen', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'naam', b.naam, 'categorie', b.categorie, 'tekenwijze', b.tekenwijze,
                             'breedte_m', b.breedte_m, 'diepte_m', b.diepte_m, 'eenheid_m', b.eenheid_m, 'hoogte_m', b.hoogte_m, 'stijl', b.stijl, 'icoon', b.icoon,
                             'eigenschappen', coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(b.eigenschappen) e
                                where e.key in ('tekening_ref', 'tekening', 'doek', 'doek_kleur', 'kleur', 'afmeting', 'fietsen_per_stuk', 'module', 'banen', 'helling', 'stapelbaar', 'rijen_standaard', 'tekening_rekken', 'telt_als')), '{}'::jsonb)))
                             from maps.bibliotheek b where b.id in (select i.element_id from maps.items i where i.plan_id = pl.id and i.laag_id = any(v_extra) and not coalesce(i.verborgen, false))), '[]'::jsonb)
  );
end $$;
revoke all on function maps.deel_link_crew(text, text) from public;
grant execute on function maps.deel_link_crew(text, text) to anon, authenticated;
