-- Deellink: een onderdeel kan een lijst enkel_items dragen (bv. Mobiliteit met een keuze van zones of parkings).
-- Staat die lijst er, dan worden enkel die items meegestuurd; al de rest verlaat de databank niet.
do $$
declare d text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'maps' and p.proname = 'deel_link_lezen';
  if position('enkel_items' in d) > 0 then return; end if;
  if position('and not (i.id::text = any(verb_it))' in d) = 0 then raise exception 'deel_link_lezen: de regel voor verborgen items staat er niet zoals verwacht'; end if;
  execute replace(d, 'and not (i.id::text = any(verb_it))', 'and not (i.id::text = any(verb_it))
         and (jsonb_typeof(v_deel->''enkel_items'') is distinct from ''array'' or i.id::text in (select jsonb_array_elements_text(v_deel->''enkel_items'')))');
end $$;
