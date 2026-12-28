-- Deellink voor een leverancier (opties.leverancier): de stukken van die leverancier uit alle lagen tonen, niet enkel uit de gekozen lagen.
do $$
declare d text;
begin
  d := pg_get_functiondef('maps.deel_link_lezen'::regproc);
  if position('leverancier_alle_lagen' in d) = 0 then
    d := replace(d, 'else (/* branding_alle_lagen */', 'else (/* leverancier_alle_lagen */ (lev <> '''' and lower(btrim(i.herkomst)) = lower(btrim(lev))) or /* branding_alle_lagen */');
    if position('leverancier_alle_lagen' in d) = 0 then raise exception 'patroon niet gevonden'; end if;
    execute d;
  end if;
end $$;
