-- Deellink Stroom: kiezen wat een link toont. Meerdere partijen (partijen) in plaats van één, losse stroompunten
-- uitvinken (zonder), en een stroompunt met status Concept komt nooit in een link. Uitgevinkte punten en concepten
-- worden niet meegestuurd; ook hun planning niet. De stand van de bewaarde PDF volgt die keuzes.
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
  v_zonder text[];
  v_partijen jsonb;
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
  -- Wat de link toont: de stroompunten die niet uitgevinkt zijn (zonder) en geen concept meer zijn. Voor wie: een
  -- lijst van partijen (partijen), of nog de ene partij van vroeger (partij); leeg = iedereen.
  v_zonder := array(select jsonb_array_elements_text(case when jsonb_typeof(v_deel->'zonder') = 'array' then v_deel->'zonder' else '[]'::jsonb end));
  v_partijen := case when jsonb_typeof(v_deel->'partijen') = 'array' and jsonb_array_length(v_deel->'partijen') > 0 then v_deel->'partijen'
                     when coalesce(v_deel->>'partij', '') <> '' then jsonb_build_array(v_deel->>'partij') else '[]'::jsonb end;

  -- Items: alles met een rol in Stroom (zelf ingesteld of via het element), plus gebouwen en ruimtes van binnenplannen.
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', i.id, 'naam', i.naam, 'soort', i.soort, 'element_id', i.element_id, 'laag_id', i.laag_id, 'geometrie', i.geometrie,
           'parameters', i.parameters, 'stijl', i.stijl, 'volgorde', i.volgorde, 'fase_ids', i.fase_ids, 'groep_id', i.groep_id,
           -- Wat zelf iets met stroom doet, wordt op de kaart getekend zoals op het plan en krijgt daarom al zijn velden.
           -- Gebouwen en ruimtes dienen enkel om de binnenlocatie te vinden: daarvan alleen het nodige.
           'velden', case when i.velden ? 'ruimte' or i.velden ? 'binnenplan' then jsonb_strip_nulls(jsonb_build_object(
             'stroom', i.velden->'stroom', 'binnen', i.velden->'binnen', 'ruimte', i.velden->'ruimte', 'functies', i.velden->'functies',
             'binnenplan', case when i.velden ? 'binnenplan' then true end)) else coalesce(i.velden, '{}'::jsonb) end)), '[]'::jsonb),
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
    'partij', v_partijen->>0,
    'partijen', v_partijen,
    'stroompunten', coalesce((select jsonb_agg(to_jsonb(s) - 'organisatie_id' order by s.volgorde, s.created_at) from maps.stroompunten s where s.plan_id = pl.id and s.status is distinct from 'concept' and not (s.id::text = any(v_zonder))), '[]'::jsonb),
    'items', v_items,
    'elementen', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'naam', b.naam, 'categorie', b.categorie, 'tekenwijze', b.tekenwijze, 'breedte_m', b.breedte_m, 'diepte_m', b.diepte_m, 'eenheid_m', b.eenheid_m, 'hoogte_m', b.hoogte_m, 'stijl', b.stijl, 'icoon', b.icoon, 'eigenschappen', b.eigenschappen)) from maps.bibliotheek b where b.id = any(coalesce(v_el, '{}'::uuid[]))), '[]'::jsonb),
    'vast', coalesce((select jsonb_agg(to_jsonb(v) - 'sleutel' - 'contact' - 'ean' - 'aangemaakt_door' - 'bewerkt_door' - 'organisatie_id') from maps.vaste_aansluitingen v where v.id = any(v_va)), '[]'::jsonb),
    -- Voor de kaart: alle vaste aansluitingen van de organisatie in de buurt van het plan (ruim 3 km rond het centrum).
    'vast_kaart', coalesce((select jsonb_agg(to_jsonb(v) - 'sleutel' - 'contact' - 'ean' - 'aangemaakt_door' - 'bewerkt_door' - 'organisatie_id')
                              from maps.vaste_aansluitingen v
                             where v.organisatie_id = dl.organisatie_id and coalesce(v.actief, true)
                               and (v.id = any(v_va) or (v.geometrie->>'type' = 'Point' and jsonb_typeof(to_jsonb(pl.centrum)) = 'array'
                                    and abs((v.geometrie->'coordinates'->>0)::float8 - (to_jsonb(pl.centrum)->>0)::float8) < 0.045
                                    and abs((v.geometrie->'coordinates'->>1)::float8 - (to_jsonb(pl.centrum)->>1)::float8) < 0.03))), '[]'::jsonb),
    'leveranciers', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'naam', l.naam)) from maps.leveranciers l where l.id = any(v_lev)), '[]'::jsonb),
    'taken', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'titel', t.titel, 'soort', t.soort, 'stroompunt_id', t.stroompunt_id)) from maps.taken t join maps.stroompunten s on s.id = t.stroompunt_id where t.plan_id = pl.id and s.status is distinct from 'concept' and not (s.id::text = any(v_zonder))), '[]'::jsonb),
    'taak_dagen', coalesce((select jsonb_agg(jsonb_build_object('taak_id', d.taak_id, 'anker', d.anker, 'dag', d.dag, 'uur_van', d.uur_van, 'uur_tot', d.uur_tot))
                              from maps.taak_dagen d join maps.taken t on t.id = d.taak_id join maps.stroompunten s on s.id = t.stroompunt_id where t.plan_id = pl.id and s.status is distinct from 'concept' and not (s.id::text = any(v_zonder))), '[]'::jsonb));
end $$;

create or replace function maps.deel_link_stroom_pdf(p_token text, p_deel text)
returns jsonb language plpgsql stable security definer set search_path to 'maps', 'public' as $$
declare
  dl maps.deel_links%rowtype;
  v_deel jsonb;
begin
  if p_token is null or length(p_token) < 20 then return null; end if;
  select * into dl from maps.deel_links
   where token = p_token and ingetrokken_op is null and (geldig_tot is null or geldig_tot > now());
  if not found then return null; end if;
  if not maps.org_deelbaar(dl.organisatie_id) then return null; end if;
  select e into v_deel from jsonb_array_elements(case when jsonb_typeof(dl.opties->'onderdelen') = 'array' then dl.opties->'onderdelen' else '[]'::jsonb end) e
   where e->>'id' = p_deel and e->>'soort' = 'stroom' limit 1;
  if v_deel is null then return null; end if;
  return jsonb_build_object(
    'pdf', v_deel->'pdf',
    'stand', md5(concat_ws('|',
      (select concat(count(*), ':', max(i.updated_at)) from maps.items i left join maps.bibliotheek b on b.id = i.element_id
        where i.plan_id = dl.plan_id and not coalesce(i.verborgen, false)
          and (i.velden ? 'stroom' or i.velden ? 'ruimte' or i.velden ? 'binnenplan'
               or b.eigenschappen ?| array['aansluitingen', 'kva', 'kw', 'eigen_generator', 'generatorplek', 'doorlus', 'stekkerdoos', 'ampere'])),
      (select concat(count(*), ':', max(s.updated_at)) from maps.stroompunten s where s.plan_id = dl.plan_id and s.status is distinct from 'concept'),
      (select concat(count(*), ':', max(t.updated_at)) from maps.taken t where t.plan_id = dl.plan_id and t.stroompunt_id is not null),
      (select concat(count(*), ':', max(d.updated_at)) from maps.taak_dagen d join maps.taken t on t.id = d.taak_id where t.plan_id = dl.plan_id and t.stroompunt_id is not null),
      (select md5(concat_ws('|', p.naam, p.locatie, p.wedstrijd_van, p.wedstrijd_tot, p.basiskaart, p.instellingen->'stroomnoden', p.instellingen->'locaties', p.instellingen->'verborgen_elementen'))
         from maps.plannen p where p.id = dl.plan_id),
      coalesce(v_deel->>'partij', ''), coalesce(v_deel->'partijen', '[]'::jsonb)::text, coalesce(v_deel->'zonder', '[]'::jsonb)::text,
      (select string_agg(x, ',' order by x)
         from jsonb_array_elements(case when jsonb_typeof(dl.opties->'onderdelen') = 'array' then dl.opties->'onderdelen' else '[]'::jsonb end) o,
              jsonb_array_elements_text(case when jsonb_typeof(o->'laag_ids') = 'array' then o->'laag_ids' else '[]'::jsonb end) x
        where o->>'soort' = 'plan'))));
end $$;
