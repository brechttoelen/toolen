-- Deellink stroom: ook "generatorplek" meesturen (plek voor een generator die de leverancier nog kiest).
do $$
declare d text;
begin
  d := pg_get_functiondef('maps.deel_link_lezen(text,text)'::regprocedure);
  if position('''doorlus'', ''generatorplek''' in d) = 0 and position('''eigen_kabel_m'', ''doorlus'')' in d) > 0 then
    d := replace(d, '''eigen_kabel_m'', ''doorlus'')', '''eigen_kabel_m'', ''doorlus'', ''generatorplek'')');
    execute d;
  end if;
end $$;
