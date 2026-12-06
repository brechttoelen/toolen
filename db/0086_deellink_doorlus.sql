-- Deellink stroom: ook "doorlus" van de bibliotheek meesturen (units die aan elkaar doorgelust worden, zoals
-- de composttoiletten van When Nature Calls), anders staan die in de deellink als losse aansluitingen.
do $$
declare d text;
begin
  d := pg_get_functiondef('maps.deel_link_lezen(text,text)'::regprocedure);
  if position('''eigen_kabel_m'', ''doorlus''' in d) = 0 and position('''eigen_kabel_m'')' in d) > 0 then
    d := replace(d, '''eigen_kabel_m'')', '''eigen_kabel_m'', ''doorlus'')');
    execute d;
  end if;
end $$;
