-- Deellink mobiliteit: de doelgroepen (instellingen.mobiliteit) meesturen als de link mobiliteit toont, en de
-- tags van de bibliotheek (een wagen is een voertuig via zijn tag), zodat de deellink de plaatsen kan tellen.
do $$
declare d text;
begin
  d := pg_get_functiondef('maps.deel_link_lezen(text,text)'::regprocedure);
  if position('''mobiliteit'', case when' in d) = 0 then
    d := replace(d, '''instellingen'', jsonb_build_object(''stroom'', case when coalesce((dl.opties->>''stroom'')::boolean, false) then pl.instellingen->''stroom'' end,',
                    '''instellingen'', jsonb_build_object(''stroom'', case when coalesce((dl.opties->>''stroom'')::boolean, false) then pl.instellingen->''stroom'' end, ''mobiliteit'', case when coalesce((dl.opties->>''mobiliteit'')::boolean, false) then pl.instellingen->''mobiliteit'' end,');
  end if;
  if position('''subgroep'', ''tags'', ''' in d) = 0 then
    d := replace(d, '''subgroep'', ''', '''subgroep'', ''tags'', ''');
  end if;
  execute d;
end $$;
