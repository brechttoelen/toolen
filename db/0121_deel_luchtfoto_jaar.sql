-- Deellink: dezelfde luchtfoto als in het plan. instellingen.fotoVl (jaar/seizoen van de Vlaamse luchtfoto) en
-- instellingen.schaduw gingen niet mee met deel_link_lezen, dus de link toonde altijd de standaard (winter).
do $mig$
declare d text; a text; b text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'maps' and p.proname = 'deel_link_lezen';
  if position('''fotoVl''' in d) > 0 then raise notice 'kent fotoVl al'; return; end if;
  a := $x$'verborgen_elementen', to_jsonb(verb_el),$x$;
  b := $x$'verborgen_elementen', to_jsonb(verb_el), 'fotoVl', pl.instellingen->'fotoVl', 'schaduw', pl.instellingen->'schaduw',$x$;
  if position(a in d) = 0 then raise exception 'instellingen niet gevonden'; end if;
  d := replace(d, a, b);
  execute d;
end $mig$;
