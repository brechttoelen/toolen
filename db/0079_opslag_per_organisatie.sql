-- Beveiliging (red-team 6 dec 2026).
-- 1. Bestanden in mappen zonder organisatie of plan (doeken/, bibliotheek/, vast/ en andere) waren leesbaar en
--    oplijstbaar voor elke ingelogde gebruiker van elke organisatie en voor wie een deellink had. Nu enkel als het
--    bestand gebruikt wordt door iets wat je mag zien (bibliotheekelement, vaste aansluiting), of als je het zelf oplaadde.
-- 2. Triggerfuncties niet aanroepbaar via de API.
create or replace function maps.pad_lezen(p_pad text, p_token text default null)
 returns boolean language plpgsql stable security definer set search_path to '' as $$
declare s1 text := split_part(p_pad, '/', 1); s2 text := split_part(p_pad, '/', 2); s3 text := split_part(p_pad, '/', 3);
        pl uuid; org uuid; dl maps.deel_links%rowtype; heeft_dl boolean := false; mijn uuid[] := maps.lid_van();
begin
  if p_pad is null or p_pad = '' or p_pad ~ '(^|/)\.\.?(/|$)' then return false; end if;
  if s1 = 'huisstijl' then return true; end if;
  if p_token is not null and length(p_token) >= 20 then
    select * into dl from maps.deel_links d where d.token = p_token and d.ingetrokken_op is null and (d.geldig_tot is null or d.geldig_tot > now());
    heeft_dl := found and maps.org_deelbaar(dl.organisatie_id);
  end if;
  if maps.is_platformbeheerder() then return true; end if;
  if maps.is_uuid(s1) then
    select id, organisatie_id into pl, org from maps.plannen where id = s1::uuid;
    if pl is null then
      select id into org from maps.organisaties where id = s1::uuid;
      if org is null then return false; end if;
      return org = any (mijn) or (heeft_dl and dl.organisatie_id = org and s2 = 'ontvangers' and s3 = dl.id::text);
    end if;
  elsif s1 = 'ontwerpen' and maps.is_uuid(s2) then
    select id, organisatie_id into pl, org from maps.plannen where id = s2::uuid;
  end if;
  if pl is not null then
    return (org = any (mijn) and maps.plan_toegestaan(pl)) or (heeft_dl and dl.plan_id = pl);
  end if;
  if s1 = 'feedback' then return maps.mag_beheren(); end if;
  -- Zelf opgeladen (bv. voorvertoning vóór het bewaren).
  if auth.uid() is not null and exists (select 1 from storage.objects o where o.bucket_id = 'maps' and o.name = p_pad and o.owner_id = auth.uid()::text) then
    return true;
  end if;
  -- Gebruikt door een bibliotheekelement dat je mag zien (eigen organisatie, gedeelde collectie, of de organisatie van de deellink).
  if exists (select 1 from maps.bibliotheek b
              where strpos(b.eigenschappen::text || coalesce(b.stijl::text, '') || coalesce(b.icoon, ''), p_pad) > 0
                and (b.organisatie_id = any (mijn)
                     or (heeft_dl and b.organisatie_id = dl.organisatie_id)
                     or (b.plan_id is null and b.organisatie_id = maps.centrale_organisatie()
                         and b.collectie_id in (select oc.collectie_id from maps.organisatie_collecties oc
                                                 where oc.organisatie_id = any (mijn) or (heeft_dl and oc.organisatie_id = dl.organisatie_id))))) then
    return true;
  end if;
  -- Foto van een vaste aansluiting.
  if exists (select 1 from maps.vaste_aansluitingen v where v.foto like '%' || p_pad || '%' and (v.organisatie_id = any (mijn) or (heeft_dl and v.organisatie_id = dl.organisatie_id))) then
    return true;
  end if;
  return false;
end $$;

revoke execute on function maps.koppel_persoon_account() from public, anon, authenticated;
revoke execute on function maps.koppel_lid_personen() from public, anon, authenticated;
