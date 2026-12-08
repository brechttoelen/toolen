-- Gedeelde link: onderdeel "Stroom". Het overzicht uit de fiche (stroompunten, wat de kaart eraan hangt, uren,
-- materiaal, wie aansluit), alleen-lezen. De pagina rekent met dezelfde code als de fiche en de PDF; hier komt enkel
-- wat daarvoor nodig is: de stroompunten, de items die met stroom te maken hebben (plus gebouwen en ruimtes), hun
-- elementen, de vaste aansluitingen waarnaar verwezen wordt, de namen van de leveranciers en de planning per punt.

create or replace function maps.deel_link_stroom(p_token text, p_deel text)
returns jsonb language plpgsql security definer set search_path to 'maps', 'public' as $$
declare
  dl maps.deel_links%rowtype;
  pl maps.plannen%rowtype;
  v_deel jsonb;
  v_items jsonb;
  v_el uuid[];
  v_va uuid[];
  v_lev uuid[];
begin
  if p_token is null or length(p_token) < 20 then return null; end if;
  select * into dl from maps.deel_links
   where token = p_token and ingetrokken_op is null and (geldig_tot is null or geldig_tot > now());
  if not found then return null; end if;
  if not maps.org_deelbaar(dl.organisatie_id) then return null; end if;
  select e into v_deel from jsonb_array_elements(case when jsonb_typeof(dl.opties->'onderdelen') = 'array' then dl.opties->'onderdelen' else '[]'::jsonb end) e
   where e->>'id' = p_deel and e->>'soort' = 'stroom' limit 1;
  if v_deel is null then return null; end if;
  select * into pl from maps.plannen where id = dl.plan_id;
  if not found then return null; end if;

  -- Items: alles met een rol in Stroom (zelf ingesteld of via het element), plus gebouwen en ruimtes van binnenplannen.
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', i.id, 'naam', i.naam, 'soort', i.soort, 'element_id', i.element_id, 'laag_id', i.laag_id, 'geometrie', i.geometrie,
           'velden', jsonb_strip_nulls(jsonb_build_object(
             'stroom', i.velden->'stroom', 'binnen', i.velden->'binnen', 'ruimte', i.velden->'ruimte', 'functies', i.velden->'functies',
             'binnenplan', case when i.velden ? 'binnenplan' then true end)))), '[]'::jsonb),
         array_agg(distinct i.element_id) filter (where i.element_id is not null)
    into v_items, v_el
    from maps.items i
    left join maps.bibliotheek b on b.id = i.element_id
   where i.plan_id = pl.id and not coalesce(i.verborgen, false)
     and (i.velden ? 'stroom' or i.velden ? 'ruimte' or i.velden ? 'binnenplan'
          or b.eigenschappen ?| array['aansluitingen', 'kva', 'kw', 'eigen_generator', 'generatorplek', 'doorlus', 'stekkerdoos', 'ampere']);

  -- Vaste aansluitingen waarnaar een stroompunt of een item verwijst.
  v_va := array(
    select distinct x::uuid from (
      select s.vast_id::text x from maps.stroompunten s where s.plan_id = pl.id and s.vast_id is not null
      union select substr(i.velden->'stroom'->>'voeding', 4) from maps.items i where i.plan_id = pl.id and i.velden->'stroom'->>'voeding' like 'va:%'
      union select substr(i.velden->'stroom'->>'net', 4) from maps.items i where i.plan_id = pl.id and i.velden->'stroom'->>'net' like 'va:%'
      union select substr(a->>'voeding', 4) from maps.items i, jsonb_array_elements(case when jsonb_typeof(i.velden->'stroom'->'aansluitingen') = 'array' then i.velden->'stroom'->'aansluitingen' else '[]'::jsonb end) a
             where i.plan_id = pl.id and a->>'voeding' like 'va:%'
    ) q where x ~ '^[0-9a-f-]{36}$');

  v_lev := array(
    select distinct x::uuid from (
      select s.leverancier_id::text x from maps.stroompunten s where s.plan_id = pl.id and s.leverancier_id is not null
      union select i.velden->'stroom'->>'partij' from maps.items i where i.plan_id = pl.id and i.velden->'stroom' ? 'partij'
      union select v->>'partij' from maps.stroompunten s, jsonb_array_elements(case when jsonb_typeof(s.verbruikers) = 'array' then s.verbruikers else '[]'::jsonb end) v where s.plan_id = pl.id
    ) q where x ~ '^[0-9a-f-]{36}$');

  return jsonb_build_object(
    'plan', jsonb_build_object('id', pl.id, 'naam', pl.naam, 'locatie', pl.locatie, 'centrum', pl.centrum, 'basiskaart', pl.basiskaart,
      'wedstrijd_van', pl.wedstrijd_van, 'wedstrijd_tot', pl.wedstrijd_tot,
      'instellingen', jsonb_build_object(
        'locaties', (select coalesce(jsonb_agg(jsonb_build_object('id', l->>'id', 'naam', l->>'naam', 'item_id', l->>'item_id',
                       'ruimtes', (select coalesce(jsonb_agg(jsonb_build_object('id', r->>'id', 'naam', r->>'naam', 'item_id', r->>'item_id')), '[]'::jsonb)
                                     from jsonb_array_elements(case when jsonb_typeof(l->'ruimtes') = 'array' then l->'ruimtes' else '[]'::jsonb end) r))), '[]'::jsonb)
                       from jsonb_array_elements(case when jsonb_typeof(pl.instellingen->'locaties') = 'array' then pl.instellingen->'locaties' else '[]'::jsonb end) l),
        'stroomnoden', jsonb_build_object('permanentie', coalesce(pl.instellingen->'stroomnoden'->'permanentie', '[]'::jsonb),
                                         'materiaal', coalesce(pl.instellingen->'stroomnoden'->'materiaal', '[]'::jsonb),
                                         'versie', jsonb_build_object('nr', pl.instellingen->'stroomnoden'->'versie'->'nr', 'op', pl.instellingen->'stroomnoden'->'versie'->'op')),
        'fotoVl', pl.instellingen->'fotoVl')),
    'event', (select e.naam from maps.events e where e.id = pl.event_id),
    'partij', v_deel->>'partij',
    'stroompunten', coalesce((select jsonb_agg(to_jsonb(s) - 'organisatie_id' order by s.volgorde, s.created_at) from maps.stroompunten s where s.plan_id = pl.id), '[]'::jsonb),
    'items', v_items,
    'elementen', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'naam', b.naam, 'tekenwijze', b.tekenwijze, 'eigenschappen', b.eigenschappen)) from maps.bibliotheek b where b.id = any(coalesce(v_el, '{}'::uuid[]))), '[]'::jsonb),
    'vast', coalesce((select jsonb_agg(to_jsonb(v) - 'organisatie_id') from maps.vaste_aansluitingen v where v.id = any(v_va)), '[]'::jsonb),
    'leveranciers', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'naam', l.naam)) from maps.leveranciers l where l.id = any(v_lev)), '[]'::jsonb),
    'taken', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'titel', t.titel, 'soort', t.soort, 'stroompunt_id', t.stroompunt_id)) from maps.taken t where t.plan_id = pl.id and t.stroompunt_id is not null), '[]'::jsonb),
    'taak_dagen', coalesce((select jsonb_agg(jsonb_build_object('taak_id', d.taak_id, 'anker', d.anker, 'dag', d.dag, 'uur_van', d.uur_van, 'uur_tot', d.uur_tot))
                              from maps.taak_dagen d join maps.taken t on t.id = d.taak_id where t.plan_id = pl.id and t.stroompunt_id is not null), '[]'::jsonb));
end $$;
grant execute on function maps.deel_link_stroom(text, text) to anon, authenticated;

-- De bundel kent het nieuwe onderdeel.
create or replace function maps.deel_link_bundel(p_token text)
returns jsonb language plpgsql security definer set search_path to 'maps', 'public' as $$
declare
  dl maps.deel_links%rowtype;
  pl maps.plannen%rowtype;
  org maps.organisaties%rowtype;
  lijst jsonb;
begin
  if p_token is null or length(p_token) < 20 then return null; end if;
  select * into dl from maps.deel_links
   where token = p_token and ingetrokken_op is null and (geldig_tot is null or geldig_tot > now());
  if not found then return null; end if;
  if not maps.org_deelbaar(dl.organisatie_id) then return null; end if;
  select * into pl from maps.plannen where id = dl.plan_id;
  if not found then return null; end if;
  select * into org from maps.organisaties where id = dl.organisatie_id;
  select jsonb_agg(jsonb_build_object('id', e->>'id', 'soort', e->>'soort', 'naam', e->>'naam', 'werkplek', e->>'werkplek'))
    into lijst
    from jsonb_array_elements(case when jsonb_typeof(dl.opties->'onderdelen') = 'array' then dl.opties->'onderdelen' else '[]'::jsonb end) e
   where e->>'soort' in ('plan', 'drie', 'binnen', 'planning', 'locaties', 'contacten', 'stroom')
      or (e->>'soort' = 'werkplek' and e->>'werkplek' = 'mobiliteit');
  if lijst is null then return jsonb_build_object('onderdelen', '[]'::jsonb); end if;
  update maps.deel_links set keer_geopend = coalesce(keer_geopend, 0) + 1 where id = dl.id;
  return jsonb_build_object(
    'organisatie', jsonb_build_object('slug', org.slug, 'naam', org.naam, 'kort', org.kort, 'logo_pad', org.logo_pad),
    'naam', dl.naam,
    'taal', coalesce(dl.opties->>'taal', 'nl'),
    'plan', jsonb_build_object('naam', pl.naam, 'editie_naam', pl.editie_naam),
    'event', (select e.naam from maps.events e where e.id = pl.event_id),
    'onderdelen', lijst,
    'pdf', case when coalesce((dl.opties->>'pdf')::boolean, true) and jsonb_typeof(dl.opties->'laatste_pdf') = 'object' and coalesce(dl.opties->'laatste_pdf'->>'pad', '') like dl.organisatie_id::text || '/ontvangers/' || dl.id::text || '/%'
                then jsonb_build_object('pad', dl.opties->'laatste_pdf'->>'pad', 'versie', dl.opties->'laatste_pdf'->'versie', 'op', dl.opties->'laatste_pdf'->'op') end);
end $$;
grant execute on function maps.deel_link_bundel(text) to anon, authenticated;
