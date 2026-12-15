-- Deellinks tonen nooit de stand uit Crewdesk (velden.crewdesk): daarin staan namen van ingeplande vrijwilligers
-- (voornaam en initiaal). Die blijven voor wie het plan zelf mag openen.
do $mig$
declare d text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'maps' and p.proname = 'deel_link_lezen';
  if position($a$- 'crewdesk'$a$ in d) = 0 then
    if position($a$then i.velden else i.velden - 'mob_contact' end$a$ in d) = 0 then raise exception 'deel_link_lezen: velden niet gevonden'; end if;
    d := replace(d, $a$then i.velden else i.velden - 'mob_contact' end$a$, $a$then i.velden - 'crewdesk' else i.velden - 'mob_contact' - 'crewdesk' end$a$);
    execute d;
  end if;
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'maps' and p.proname = 'deel_link_stroom';
  if position($a$- 'crewdesk'$a$ in d) = 0 then
    if position($a$else coalesce(i.velden, '{}'::jsonb) end$a$ in d) = 0 then raise exception 'deel_link_stroom: velden niet gevonden'; end if;
    d := replace(d, $a$else coalesce(i.velden, '{}'::jsonb) end$a$, $a$else coalesce(i.velden, '{}'::jsonb) - 'crewdesk' end$a$);
    execute d;
  end if;
end $mig$;
