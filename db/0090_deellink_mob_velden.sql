-- Deellink mobiliteit: de mobiliteitsvelden van een item (parking, halte, shuttle; "hoort bij parking") ook meesturen
-- als de link geen notities toont. Zonder dit waren parkings in zo'n link gewone vlakken.
do $$
declare d text;
begin
  d := pg_get_functiondef('maps.deel_link_lezen(text,text)'::regprocedure);
  if position('e.key in (''mob'', ''mob_bij'')' in d) = 0 then
    d := replace(d, 'or (coalesce((dl.opties->>''stroom'')::boolean, false) and e.key = ''stroom'')',
                    'or (coalesce((dl.opties->>''stroom'')::boolean, false) and e.key = ''stroom'') or (coalesce((dl.opties->>''mobiliteit'')::boolean, false) and e.key in (''mob'', ''mob_bij''))');
  end if;
  execute d;
end $$;
