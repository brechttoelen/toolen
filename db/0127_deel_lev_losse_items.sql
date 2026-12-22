-- 0127: deellink voor een leverancier ('Enkel <leverancier>') toont ook hun losse items zonder bibliotheekelement
-- (bv. netwerkboxen, access points en camera's van iBite), en vergelijkt de naam zonder hoofdletters.
CREATE OR REPLACE FUNCTION maps.deel_link_lezen(p_token text, p_deel text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'maps', 'public'
AS $function$
declare
  dl maps.deel_links%rowtype;
  pl maps.plannen%rowtype;
  org maps.organisaties%rowtype;
  met_notities boolean;
  lev text;
  met_attesten boolean;
  verb_el text[];
  verb_it text[];
  verb_soort text[];
  snap jsonb := null;
  v_versie integer; v_op timestamptz;
  v_host text;
  v_drie text;
  v_deel jsonb;
begin
  if p_token is null or length(p_token) < 20 then return null; end if;
  select * into dl from maps.deel_links
   where token = p_token and ingetrokken_op is null and (geldig_tot is null or geldig_tot > now());
  if not found then return null; end if;
  if not maps.org_deelbaar(dl.organisatie_id) then return null; end if;
  select * into org from maps.organisaties where id = dl.organisatie_id;
  select * into pl from maps.plannen where id = dl.plan_id;
  if not found then return null; end if;

  if not dl.live and dl.versie_id is not null then
    select v.momentopname, v.versie, v.created_at into snap, v_versie, v_op from maps.versies v where v.id = dl.versie_id and v.plan_id = dl.plan_id;
    if not found then snap := null; end if;
  end if;

  if jsonb_typeof(dl.opties->'onderdelen') = 'array' and jsonb_array_length(dl.opties->'onderdelen') > 0 then
    select e into v_deel from jsonb_array_elements(dl.opties->'onderdelen') e
     where (e->>'soort' in ('plan', 'drie', 'binnen', 'constructies') or (e->>'soort' = 'werkplek' and e->>'werkplek' = 'mobiliteit')) and (p_deel is null or e->>'id' = p_deel) limit 1;
    if v_deel is null then return null; end if;
    dl.opties := (dl.opties - 'binnen' - 'drie' - 'verberg_elementen' - 'verberg_soorten' - 'verberg_items' - 'beeld')
      || case v_deel->>'soort'
           when 'drie' then jsonb_build_object('drie', v_deel->>'item')
           when 'binnen' then jsonb_build_object('binnen', v_deel->>'item')
           else jsonb_strip_nulls(jsonb_build_object('verberg_elementen', v_deel->'verberg_elementen', 'verberg_soorten', v_deel->'verberg_soorten',
                                                     'verberg_items', v_deel->'verberg_items', 'beeld', v_deel->'beeld', 'grens', v_deel->'grens', 'ondergrond', v_deel->'ondergrond', 'binnen_uit', v_deel->'binnen_uit', 'drie_uit', v_deel->'drie_uit')) end
      || case when v_deel->>'soort' = 'werkplek' then jsonb_build_object('mobiliteit', true) else '{}'::jsonb end;
    if v_deel->>'soort' = 'constructies' then
      dl.laag_ids := array(select l.id from maps.lagen l where l.plan_id = pl.id);
      dl.fase_ids := null;
    elsif v_deel->>'soort' in ('plan', 'werkplek') then
      dl.laag_ids := case when jsonb_typeof(v_deel->'laag_ids') = 'array' or jsonb_typeof(v_deel->'mappen') = 'array' then
        array(select l.id from maps.lagen l where l.plan_id = pl.id
                and (l.id::text in (select jsonb_array_elements_text(case when jsonb_typeof(v_deel->'laag_ids') = 'array' then v_deel->'laag_ids' else '[]'::jsonb end))
                     or (l.map is not null and l.map in (select jsonb_array_elements_text(case when jsonb_typeof(v_deel->'mappen') = 'array' then v_deel->'mappen' else '[]'::jsonb end)))))
        else array(select l.id from maps.lagen l where l.plan_id = pl.id and (case when v_deel->>'soort' = 'werkplek' then (l.map in ('Mobiliteit', 'Sportief') or l.naam ~* '^mob\M') else l.printbaar end)) end
        || array(select l.id from maps.lagen l where l.plan_id = pl.id and v_deel->>'soort' = 'werkplek'
                   and l.id::text in (select jsonb_array_elements_text(case when jsonb_typeof(v_deel->'extra_laag_ids') = 'array' then v_deel->'extra_laag_ids' else '[]'::jsonb end)));
      dl.fase_ids := case when nullif(v_deel->>'fase', '') is not null then array[(v_deel->>'fase')::uuid] else null end;
    else
      dl.fase_ids := null;
    end if;
  end if;

  if p_deel is null then
    update maps.deel_links set keer_geopend = keer_geopend + 1 where id = dl.id;
  end if;
  met_notities := coalesce((dl.opties->>'notities')::boolean, false);
  lev := coalesce(dl.opties->>'leverancier', '');
  met_attesten := coalesce((dl.opties->>'attesten')::boolean, true);
  v_host := nullif(dl.opties->>'binnen', '');
  v_drie := nullif(dl.opties->>'drie', '');
  verb_el := array(select jsonb_array_elements_text(coalesce(pl.instellingen->'verborgen_elementen', '[]'::jsonb))
                   union select jsonb_array_elements_text(coalesce(dl.opties->'verberg_elementen', '[]'::jsonb)));
  verb_it := array(select jsonb_array_elements_text(coalesce(dl.opties->'verberg_items', '[]'::jsonb)));
  verb_soort := array(select jsonb_array_elements_text(coalesce(dl.opties->'verberg_soorten', '[]'::jsonb)));

  return (
    with bron as (
      select i.* from maps.items i where snap is null and i.plan_id = pl.id
      union all
      select s.* from jsonb_populate_recordset(null::maps.items, coalesce(snap->'items', '[]'::jsonb)) s where snap is not null
    ), bron_lagen as (
      select l.* from maps.lagen l where snap is null and l.plan_id = pl.id
      union all
      select s.* from jsonb_populate_recordset(null::maps.lagen, coalesce(snap->'lagen', '[]'::jsonb)) s where snap is not null
    ), met_herkomst as (
      select i.*, coalesce(nullif(btrim(i.velden->>'herkomst'), ''), b.leverancier, pl.instellingen->'leveranciers'->>b.categorie, '') as herkomst, b.categorie as el_categorie, coalesce(b.eigenschappen ? 'stelling3d', false) as el_stelling3d
        from bron i left join maps.bibliotheek b on b.id = i.element_id
    ), zicht as (
      select i.* from met_herkomst i
       where not coalesce(i.verborgen, false)
         and (case when v_drie is not null then i.id::text = v_drie
                   when v_host is not null
                   then (i.id::text = v_host or i.velden->'binnen'->>'host' = v_host)
                   else (i.laag_id = any(dl.laag_ids)
                         or i.velden->'binnen'->>'host' in (select h.id::text from met_herkomst h where h.laag_id = any(dl.laag_ids) and not coalesce(h.verborgen, false))) end)
         and (lev = '' or coalesce((dl.opties->>'leverancier_alles')::boolean, false) or lower(btrim(i.herkomst)) = lower(btrim(lev)))
         and (dl.fase_ids is null or cardinality(dl.fase_ids) = 0 or i.fase_ids is null or i.fase_ids && dl.fase_ids)
         and not (i.id::text = any(verb_it))
         and (v_deel->>'soort' is distinct from 'constructies' or (
               (i.velden ?| array['truss', 'stelling', 'wand'] or i.el_stelling3d or coalesce(i.el_categorie, '') in ('Tenten en vloeren', 'Tenten', 'Units en containers'))
               and (jsonb_typeof(v_deel->'leveranciers') is distinct from 'array' or jsonb_array_length(v_deel->'leveranciers') = 0
                    or i.herkomst in (select jsonb_array_elements_text(v_deel->'leveranciers')))
               and not (i.id::text in (select jsonb_array_elements_text(case when jsonb_typeof(v_deel->'zonder') = 'array' then v_deel->'zonder' else '[]'::jsonb end)))))
         and (jsonb_typeof(v_deel->'enkel_items') is distinct from 'array' or i.id::text in (select jsonb_array_elements_text(v_deel->'enkel_items'))
              or i.laag_id::text in (select jsonb_array_elements_text(case when jsonb_typeof(v_deel->'extra_laag_ids') = 'array' then v_deel->'extra_laag_ids' else '[]'::jsonb end)))
         and not (i.element_id is not null and i.element_id::text = any(verb_el))
         and not (i.element_id is null and i.soort = any(verb_soort))
    )
    select jsonb_build_object(
      'organisatie', jsonb_build_object('slug', org.slug, 'naam', org.naam, 'kort', org.kort, 'logo_pad', org.logo_pad),
      'onderdelen', coalesce((select jsonb_agg(jsonb_build_object('id', e->>'id', 'soort', e->>'soort', 'naam', e->>'naam'))
                               from jsonb_array_elements(case when jsonb_typeof(dl.opties->'onderdelen') = 'array' then dl.opties->'onderdelen' else '[]'::jsonb end) e
                              where e->>'soort' in ('plan', 'drie', 'binnen', 'planning', 'locaties', 'contacten', 'constructies') or (e->>'soort' = 'werkplek' and e->>'werkplek' = 'mobiliteit')), '[]'::jsonb),
      'deel', v_deel->>'id',
      'hosts', case when v_deel->>'soort' = 'constructies' then (select jsonb_object_agg(h.id::text, jsonb_build_object('naam', coalesce(nullif(btrim(h.velden->>'naam'), ''), h.naam), 'geometrie', h.geometrie)) from bron h where h.id::text in (select z.velden->'binnen'->>'host' from zicht z)) end,
      'constructies', case when v_deel->>'soort' = 'constructies' then jsonb_strip_nulls(jsonb_build_object('soorten', v_deel->'soorten', 'tonen', v_deel->'tonen')) end,
      'pdf', case when coalesce((dl.opties->>'pdf')::boolean, true) and jsonb_typeof(dl.opties->'laatste_pdf') = 'object' and coalesce(dl.opties->'laatste_pdf'->>'pad', '') like dl.organisatie_id::text || '/ontvangers/' || dl.id::text || '/%'
                  then jsonb_build_object('pad', dl.opties->'laatste_pdf'->>'pad', 'versie', dl.opties->'laatste_pdf'->'versie', 'op', dl.opties->'laatste_pdf'->'op') end,
      'link', jsonb_build_object('id', dl.id, 'naam', dl.naam, 'opties', dl.opties - 'onderdelen' - 'laatste_pdf' - 'vorige_pdf' - 'ontvanger', 'live', dl.live,
                                 'stand', case when snap is not null then jsonb_build_object('versie', v_versie, 'op', v_op) end),
      'plan', jsonb_build_object('id', pl.id, 'naam', pl.naam, 'editie_naam', pl.editie_naam,
                                 'locatie', pl.locatie, 'centrum', pl.centrum, 'zoom', pl.zoom,
                                 'basiskaart', pl.basiskaart, 'versie', coalesce(v_versie, pl.versie),
                                 'titelblok', pl.titelblok, 'updated_at', case when snap is not null then v_op else pl.updated_at end,
                                 'instellingen', jsonb_build_object('stroom', case when coalesce((dl.opties->>'stroom')::boolean, false) then pl.instellingen->'stroom' end, 'mobiliteit', case when coalesce((dl.opties->>'mobiliteit')::boolean, false) then pl.instellingen->'mobiliteit' end, 'verborgen_elementen', to_jsonb(verb_el), 'fotoVl', pl.instellingen->'fotoVl', 'schaduw', pl.instellingen->'schaduw',
                                   'onderleggers', case when v_host is not null then coalesce((select jsonb_agg(o) from jsonb_array_elements(coalesce(pl.instellingen->'onderleggers', '[]'::jsonb)) o where o->'binnen'->>'host' = v_host), '[]'::jsonb) else coalesce((select jsonb_agg(o) from jsonb_array_elements(coalesce(pl.instellingen->'onderleggers', '[]'::jsonb)) o where o->'binnen'->>'host' in (select z.id::text from zicht z)), '[]'::jsonb) end)),
      'lagen', coalesce((select jsonb_agg(to_jsonb(l) order by l.volgorde) from bron_lagen l where l.id = any(dl.laag_ids) or l.id in (select z.laag_id from zicht z)), '[]'),
      'items', coalesce((select jsonb_agg(jsonb_build_object(
                           'id', i.id, 'laag_id', i.laag_id, 'element_id', i.element_id, 'groep_id', i.groep_id,
                           'soort', i.soort, 'geometrie', i.geometrie, 'parameters', i.parameters,
                           'stijl', i.stijl, 'naam', i.naam, 'herkomst', nullif(i.herkomst, ''), 'fase_ids', i.fase_ids,
                           'notitie', case when met_notities then i.notitie end,
                           'velden', case when met_notities then (case when coalesce((dl.opties->>'mob_contact')::boolean, false) then i.velden - 'crewdesk' else i.velden - 'mob_contact' - 'crewdesk' end)
                                          else coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(coalesce(i.velden, '{}'::jsonb)) e
                                                          where e.key in ('binnen', 'binnenplan', 'meubel', 'punt', 'ruimte', 'functie', 'functies', 'max_personen', 'doeken', 'vlaggen', 'paneel_1', 'paneel_2', 'paneel_3', 'paneel_4', 'ontwerp', 'wand', 'truss', 'vloer', 'montage', 'doek_naam', 'verdieping', 'toebehoren', 'fracties', 'dichtheid', 'nr', 'camera', 'tvcamera', 'stelling', 'tent', 'licht', 'kabelcam', 'tvkabel', 'gevel', 'renders')
                                                             or (met_attesten and e.key = 'attesten') or (coalesce((dl.opties->>'stroom')::boolean, false) and e.key = 'stroom') or (coalesce((dl.opties->>'mobiliteit')::boolean, false) and e.key in ('mob', 'mob_bij')) or (coalesce((dl.opties->>'mobiliteit')::boolean, false) and coalesce((dl.opties->>'mob_contact')::boolean, false) and e.key = 'mob_contact')), '{}'::jsonb) end))
                         from zicht i), '[]'),
      'elementen', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'naam', b.naam, 'categorie', b.categorie,
                           'tekenwijze', b.tekenwijze, 'leverancier', b.leverancier, 'breedte_m', b.breedte_m, 'diepte_m', b.diepte_m,
                           'eenheid_m', b.eenheid_m, 'hoogte_m', b.hoogte_m, 'stijl', b.stijl, 'icoon', b.icoon,
                           'eigenschappen', coalesce((select jsonb_object_agg(e.key, case when e.key = 'wand' and jsonb_typeof(e.value) = 'object' then e.value - 'voorraad' else e.value end) from jsonb_each(b.eigenschappen) e
                                                       where e.key in ('tekening_ref', 'tekening', 'doek', 'doek_kleur', 'totem', 'vlag', 'kleur', 'afmeting', 'beeld', 'drager', 'fietsen_per_stuk', 'module', 'veiligheid', 'vluchtweg', 'frame', 'drape', 'meubel', 'tafel', 'huis', 'zitplaatsen', 'binnenlocatie', 'wand', 'truss_doek', 'rijen_standaard', 'tekening_rekken', 'montages', 'banen', 'helling', 'materiaal', 'paal_naam', 'stapelbaar', 'strak', 'toebehoren', 'verspring_m', 'verspringend_standaard', 'vlaghouder', 'vloer', 'fracties', 'stekkerdoos', 'generator', 'stelling', 'stelling3d', 'familie', 'licht', 'kabelcam', 'kraan', 'tvcamera', 'subgroep', 'tags', 'gevel', 'voertuig', 'variant', 'kleur_3d', 'kleur_dak') or (coalesce((dl.opties->>'stroom')::boolean, false) and e.key in ('kva', 'uitgangen', 'ampere', 'kabeltype', 'kabel_lengtes', 'tank_l', 'liter_per_uur', 'aansluitingen', 'ingang', 'kw', 'rol', 'fase', 'afzekering', 'rolstoel', 'eigen_kabel_m', 'doorlus', 'generatorplek', 'eigen_generator'))), '{}'::jsonb)))
                         from maps.bibliotheek b
                        where not (b.id::text = any(verb_el))
                          and (b.organisatie_id is null or b.organisatie_id = dl.organisatie_id or b.organisatie_id = maps.centrale_organisatie())
                          and (b.id in (select z.element_id from zicht z)
                               or b.id::text in (select jsonb_array_elements_text(case when jsonb_typeof(z.velden->'doeken') = 'array' then z.velden->'doeken' else '[]'::jsonb end) from zicht z)
                               or b.id::text in (select jsonb_array_elements_text(case when jsonb_typeof(z.velden->'vlaggen') = 'array' then z.velden->'vlaggen' else '[]'::jsonb end) from zicht z)
                               or b.id::text in (select z.velden->>k from zicht z, unnest(array['paneel_1','paneel_2','paneel_3','paneel_4','ontwerp']) k)
                               or b.id::text in (select z.velden->'meubel'->>'stoel_huis' from zicht z)
                               or b.id::text in (select z.velden->'kabelcam'->>'verreiker' from zicht z)
                               or b.id::text in (select b2.eigenschappen->'kabelcam'->>'verreiker' from maps.bibliotheek b2 where b2.id in (select z.element_id from zicht z))
                               or b.id::text in (select v->>k from zicht z, jsonb_array_elements(case when jsonb_typeof(z.velden->'wand'->'vrij') = 'array' then z.velden->'wand'->'vrij' else '[]'::jsonb end) v, unnest(array['voor','achter']) k)
                               or b.id::text in (select v->>k from zicht z, jsonb_array_elements(case when jsonb_typeof(z.velden->'truss'->'doeken') = 'array' then z.velden->'truss'->'doeken' else '[]'::jsonb end) v, unnest(array['voor','achter']) k)
                               or b.id::text in (select v->>'voor' from zicht z, jsonb_array_elements(case when jsonb_typeof(z.velden->'stelling'->'doeken') = 'array' then z.velden->'stelling'->'doeken' else '[]'::jsonb end) v)
                               or b.id::text in (select e.value #>> '{}' from zicht z, jsonb_each(case when jsonb_typeof(z.velden->'tent'->'doeken') = 'object' then z.velden->'tent'->'doeken' else '{}'::jsonb end) e)
                               or b.id::text in (select e.value #>> '{}' from zicht z, unnest(array['voor','achter']) k, jsonb_each(case when jsonb_typeof(z.velden->'wand'->k) = 'object' then z.velden->'wand'->k else '{}'::jsonb end) e)
                               or b.id::text in (select e #>> '{}' from zicht z, unnest(array['voor','achter']) k, jsonb_array_elements(case when jsonb_typeof(z.velden->'wand'->k) = 'array' then z.velden->'wand'->k else '[]'::jsonb end) e))), '[]'),
      'fotos', case when v_host is not null then coalesce((select jsonb_agg(jsonb_build_object('item_id', f.item_id, 'pad', f.pad, 'mini', f.meta->>'mini') order by f.created_at) from maps.bestanden f where f.soort = 'foto' and f.item_id in (select z.id from zicht z)), '[]'::jsonb) else coalesce((select jsonb_agg(jsonb_build_object('item_id', f.item_id, 'pad', f.pad, 'mini', f.meta->>'mini') order by f.created_at) from maps.bestanden f where f.soort = 'foto' and f.item_id in (select z.id from zicht z)), '[]'::jsonb) end,
      'stellingplannen', coalesce((select jsonb_agg(jsonb_build_object('item_id', f.item_id, 'pad', f.pad, 'naam', f.meta->>'naam') order by f.created_at) from maps.bestanden f where f.soort = 'stellingplan' and f.item_id in (select z.id from zicht z)), '[]'::jsonb),
      'vast', case when coalesce((dl.opties->>'stroom')::boolean, false) then
                 coalesce((select jsonb_agg(to_jsonb(v) - 'sleutel' - 'contact' - 'ean' - 'aangemaakt_door' - 'bewerkt_door' - 'organisatie_id')
                             from maps.vaste_aansluitingen v
                            where v.organisatie_id = dl.organisatie_id
                              and ('va:' || v.id::text) in (select z.velden->'stroom'->>'voeding' from zicht z
                                                             union select z.velden->'stroom'->>'van' from zicht z
                                                             union select a->>'voeding' from zicht z, jsonb_array_elements(case when jsonb_typeof(z.velden->'stroom'->'aansluitingen') = 'array' then z.velden->'stroom'->'aansluitingen' else '[]'::jsonb end) a)), '[]'::jsonb)
               else '[]'::jsonb end,
      'veldpunten', case when coalesce((dl.opties->>'opmerkingen')::boolean, false) then
                       coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'punt', o.punt, 'auteur', coalesce(o.auteur_naam, org.kort, org.naam),
                                                                     'tekst', o.tekst, 'status', o.status, 'op', o.created_at, 'eigen', o.deel_link_id = dl.id, 'binnen', o.binnen) order by o.created_at)
                                   from maps.opmerkingen o where o.plan_id = pl.id and (o.punt is not null or o.binnen is not null) and o.item_id is null and o.status = 'open'), '[]')
                     else '[]'::jsonb end,
      'opmerkingen', case when coalesce((dl.opties->>'opmerkingen')::boolean, false) then
                       coalesce((select jsonb_agg(jsonb_build_object('item_id', o.item_id, 'auteur', coalesce(o.auteur_naam, org.kort, org.naam),
                                                                     'tekst', o.tekst, 'status', o.status, 'op', o.created_at)
                                                  order by o.created_at)
                                   from maps.opmerkingen o
                                   join zicht i on i.id = o.item_id), '[]')
                     else '[]'::jsonb end
    )
  );
end $function$;
