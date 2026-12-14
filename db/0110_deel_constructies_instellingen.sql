-- Onderdeel Constructies: de keuze van soorten en wat de link toont gaat mee naar de deelpagina.
do $mig$
declare d text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'maps' and p.proname = 'deel_link_lezen';
  if position($a$'constructies', case$a$ in d) > 0 then return; end if;
  if position($a$'deel', v_deel->>'id',$a$ in d) = 0 then raise exception 'deel_link_lezen: deel niet gevonden'; end if;
  d := replace(d, $a$'deel', v_deel->>'id',$a$, $a$'deel', v_deel->>'id',
      'constructies', case when v_deel->>'soort' = 'constructies' then jsonb_strip_nulls(jsonb_build_object('soorten', v_deel->'soorten', 'tonen', v_deel->'tonen')) end,$a$);
  execute d;
end $mig$;
