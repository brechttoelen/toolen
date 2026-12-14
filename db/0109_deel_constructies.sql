-- Onderdeel Constructies in een deellink: truss, tenten, stellingen en bruggen, units en wanden van gekozen
-- leveranciers, met hun 3D, maten en plannen. Werkt zoals een plan, maar op alle lagen en enkel met constructies.
-- Instellingen op het onderdeel: leveranciers (namen zoals herkomst; leeg = iedereen), soorten (in de app), zonder
-- (item-ids die uit staan). De leverancier van een constructie is die van haar element (of het veld herkomst).
--
-- De bestaande functies worden aangepast met vervangingen; elke vervanging moet raak zijn, anders stopt de migratie.
do $mig$
declare
  d text;
  vervang text[][] := array[
    array[$a$where (e->>'soort' in ('plan', 'drie', 'binnen') or (e->>'soort' = 'werkplek'$a$,
          $a$where (e->>'soort' in ('plan', 'drie', 'binnen', 'constructies') or (e->>'soort' = 'werkplek'$a$],
    array[$a$if v_deel->>'soort' in ('plan', 'werkplek') then$a$,
          $a$if v_deel->>'soort' = 'constructies' then
      dl.laag_ids := array(select l.id from maps.lagen l where l.plan_id = pl.id);
      dl.fase_ids := null;
    elsif v_deel->>'soort' in ('plan', 'werkplek') then$a$],
    array[$a$pl.instellingen->'leveranciers'->>b.categorie, '') as herkomst$a$,
          $a$pl.instellingen->'leveranciers'->>b.categorie, '') as herkomst, b.categorie as el_categorie, coalesce(b.eigenschappen ? 'stelling3d', false) as el_stelling3d$a$],
    array[$a$and not (i.id::text = any(verb_it))$a$,
          $a$and not (i.id::text = any(verb_it))
         and (v_deel->>'soort' is distinct from 'constructies' or (
               (i.velden ?| array['truss', 'stelling', 'wand'] or i.el_stelling3d or coalesce(i.el_categorie, '') in ('Tenten en vloeren', 'Tenten', 'Units en containers'))
               and (jsonb_typeof(v_deel->'leveranciers') is distinct from 'array' or jsonb_array_length(v_deel->'leveranciers') = 0
                    or i.herkomst in (select jsonb_array_elements_text(v_deel->'leveranciers')))
               and not (i.id::text in (select jsonb_array_elements_text(case when jsonb_typeof(v_deel->'zonder') = 'array' then v_deel->'zonder' else '[]'::jsonb end)))))$a$],
    array[$a$where e->>'soort' in ('plan', 'drie', 'binnen', 'planning', 'locaties', 'contacten')$a$,
          $a$where e->>'soort' in ('plan', 'drie', 'binnen', 'planning', 'locaties', 'contacten', 'constructies')$a$]
  ];
  i int;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'maps' and p.proname = 'deel_link_lezen';
  if position('''constructies''' in d) > 0 then
    raise notice 'deel_link_lezen kent constructies al';
  else
    for i in 1 .. array_length(vervang, 1) loop
      if position(vervang[i][1] in d) = 0 then raise exception 'deel_link_lezen: vervanging % niet gevonden', i; end if;
      d := replace(d, vervang[i][1], vervang[i][2]);
    end loop;
    execute d;
  end if;

  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'maps' and p.proname = 'deel_link_bundel';
  if position('''constructies''' in d) = 0 then
    if position($a$'stroom', 'leverplan')$a$ in d) = 0 then raise exception 'deel_link_bundel: soortenlijst niet gevonden'; end if;
    d := replace(d, $a$'stroom', 'leverplan')$a$, $a$'stroom', 'leverplan', 'constructies')$a$);
    execute d;
  end if;
end $mig$;
