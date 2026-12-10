-- Gedeelde link: onderdeel "Leverplan". De leverpunten van het plan (plan.instellingen.leverpunten), eventueel enkel
-- die van één leverancier (onderdeel.leverancier), met de elementen die er geleverd worden, hun lagen en elementen.
-- Alleen-lezen. Van de items komt enkel wat nodig is om ze te tekenen en te tellen.

create or replace function maps.deel_link_leverplan(p_token text, p_deel text)
returns jsonb language plpgsql security definer set search_path to 'maps', 'public' as $$
declare
  dl maps.deel_links%rowtype;
  pl maps.plannen%rowtype;
  v_deel jsonb;
  v_lev text;
  v_punten jsonb;
  v_ids uuid[];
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
  v_lev := nullif(btrim(coalesce(v_deel->>'leverancier', '')), '');

  select coalesce(jsonb_agg(l order by (l->>'nr')::numeric), '[]'::jsonb) into v_punten
    from jsonb_array_elements(case when jsonb_typeof(pl.instellingen->'leverpunten') = 'array' then pl.instellingen->'leverpunten' else '[]'::jsonb end) l
   where jsonb_typeof(l->'punt') = 'array' and coalesce(l->>'nr', '') ~ '^[0-9]+$'
     and (v_lev is null or lower(btrim(coalesce(l->>'leverancier', ''))) = lower(v_lev));

  v_ids := array(select distinct x::uuid from jsonb_array_elements(v_punten) l,
                   jsonb_array_elements_text(case when jsonb_typeof(l->'items') = 'array' then l->'items' else '[]'::jsonb end) x
                  where x ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');

  return jsonb_build_object(
    'plan', jsonb_build_object('id', pl.id, 'naam', pl.naam, 'editie_naam', pl.editie_naam, 'locatie', pl.locatie, 'centrum', pl.centrum,
      'instellingen', jsonb_build_object('fotoVl', pl.instellingen->'fotoVl')),
    'event', (select e.naam from maps.events e where e.id = pl.event_id),
    'leverancier', v_lev,
    'leverpunten', v_punten,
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
end $$;
grant execute on function maps.deel_link_leverplan(text, text) to anon, authenticated;

-- De bundel kent het nieuwe onderdeel: de lijst van soorten in de bestaande functie krijgt 'leverplan' erbij.
do $$
declare d text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'maps' and p.proname = 'deel_link_bundel';
  if position('''leverplan''' in d) > 0 then return; end if;
  if position('''contacten'', ''stroom'')' in d) = 0 then raise exception 'deel_link_bundel: de lijst van soorten staat er niet zoals verwacht'; end if;
  execute replace(d, '''contacten'', ''stroom'')', '''contacten'', ''stroom'', ''leverplan'')');
end $$;
