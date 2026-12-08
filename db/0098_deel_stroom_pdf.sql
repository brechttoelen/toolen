-- Deellink Stroom: de PDF die de eigenaar op de link maakte, blijft bij het onderdeel bewaard (opties.onderdelen[].pdf).
-- Deze functie geeft die PDF terug met de stand van de gegevens nu. Komt de bewaarde stand daarmee overeen, dan klopt
-- de PDF nog en kan de kijker ze meteen downloaden; anders wordt ze opnieuw gemaakt.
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
      (select concat(count(*), ':', max(i.updated_at)) from maps.items i where i.plan_id = dl.plan_id),
      (select concat(count(*), ':', max(s.updated_at)) from maps.stroompunten s where s.plan_id = dl.plan_id),
      (select concat(count(*), ':', max(t.updated_at)) from maps.taken t where t.plan_id = dl.plan_id and t.stroompunt_id is not null),
      (select concat(count(*), ':', max(d.updated_at)) from maps.taak_dagen d join maps.taken t on t.id = d.taak_id where t.plan_id = dl.plan_id and t.stroompunt_id is not null),
      (select p.updated_at from maps.plannen p where p.id = dl.plan_id),
      coalesce(v_deel->>'partij', ''),
      (select string_agg(x, ',' order by x) from jsonb_array_elements_text(case when jsonb_typeof(dl.opties->'onderdelen'->0->'laag_ids') = 'array' then dl.opties->'onderdelen'->0->'laag_ids' else '[]'::jsonb end) x))));
end $$;
revoke all on function maps.deel_link_stroom_pdf(text, text) from public;
grant execute on function maps.deel_link_stroom_pdf(text, text) to anon, authenticated;
