-- Deellink: foto's van elk zichtbaar item meesturen (niet enkel van binnenplannen), zodat ze in de popup staan.
do $$
declare d text;
begin
  d := pg_get_functiondef('maps.deel_link_lezen(text,text)'::regprocedure);
  if position('(select z.id from zicht z where z.velden ? ''binnen'')' in d) > 0 then
    d := replace(d, '(select z.id from zicht z where z.velden ? ''binnen'')', '(select z.id from zicht z)');
    execute d;
  end if;
end $$;
