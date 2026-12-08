-- De stand voor de bewaarde stroom-PDF telde elk item van het plan mee. Op een plan waar volop aan getekend wordt,
-- was de PDF daardoor na enkele seconden al "verouderd". Nu tellen enkel de items die met stroom te maken hebben
-- (dezelfde keuze als in deel_link_stroom); de gedimde achtergrond mag een eerdere stand tonen.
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
      (select concat(count(*), ':', max(s.updated_at)) from maps.stroompunten s where s.plan_id = dl.plan_id),
      (select concat(count(*), ':', max(t.updated_at)) from maps.taken t where t.plan_id = dl.plan_id and t.stroompunt_id is not null),
      (select concat(count(*), ':', max(d.updated_at)) from maps.taak_dagen d join maps.taken t on t.id = d.taak_id where t.plan_id = dl.plan_id and t.stroompunt_id is not null),
      (select md5(concat_ws('|', p.naam, p.locatie, p.wedstrijd_van, p.wedstrijd_tot, p.basiskaart, p.instellingen->'stroomnoden', p.instellingen->'locaties', p.instellingen->'verborgen_elementen'))
         from maps.plannen p where p.id = dl.plan_id),
      coalesce(v_deel->>'partij', ''),
      (select string_agg(x, ',' order by x)
         from jsonb_array_elements(case when jsonb_typeof(dl.opties->'onderdelen') = 'array' then dl.opties->'onderdelen' else '[]'::jsonb end) o,
              jsonb_array_elements_text(case when jsonb_typeof(o->'laag_ids') = 'array' then o->'laag_ids' else '[]'::jsonb end) x
        where o->>'soort' = 'plan'))));
end $$;
