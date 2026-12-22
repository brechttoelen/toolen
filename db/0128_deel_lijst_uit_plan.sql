-- 0128: Materiaallijst in een deellink: staat er in de fiche nog geen lijst voor die leverancier, dan toont de pagina
-- wat van hen op het plan staat. Daarvoor geeft deel_link_lijst ook hun items mee (naam, soort, geometrie, IT-velden).
create or replace function maps.deel_link_lijst(p_token text, p_deel text)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'maps', 'public'
as $function$
declare
  dl maps.deel_links%rowtype;
  pl maps.plannen%rowtype;
  v_deel jsonb;
  v_lev text;
  s maps.site_leveranciers%rowtype;
begin
  if p_token is null or length(p_token) < 20 then return null; end if;
  select * into dl from maps.deel_links
   where token = p_token and ingetrokken_op is null and (geldig_tot is null or geldig_tot > now());
  if not found then return null; end if;
  if not maps.org_deelbaar(dl.organisatie_id) then return null; end if;
  select e into v_deel from jsonb_array_elements(case when jsonb_typeof(dl.opties->'onderdelen') = 'array' then dl.opties->'onderdelen' else '[]'::jsonb end) e
   where e->>'id' = p_deel and e->>'soort' = 'lijst' limit 1;
  if v_deel is null then return null; end if;
  select * into pl from maps.plannen where id = dl.plan_id;
  if not found then return null; end if;
  v_lev := coalesce(nullif(btrim(coalesce(v_deel->>'leverancier', '')), ''), nullif(btrim(coalesce(dl.opties->>'leverancier', '')), ''));
  if v_lev is null then return jsonb_build_object('plan', pl.naam, 'leverancier', null, 'lijst', '[]'::jsonb); end if;
  select sl.* into s from maps.site_leveranciers sl join maps.leveranciers l on l.id = sl.leverancier_id
   where sl.plan_id = pl.id and lower(btrim(l.naam)) = lower(v_lev) limit 1;
  return jsonb_build_object(
    'leverancier', v_lev,
    'organisatie', (select coalesce(nullif(o.kort, ''), o.naam) from maps.organisaties o where o.id = dl.organisatie_id),
    'plan', pl.naam, 'editie', pl.editie_naam, 'locatie', pl.locatie, 'wedstrijd_van', pl.wedstrijd_van, 'wedstrijd_tot', pl.wedstrijd_tot,
    'wat', s.wat,
    'lijst', case when jsonb_typeof(s.lijst) = 'array' then s.lijst else '[]'::jsonb end, 'lijst_op', s.lijst_op,
    'uit_plan', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'naam', i.naam, 'element', b.naam, 'laag', l.naam, 'geometrie', i.geometrie,
                           'velden', jsonb_strip_nulls(jsonb_build_object('it', i.velden->'it'))) order by i.volgorde)
                          from maps.items i left join maps.bibliotheek b on b.id = i.element_id left join maps.lagen l on l.id = i.laag_id
                         where i.plan_id = pl.id and not coalesce(i.verborgen, false) and i.velden->'binnen' is null
                           and lower(btrim(coalesce(nullif(btrim(i.velden->>'herkomst'), ''), b.leverancier, pl.instellingen->'leveranciers'->>b.categorie, ''))) = lower(v_lev)), '[]'::jsonb));
end $function$;

grant execute on function maps.deel_link_lijst(text, text) to anon, authenticated;
