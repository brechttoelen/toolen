-- Deellinks: ook de kant van het doek per hek (velden.doek_kant, velden.doek_kanten) meegeven,
-- voor de opbouwfiches van de branding.
do $$
declare d text := pg_get_functiondef('maps.deel_link_lezen'::regproc);
begin
  if position('''doek_kanten''' in d) = 0 then
    execute replace(d, '''doek_naam''', '''doek_naam'', ''doek_kant'', ''doek_kanten''');
  end if;
end $$;
