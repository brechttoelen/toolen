-- Foto's bij to-do's (<plan>/todo/...): ook lezers van het plan mogen opladen (de ploeg op het terrein).
create or replace function maps.pad_schrijven(p_pad text)
 returns boolean language plpgsql stable security definer set search_path to '' as $function$
declare s1 text := split_part(p_pad, '/', 1); s2 text := split_part(p_pad, '/', 2); pl uuid; org uuid;
begin
  if p_pad is null or p_pad = '' or p_pad ~ '(^|/)\.\.?(/|$)' then return false; end if;
  if maps.is_platformbeheerder() then return true; end if;
  if s1 = 'huisstijl' then return false; end if;
  if s1 = 'feedback' then return maps.mag_lezen(); end if;
  if maps.is_uuid(s1) then
    select id, organisatie_id into pl, org from maps.plannen where id = s1::uuid;
    if pl is null then
      select id into org from maps.organisaties where id = s1::uuid;
      return org is not null and org = any (maps.mijn_organisaties('bewerker'));
    end if;
    if s2 = 'todo' then return org = any (maps.mijn_organisaties('lezer')) and maps.plan_toegestaan(pl); end if;
  elsif s1 = 'ontwerpen' and maps.is_uuid(s2) then
    select id, organisatie_id into pl, org from maps.plannen where id = s2::uuid;
  end if;
  if pl is not null then return org = any (maps.mijn_organisaties('bewerker')) and maps.plan_toegestaan(pl); end if;
  return maps.mag_schrijven();
end $function$;
