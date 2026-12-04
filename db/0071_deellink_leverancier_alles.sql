-- Deellink voor een leverancier: optie leverancier_alles toont het hele plan (de app markeert zijn materiaal
-- en zet het in de materiaallijst), in plaats van enkel zijn materiaal.
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('maps.deel_link_lezen(text,text)'::regprocedure);
  n := replace(d, 'and (lev = '''' or (i.element_id is not null and i.herkomst = lev))',
                  'and (lev = '''' or coalesce((dl.opties->>''leverancier_alles'')::boolean, false) or (i.element_id is not null and i.herkomst = lev))');
  if n = d then raise exception 'deel_link_lezen: leveranciersfilter niet gevonden'; end if;
  execute n;
end $$;
