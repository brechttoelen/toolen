-- Deellink: de kaart vastzetten op het kader dat de afzender koos (opties.grens = [west, zuid, oost, noord]).
-- Bij een link met onderdelen wordt de grens van het onderdeel meegegeven, zoals het startbeeld.
do $mig$
declare d text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'maps' and p.proname = 'deel_link_lezen';
  if position($a$'grens', v_deel->'grens'$a$ in d) > 0 then
    raise notice 'deel_link_lezen kent grens al';
  else
    if position($a$'beeld', v_deel->'beeld', 'ondergrond'$a$ in d) = 0 then raise exception 'deel_link_lezen: beeld niet gevonden'; end if;
    d := replace(d, $a$'beeld', v_deel->'beeld', 'ondergrond'$a$, $a$'beeld', v_deel->'beeld', 'grens', v_deel->'grens', 'ondergrond'$a$);
    execute d;
  end if;
end $mig$;
