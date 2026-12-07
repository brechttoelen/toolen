-- Deellink mobiliteit: contactgegevens van de eigenaar van een parking (items.velden.mob_contact) alleen meesturen
-- als de link dat uitdrukkelijk toelaat (opties.mob_contact). Ook een link met notities krijgt ze anders niet.
do $$
declare d text;
begin
  d := pg_get_functiondef('maps.deel_link_lezen(text,text)'::regprocedure);
  if position('mob_contact' in d) = 0 then
    d := replace(d, '''velden'', case when met_notities then i.velden',
                    '''velden'', case when met_notities then (case when coalesce((dl.opties->>''mob_contact'')::boolean, false) then i.velden else i.velden - ''mob_contact'' end)');
    d := replace(d, 'and e.key in (''mob'', ''mob_bij''))',
                    'and e.key in (''mob'', ''mob_bij'')) or (coalesce((dl.opties->>''mobiliteit'')::boolean, false) and coalesce((dl.opties->>''mob_contact'')::boolean, false) and e.key = ''mob_contact'')');
  end if;
  execute d;
end $$;
