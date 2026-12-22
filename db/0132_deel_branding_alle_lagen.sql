-- Ploeglink branding (opties.branding) zonder gekozen lagen: alle lagen van het plan tonen.
do $$
declare d text;
begin
  d := pg_get_functiondef('maps.deel_link_lezen'::regproc);
  if position('branding_alle_lagen' in d) = 0 then
    d := replace(d, 'else (i.laag_id = any(dl.laag_ids)', 'else (/* branding_alle_lagen */ (coalesce((dl.opties->>''branding'')::boolean, false) and coalesce(cardinality(dl.laag_ids), 0) = 0) or i.laag_id = any(dl.laag_ids)');
    execute d;
  end if;
end $$;
