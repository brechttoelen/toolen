-- Toegang per plan sneller: de controles per rij stoppen meteen bij een plan dat voor iedereen open staat
-- (de gewone situatie), en het evenementenfilter rekent enkel als de gebruiker op evenementen beperkt is.
create or replace function maps.plan_open_voor_mij(p_plan uuid) returns boolean
language plpgsql stable security definer set search_path to '' as $f$
declare t text; maker uuid; uid uuid := auth.uid();
begin
  if p_plan is null or uid is null then return true; end if;
  select p.toegang, p.aangemaakt_door into t, maker from maps.plannen p where p.id = p_plan;
  if t is null or t = 'iedereen' or maker = uid then return true; end if;
  if t = 'gekozen' and exists (select 1 from maps.plan_toegang x where x.plan_id = p_plan and x.user_id = uid) then return true; end if;
  return maps.plan_beheer_mag(p_plan);
end $f$;

create or replace function maps.plan_schrijven_mag(p_plan uuid) returns boolean
language plpgsql stable security definer set search_path to '' as $f$
declare t text; maker uuid; uid uuid := auth.uid();
begin
  if p_plan is null or uid is null then return true; end if;
  select p.toegang, p.aangemaakt_door into t, maker from maps.plannen p where p.id = p_plan;
  if t is null or t = 'iedereen' or maker = uid then return true; end if;
  if t = 'gekozen' and exists (select 1 from maps.plan_toegang x where x.plan_id = p_plan and x.user_id = uid and x.recht = 'bewerken') then return true; end if;
  return maps.plan_beheer_mag(p_plan);
end $f$;

create or replace function maps.plan_toegestaan(p_plan uuid) returns boolean
language plpgsql stable security definer set search_path to '' as $f$
begin
  if p_plan is null then return true; end if;
  if exists (select 1 from maps.leden where user_id = auth.uid() and event_ids is not null)
     and not exists (select 1 from maps.plannen p where p.id = p_plan and maps.event_toegestaan(p.organisatie_id, p.event_id)) then
    return false;
  end if;
  return maps.plan_open_voor_mij(p_plan);
end $f$;
