-- 0093: deellinks als bundel van onderdelen (tabs bovenaan).
-- Nieuwe soorten onderdelen: werkplek 'mobiliteit' (kaart met mobiliteit), planning, locaties en contacten.
-- deel_link_bundel geeft de tabs; elk onderdeel haalt zijn eigen gegevens op met zijn id.
-- Een plan-onderdeel kan binnenplannen en 3D vanaf de kaart uitzetten (binnen_uit, drie_uit) en een ondergrond kiezen.

-- ---------- deel_link_lezen: werkplek mobiliteit, ondergrond, binnen_uit, drie_uit ----------
do $mig$
declare d text; n text;
begin
  d := pg_get_functiondef('maps.deel_link_lezen(text,text)'::regprocedure);
  n := d;
  n := replace(n, $a$where e->>'soort' in ('plan', 'drie', 'binnen') and (p_deel is null or e->>'id' = p_deel) limit 1;$a$,
                  $a$where (e->>'soort' in ('plan', 'drie', 'binnen') or (e->>'soort' = 'werkplek' and e->>'werkplek' = 'mobiliteit')) and (p_deel is null or e->>'id' = p_deel) limit 1;$a$);
  n := replace(n, $a$'verberg_items', v_deel->'verberg_items', 'beeld', v_deel->'beeld')) end;$a$,
                  $a$'verberg_items', v_deel->'verberg_items', 'beeld', v_deel->'beeld', 'ondergrond', v_deel->'ondergrond', 'binnen_uit', v_deel->'binnen_uit', 'drie_uit', v_deel->'drie_uit')) end
      || case when v_deel->>'soort' = 'werkplek' then jsonb_build_object('mobiliteit', true) else '{}'::jsonb end;$a$);
  n := replace(n, $a$if v_deel->>'soort' = 'plan' then$a$, $a$if v_deel->>'soort' in ('plan', 'werkplek') then$a$);
  n := replace(n, $a$else array(select l.id from maps.lagen l where l.plan_id = pl.id and l.printbaar) end;$a$,
                  $a$else array(select l.id from maps.lagen l where l.plan_id = pl.id and (case when v_deel->>'soort' = 'werkplek' then (l.map in ('Mobiliteit', 'Sportief') or l.naam ~* '^mob\M') else l.printbaar end)) end;$a$);
  n := replace(n, $a$where e->>'soort' in ('plan', 'drie', 'binnen')), '[]'::jsonb),$a$,
                  $a$where e->>'soort' in ('plan', 'drie', 'binnen', 'planning', 'locaties', 'contacten') or (e->>'soort' = 'werkplek' and e->>'werkplek' = 'mobiliteit')), '[]'::jsonb),$a$);
  if n = d or position('binnen_uit' in n) = 0 then raise exception 'deel_link_lezen: vervangen mislukt'; end if;
  if position($a$e->>'werkplek' = 'mobiliteit')) and (p_deel$a$ in n) = 0 or position($a$v_deel->>'soort' in ('plan', 'werkplek')$a$ in n) = 0 or position($a$'^mob\M'$a$ in n) = 0 then raise exception 'deel_link_lezen: niet alles vervangen'; end if;
  execute n;
end $mig$;

-- ---------- deel_link_planning: per onderdeel, met soorten ----------
do $mig$
declare d text; n text;
begin
  d := pg_get_functiondef('maps.deel_link_planning(text)'::regprocedure);
  n := d;
  n := replace(n, 'maps.deel_link_planning(p_token text)', 'maps.deel_link_planning(p_token text, p_deel text DEFAULT NULL::text)');
  n := replace(n, E'  lev text;\nbegin', E'  lev text;\n  v_deel jsonb;\n  v_soorten jsonb;\nbegin');
  n := replace(n, E'  select * into pl from maps.plannen where id = dl.plan_id;\n  if not found then return null; end if;\n',
    E'  select * into pl from maps.plannen where id = dl.plan_id;\n  if not found then return null; end if;\n'
    || E'  if p_deel is not null then\n'
    || E'    select e into v_deel from jsonb_array_elements(case when jsonb_typeof(dl.opties->''onderdelen'') = ''array'' then dl.opties->''onderdelen'' else ''[]''::jsonb end) e\n'
    || E'     where e->>''id'' = p_deel and e->>''soort'' = ''planning'' limit 1;\n'
    || E'    if v_deel is null then return null; end if;\n'
    || E'    v_soorten := case when jsonb_typeof(v_deel->''soorten'') = ''array'' and jsonb_array_length(v_deel->''soorten'') > 0 then v_deel->''soorten'' end;\n'
    || E'  end if;\n');
  n := replace(n, $a$if coalesce((dl.opties->>'planning')::boolean, false) and$a$, $a$if (coalesce((dl.opties->>'planning')::boolean, false) or v_deel is not null) and$a$);
  n := replace(n, $a$where l.plan_id = pl.id and l.anker is not null and l.id not in (select x.id from in_taak x)$a$,
                  $a$where l.plan_id = pl.id and l.anker is not null and l.id not in (select x.id from in_taak x) and (v_soorten is null or v_soorten ? 'Leveringen')$a$);
  n := replace(n, $a$'waar', nullif(btrim(t.waar_tekst), ''),$a$, $a$'waar', nullif(btrim(t.waar_tekst), ''), 'locatie', t.locatie,$a$);
  n := replace(n, E'           where t.plan_id = pl.id and not t.voorbereiding\n        ) m)',
                  E'           where t.plan_id = pl.id and not t.voorbereiding\n             and (v_soorten is null or v_soorten ? coalesce(nullif(btrim(t.soort), ''''), ''Taak''))\n        ) m)');
  if position('v_soorten ? coalesce' in n) = 0 or position($a$'locatie', t.locatie$a$ in n) = 0 or position($a$v_soorten ? 'Leveringen'$a$ in n) = 0 or position('or v_deel is not null' in n) = 0 or position('p_deel text DEFAULT' in n) = 0 then
    raise exception 'deel_link_planning: vervangen mislukt';
  end if;
  drop function maps.deel_link_planning(text);
  execute n;
end $mig$;
grant execute on function maps.deel_link_planning(text, text) to anon, authenticated;

-- ---------- deel_link_contacten: per onderdeel ----------
do $mig$
declare d text; n text;
begin
  d := pg_get_functiondef('maps.deel_link_contacten(text)'::regprocedure);
  n := d;
  n := replace(n, 'maps.deel_link_contacten(p_token text)', 'maps.deel_link_contacten(p_token text, p_deel text DEFAULT NULL::text)');
  n := replace(n, E'  uit jsonb;\nbegin', E'  uit jsonb;\n  v_deel jsonb;\n  v_c jsonb;\nbegin');
  n := replace(n, $a$if not found or dl.opties->'contacten' is null then return null; end if;$a$,
    E'if not found then return null; end if;\n'
    || E'  if p_deel is not null then\n'
    || E'    select e into v_deel from jsonb_array_elements(case when jsonb_typeof(dl.opties->''onderdelen'') = ''array'' then dl.opties->''onderdelen'' else ''[]''::jsonb end) e\n'
    || E'     where e->>''id'' = p_deel and e->>''soort'' = ''contacten'' limit 1;\n'
    || E'    if v_deel is null then return null; end if;\n'
    || E'    v_c := coalesce(v_deel->''contacten'', ''{}''::jsonb);\n'
    || E'  else\n'
    || E'    if dl.opties->''contacten'' is null then return null; end if;\n'
    || E'    v_c := dl.opties->''contacten'';\n'
    || E'  end if;');
  n := replace(n, $a$dl.opties->'contacten'->$a$, 'v_c->');
  n := replace(n, $a$update maps.deel_links set keer_geopend = coalesce(keer_geopend, 0) + 1 where id = dl.id;$a$,
                  $a$if p_deel is null then update maps.deel_links set keer_geopend = coalesce(keer_geopend, 0) + 1 where id = dl.id; end if;$a$);
  if position('v_c := coalesce' in n) = 0 or position($a$dl.opties->'contacten'->$a$ in n) > 0 or position('if p_deel is null then update' in n) = 0 or position('p_deel text DEFAULT' in n) = 0 then
    raise exception 'deel_link_contacten: vervangen mislukt';
  end if;
  drop function maps.deel_link_contacten(text);
  execute n;
end $mig$;
grant execute on function maps.deel_link_contacten(text, text) to anon, authenticated;

-- ---------- deel_link_bundel: de tabs van een deellink ----------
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
   where e->>'soort' in ('plan', 'drie', 'binnen', 'planning', 'locaties', 'contacten')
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

-- ---------- deel_link_locaties: gebouwen, ruimtes, uren en planning in die gebouwen ----------
create or replace function maps.deel_link_locaties(p_token text, p_deel text)
returns jsonb language plpgsql security definer set search_path to 'maps', 'public' as $$
declare
  dl maps.deel_links%rowtype;
  pl maps.plannen%rowtype;
  v_deel jsonb;
  v_g jsonb;
  v_t jsonb;
  met_contact boolean;
  locs jsonb;
  loc_items uuid[];
  alle_items uuid[];
  sleutels text[];
  namen text[];
  taak_ids uuid[];
begin
  if p_token is null or length(p_token) < 20 then return null; end if;
  select * into dl from maps.deel_links
   where token = p_token and ingetrokken_op is null and (geldig_tot is null or geldig_tot > now());
  if not found then return null; end if;
  if not maps.org_deelbaar(dl.organisatie_id) then return null; end if;
  select e into v_deel from jsonb_array_elements(case when jsonb_typeof(dl.opties->'onderdelen') = 'array' then dl.opties->'onderdelen' else '[]'::jsonb end) e
   where e->>'id' = p_deel and e->>'soort' = 'locaties' limit 1;
  if v_deel is null then return null; end if;
  select * into pl from maps.plannen where id = dl.plan_id;
  if not found then return null; end if;

  v_g := case when jsonb_typeof(v_deel->'gebouwen') = 'array' then v_deel->'gebouwen' end;
  v_t := coalesce(v_deel->'tonen', '{}'::jsonb);
  met_contact := coalesce((v_t->>'contacten')::boolean, false);

  select coalesce(jsonb_agg(case when met_contact then l - 'huis' else l - 'huis' - 'contacten' - 'rollen' end), '[]'::jsonb)
    into locs
    from jsonb_array_elements(case when jsonb_typeof(pl.instellingen->'locaties') = 'array' then pl.instellingen->'locaties' else '[]'::jsonb end) l
   where v_g is null or v_g ? (l->>'id');

  loc_items := array(select (l->>'item_id')::uuid from jsonb_array_elements(locs) l where coalesce(l->>'item_id', '') <> '');
  alle_items := loc_items
    || array(select (r->>'item_id')::uuid from jsonb_array_elements(locs) l, jsonb_array_elements(case when jsonb_typeof(l->'ruimtes') = 'array' then l->'ruimtes' else '[]'::jsonb end) r where coalesce(r->>'item_id', '') <> '')
    || array(select i.id from maps.items i where i.plan_id = pl.id and i.velden ? 'ruimte' and i.velden->'binnen'->>'host' in (select x::text from unnest(loc_items) x));
  sleutels := array(select 'loc:' || (l->>'id') from jsonb_array_elements(locs) l)
    || array(select 'ruimte:' || (r->>'id') from jsonb_array_elements(locs) l, jsonb_array_elements(case when jsonb_typeof(l->'ruimtes') = 'array' then l->'ruimtes' else '[]'::jsonb end) r)
    || array(select 'ruimte:' || x::text from unnest(alle_items) x);
  namen := array(select lower(btrim(l->>'naam')) from jsonb_array_elements(locs) l where coalesce(btrim(l->>'naam'), '') <> '');

  taak_ids := array(
    select t.id from maps.taken t
     where t.plan_id = pl.id and not t.voorbereiding
       and (t.locatie = any(sleutels)
            or exists (select 1 from maps.taak_koppelingen k where k.taak_id = t.id and k.item_id = any(alle_items))
            or exists (select 1 from unnest(namen) nm where lower(coalesce(t.waar_tekst, '')) like nm || '%'))
       and case when t.openingsuren then coalesce((v_t->>'uren')::boolean, true)
                when (coalesce(t.soort, '') || ' ' || coalesce(t.titel, '')) ~* 'beschikbaar' then coalesce((v_t->>'beschikbaarheid')::boolean, true)
                else coalesce((v_t->>'planning')::boolean, true) end);

  return jsonb_build_object(
    'plan', jsonb_build_object('naam', pl.naam, 'wedstrijd_van', pl.wedstrijd_van, 'wedstrijd_tot', pl.wedstrijd_tot),
    'tonen', v_t,
    'locaties', locs,
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'naam', i.naam,
                         'velden', jsonb_strip_nulls(jsonb_build_object('ruimte', i.velden->'ruimte', 'binnen', i.velden->'binnen', 'functies', i.velden->'functies',
                                                     'binnenplan', case when i.velden ? 'binnenplan' then 'true'::jsonb end))))
                         from maps.items i where i.id = any(alle_items) and not coalesce(i.verborgen, false)), '[]'::jsonb),
    'taken', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'titel', t.titel, 'soort', t.soort, 'waar_tekst', t.waar_tekst, 'locatie', t.locatie, 'openingsuren', t.openingsuren))
                         from maps.taken t where t.id = any(taak_ids)), '[]'::jsonb),
    'dagen', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'taak_id', d.taak_id, 'anker', d.anker, 'dag', d.dag, 'uur_van', d.uur_van, 'uur_tot', d.uur_tot))
                         from maps.taak_dagen d where d.taak_id = any(taak_ids)), '[]'::jsonb),
    'koppelingen', coalesce((select jsonb_agg(jsonb_build_object('taak_id', k.taak_id, 'item_id', k.item_id))
                         from maps.taak_koppelingen k where k.taak_id = any(taak_ids) and k.item_id is not null), '[]'::jsonb),
    'personen', case when met_contact then coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'naam', p.naam, 'functie', p.functie, 'telefoon', p.telefoon, 'email', p.email))
                         from maps.personen p
                        where p.organisatie_id = dl.organisatie_id
                          and (p.id::text in (select c->>'p' from jsonb_array_elements(locs) l, jsonb_array_elements(case when jsonb_typeof(l->'contacten') = 'array' then l->'contacten' else '[]'::jsonb end) c)
                               or p.id::text in (select r.key from jsonb_array_elements(locs) l, jsonb_each(case when jsonb_typeof(l->'rollen') = 'object' then l->'rollen' else '{}'::jsonb end) r))), '[]'::jsonb)
                    else '[]'::jsonb end,
    'firmas', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'naam', v.naam))
                         from maps.leveranciers v where v.id::text in (select l->>'firma_id' from jsonb_array_elements(locs) l)), '[]'::jsonb));
end $$;
grant execute on function maps.deel_link_locaties(text, text) to anon, authenticated;

-- Contactenlink: een taak met team als object (in plaats van een lijst) brak de lijst.
do $mig$
declare d text; n text;
begin
  d := pg_get_functiondef('maps.deel_link_contacten(text,text)'::regprocedure);
  n := replace(d, $a$jsonb_array_elements(coalesce(t.team, '[]'::jsonb)) x$a$, $a$jsonb_array_elements(case when jsonb_typeof(t.team) = 'array' then t.team else '[]'::jsonb end) x$a$);
  if n = d then raise exception 'deel_link_contacten: team niet gevonden'; end if;
  execute n;
end $mig$;

-- Gedeelde planning: de soortkleuren en iconen van het event mee, zodat ze eruitziet zoals in de fiche.
do $mig$
declare d text; n text;
begin
  d := pg_get_functiondef('maps.deel_link_planning(text,text)'::regprocedure);
  n := replace(d, $a$'volledig', true,$a$, $a$'volledig', true,
      'soorten', coalesce((select nullif(e.soortkleuren, '{}'::jsonb) from maps.events e where e.id = pl.event_id), pl.instellingen->'soortkleuren', '{}'::jsonb),$a$);
  if n = d then raise exception 'deel_link_planning: volledig niet gevonden'; end if;
  execute n;
end $mig$;

-- Deellink: 3D-renders van een element (velden.renders) mee, zodat de knop ook in de link staat.
do $mig$
declare d text; n text;
begin
  d := pg_get_functiondef('maps.deel_link_lezen(text,text)'::regprocedure);
  n := replace(d, $a$'tvcamera', 'stelling', 'tent', 'licht', 'kabelcam', 'tvkabel', 'gevel')$a$, $a$'tvcamera', 'stelling', 'tent', 'licht', 'kabelcam', 'tvkabel', 'gevel', 'renders')$a$);
  if n = d then raise exception 'deel_link_lezen: veldenlijst niet gevonden'; end if;
  execute n;
end $mig$;
