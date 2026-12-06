-- Deellink stroom: ook "eigen_generator" meesturen (lichtmast met eigen generator: verbruiker, geen bron).
do $$
declare d text;
begin
  d := pg_get_functiondef('maps.deel_link_lezen(text,text)'::regprocedure);
  if position('''generatorplek'', ''eigen_generator''' in d) = 0 and position('''doorlus'', ''generatorplek'')' in d) > 0 then
    d := replace(d, '''doorlus'', ''generatorplek'')', '''doorlus'', ''generatorplek'', ''eigen_generator'')');
    execute d;
  end if;
end $$;
