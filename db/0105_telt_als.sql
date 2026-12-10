-- Varianten van hetzelfde materiaal tellen samen in leveringen, reserveringen en dossiers: eigenschappen.telt_als.
-- De fietsnadar met fietsen aan één of twee kanten is dezelfde nadar.
update maps.bibliotheek set eigenschappen = eigenschappen || jsonb_build_object('telt_als', 'Fietsnadar 2,5 m') where naam ilike 'Fietsnadar 2,5 m%' and not (eigenschappen ? 'telt_als');

-- Het leverplan in de deellink krijgt die eigenschap mee.
do $$
declare d text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'maps' and p.proname = 'deel_link_leverplan';
  if position('''telt_als''' in d) > 0 then return; end if;
  if position('''rijen_standaard'', ''tekening_rekken'')' in d) = 0 then raise exception 'deel_link_leverplan: de lijst van eigenschappen staat er niet zoals verwacht'; end if;
  execute replace(d, '''rijen_standaard'', ''tekening_rekken'')', '''rijen_standaard'', ''tekening_rekken'', ''telt_als'')');
end $$;
