-- Deellink Mobiliteit: extra lagen erbij (bv. een shuttlehalte op een andere laag), naast de mobiliteitslagen.
-- v_deel.extra_laag_ids = lijst laag-id's; hun items komen mee, ook als de link een keuze van zones of parkings heeft.
do $mig$
declare d text; a text; b text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'maps' and p.proname = 'deel_link_lezen';
  if position('extra_laag_ids' in d) > 0 then raise notice 'kent extra_laag_ids al'; return; end if;
  a := $x$l.naam ~* '^mob\M') else l.printbaar end)) end;$x$;
  b := $x$l.naam ~* '^mob\M') else l.printbaar end)) end
        || array(select l.id from maps.lagen l where l.plan_id = pl.id and v_deel->>'soort' = 'werkplek'
                   and l.id::text in (select jsonb_array_elements_text(case when jsonb_typeof(v_deel->'extra_laag_ids') = 'array' then v_deel->'extra_laag_ids' else '[]'::jsonb end)));$x$;
  if position(a in d) = 0 then raise exception 'laagkeuze niet gevonden'; end if;
  d := replace(d, a, b);
  a := $x$or i.id::text in (select jsonb_array_elements_text(v_deel->'enkel_items')))$x$;
  b := $x$or i.id::text in (select jsonb_array_elements_text(v_deel->'enkel_items'))
              or i.laag_id::text in (select jsonb_array_elements_text(case when jsonb_typeof(v_deel->'extra_laag_ids') = 'array' then v_deel->'extra_laag_ids' else '[]'::jsonb end)))$x$;
  if position(a in d) = 0 then raise exception 'enkel_items niet gevonden'; end if;
  d := replace(d, a, b);
  execute d;
end $mig$;
