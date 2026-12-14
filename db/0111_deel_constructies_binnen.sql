-- Onderdeel Constructies: constructies in een binnenplan krijgen de naam en plaats van hun gebouw mee (hosts).
do $mig$
declare d text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'maps' and p.proname = 'deel_link_lezen';
  if position($a$'hosts', case$a$ in d) > 0 then return; end if;
  if position($a$'constructies', case when$a$ in d) = 0 then raise exception 'deel_link_lezen: constructies niet gevonden'; end if;
  d := replace(d, $a$'constructies', case when$a$, $a$'hosts', case when v_deel->>'soort' = 'constructies' then (select jsonb_object_agg(h.id::text, jsonb_build_object('naam', coalesce(nullif(btrim(h.velden->>'naam'), ''), h.naam), 'geometrie', h.geometrie)) from bron h where h.id::text in (select z.velden->'binnen'->>'host' from zicht z)) end,
      'constructies', case when$a$);
  execute d;
end $mig$;
