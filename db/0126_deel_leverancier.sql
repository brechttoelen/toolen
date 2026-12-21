-- 0126: een gedeelde link voor één leverancier.
-- * opties.leverancier (Voor de hele link) geldt nu ook voor het Leverplan, tenzij het onderdeel zelf een leverancier kiest.
-- * Leverplan geeft voor een leverancier ook wat nog geen leverpunt heeft ('zonder': naam en aantal).
-- * Nieuw onderdeel 'lijst' (Materiaallijst): de lijst van die leverancier zoals ze laatst in de fiche stond.

create or replace function maps.deel_link_bundel(p_token text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'maps', 'public'
as $function$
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
   where e->>'soort' in ('plan', 'drie', 'binnen', 'planning', 'locaties', 'contacten', 'stroom', 'leverplan', 'constructies', 'crew', 'lijst')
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
end $function$;

create or replace function maps.deel_link_leverplan(p_token text, p_deel text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'maps', 'public'
as $function$
declare
  dl maps.deel_links%rowtype;
  pl maps.plannen%rowtype;
  v_deel jsonb;
  v_lev text;
  v_punten jsonb;
  v_ids uuid[];
  v_zonder jsonb;
begin
  if p_token is null or length(p_token) < 20 then return null; end if;
  select * into dl from maps.deel_links
   where token = p_token and ingetrokken_op is null and (geldig_tot is null or geldig_tot > now());
  if not found then return null; end if;
  if not maps.org_deelbaar(dl.organisatie_id) then return null; end if;
  select e into v_deel from jsonb_array_elements(case when jsonb_typeof(dl.opties->'onderdelen') = 'array' then dl.opties->'onderdelen' else '[]'::jsonb end) e
   where e->>'id' = p_deel and e->>'soort' = 'leverplan' limit 1;
  if v_deel is null then return null; end if;
  select * into pl from maps.plannen where id = dl.plan_id;
  if not found then return null; end if;
  -- De leverancier van het onderdeel, anders die van de hele link.
  v_lev := coalesce(nullif(btrim(coalesce(v_deel->>'leverancier', '')), ''), nullif(btrim(coalesce(dl.opties->>'leverancier', '')), ''));

  select coalesce(jsonb_agg(l order by (l->>'nr')::numeric), '[]'::jsonb) into v_punten
    from jsonb_array_elements(case when jsonb_typeof(pl.instellingen->'leverpunten') = 'array' then pl.instellingen->'leverpunten' else '[]'::jsonb end) l
   where jsonb_typeof(l->'punt') = 'array' and coalesce(l->>'nr', '') ~ '^[0-9]+$'
     and (v_lev is null or lower(btrim(coalesce(l->>'leverancier', ''))) = lower(v_lev));

  v_ids := array(select distinct x::uuid from jsonb_array_elements(v_punten) l,
                   jsonb_array_elements_text(case when jsonb_typeof(l->'items') = 'array' then l->'items' else '[]'::jsonb end) x
                  where x ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');

  -- Wat van die leverancier op de kaart staat maar nog geen leverpunt heeft: per soort de naam en het aantal.
  if v_lev is not null then
    select coalesce(jsonb_agg(jsonb_build_object('naam', z.naam, 'aantal', z.aantal) order by z.naam), '[]'::jsonb) into v_zonder
      from (select coalesce(b.naam, i.naam, 'Materiaal') as naam, count(*) as aantal
              from maps.items i join maps.bibliotheek b on b.id = i.element_id
             where i.plan_id = pl.id and not coalesce(i.verborgen, false) and i.velden->'binnen' is null
               and not (i.id = any(v_ids))
               and lower(btrim(coalesce(nullif(btrim(i.velden->>'herkomst'), ''), b.leverancier, pl.instellingen->'leveranciers'->>b.categorie, ''))) = lower(v_lev)
             group by 1) z;
  end if;

  return jsonb_build_object(
    'plan', jsonb_build_object('id', pl.id, 'naam', pl.naam, 'editie_naam', pl.editie_naam, 'locatie', pl.locatie, 'centrum', pl.centrum,
      'instellingen', jsonb_build_object('fotoVl', pl.instellingen->'fotoVl')),
    'event', (select e.naam from maps.events e where e.id = pl.event_id),
    'leverancier', v_lev,
    'leverpunten', v_punten,
    'zonder', coalesce(v_zonder, '[]'::jsonb),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'naam', i.naam, 'soort', i.soort, 'element_id', i.element_id, 'laag_id', i.laag_id,
                         'geometrie', i.geometrie, 'parameters', i.parameters, 'stijl', i.stijl,
                         'velden', jsonb_strip_nulls(jsonb_build_object('spiegel', i.velden->'spiegel'))))
                         from maps.items i where i.plan_id = pl.id and i.id = any(v_ids) and not coalesce(i.verborgen, false)), '[]'::jsonb),
    'lagen', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'naam', l.naam, 'kleur', l.kleur, 'stijl', l.stijl, 'zichtbaar', true, 'printbaar', true, 'volgorde', l.volgorde))
                         from maps.lagen l where l.plan_id = pl.id and l.id in (select i.laag_id from maps.items i where i.plan_id = pl.id and i.id = any(v_ids))), '[]'::jsonb),
    'elementen', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'naam', b.naam, 'categorie', b.categorie, 'tekenwijze', b.tekenwijze,
                             'breedte_m', b.breedte_m, 'diepte_m', b.diepte_m, 'eenheid_m', b.eenheid_m, 'hoogte_m', b.hoogte_m, 'stijl', b.stijl, 'icoon', b.icoon,
                             'eigenschappen', coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(b.eigenschappen) e
                                where e.key in ('tekening_ref', 'tekening', 'doek', 'doek_kleur', 'kleur', 'afmeting', 'fietsen_per_stuk', 'module', 'banen', 'helling', 'stapelbaar', 'rijen_standaard', 'tekening_rekken', 'telt_als')), '{}'::jsonb)))
                             from maps.bibliotheek b where b.id in (select i.element_id from maps.items i where i.plan_id = pl.id and i.id = any(v_ids))), '[]'::jsonb));
end $function$;

-- Onderdeel Materiaallijst: de lijst van één leverancier (onderdeel of hele link) zoals ze laatst in de fiche stond.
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
    'lijst', case when jsonb_typeof(s.lijst) = 'array' then s.lijst else '[]'::jsonb end, 'lijst_op', s.lijst_op);
end $function$;

grant execute on function maps.deel_link_lijst(text, text) to anon, authenticated;
