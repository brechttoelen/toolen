-- Toegang per plan: iedereen van de organisatie (standaard, volgens de rol), enkel de maker, of gekozen mensen
-- met per persoon bewerken of bekijken. Beheerders en eigenaars van de organisatie zien en bewerken elk plan.
-- Een recht per plan gaat nooit hoger dan de rol in de organisatie (een lezer kan niet bewerken).
-- Lezen loopt via maps.plan_toegestaan (al op elke tabel met plan_id), schrijven via nieuwe restrictieve policies.
-- Deellinks (security definer) blijven werken.

alter table maps.plannen add column if not exists toegang text not null default 'iedereen';
do $$ begin
  alter table maps.plannen add constraint plannen_toegang_check check (toegang in ('iedereen', 'ik', 'gekozen'));
exception when duplicate_object then null; end $$;

create table if not exists maps.plan_toegang (
  plan_id uuid not null references maps.plannen(id) on delete cascade,
  user_id uuid not null,
  organisatie_id uuid not null,
  recht text not null check (recht in ('bewerken', 'bekijken')),
  created_at timestamptz not null default now(),
  primary key (plan_id, user_id)
);
create index if not exists plan_toegang_user on maps.plan_toegang (user_id);
alter table maps.plan_toegang enable row level security;

-- Beheerder of eigenaar van de organisatie van dit plan, of platformbeheerder.
create or replace function maps.plan_beheer_mag(p_plan uuid) returns boolean
language sql stable security definer set search_path to '' as $f$
  select auth.uid() is null or maps.is_platformbeheerder() or exists (
    select 1 from maps.plannen p join maps.leden l on l.organisatie_id = p.organisatie_id
     where p.id = p_plan and l.user_id = auth.uid() and l.actief and maps.rol_rang(l.rol) >= 3);
$f$;

-- Mag ik dit plan zien (los van de rol in de organisatie)?
create or replace function maps.plan_open_voor_mij(p_plan uuid) returns boolean
language sql stable security definer set search_path to '' as $f$
  select p_plan is null or auth.uid() is null or not exists (
    select 1 from maps.plannen p where p.id = p_plan and p.toegang <> 'iedereen'
       and p.aangemaakt_door is distinct from auth.uid()
       and not (p.toegang = 'gekozen' and exists (select 1 from maps.plan_toegang t where t.plan_id = p.id and t.user_id = auth.uid()))
       and not maps.plan_beheer_mag(p.id));
$f$;

-- Mag ik in dit plan schrijven (los van de rol in de organisatie)? Bekijken = niet.
create or replace function maps.plan_schrijven_mag(p_plan uuid) returns boolean
language sql stable security definer set search_path to '' as $f$
  select p_plan is null or auth.uid() is null or not exists (
    select 1 from maps.plannen p where p.id = p_plan and p.toegang <> 'iedereen'
       and p.aangemaakt_door is distinct from auth.uid()
       and not (p.toegang = 'gekozen' and exists (select 1 from maps.plan_toegang t where t.plan_id = p.id and t.user_id = auth.uid() and t.recht = 'bewerken'))
       and not maps.plan_beheer_mag(p.id));
$f$;

-- Het bestaande evenementenfilter krijgt de toegang per plan erbij: zo geldt die meteen voor elke tabel met plan_id.
create or replace function maps.plan_toegestaan(p_plan uuid) returns boolean
language sql stable security definer set search_path to '' as $f$
  select p_plan is null
      or ((not exists (select 1 from maps.leden where user_id = auth.uid() and event_ids is not null)
           or exists (select 1 from maps.plannen p where p.id = p_plan and maps.event_toegestaan(p.organisatie_id, p.event_id)))
          and maps.plan_open_voor_mij(p_plan));
$f$;

-- Plannen zelf.
drop policy if exists plan_toegang_lezen on maps.plannen;
create policy plan_toegang_lezen on maps.plannen as restrictive for select using (maps.plan_open_voor_mij(id));
drop policy if exists plan_toegang_wijzigen on maps.plannen;
create policy plan_toegang_wijzigen on maps.plannen as restrictive for update using (maps.plan_schrijven_mag(id)) with check (maps.plan_schrijven_mag(id));
drop policy if exists plan_toegang_wissen on maps.plannen;
create policy plan_toegang_wissen on maps.plannen as restrictive for delete using (maps.plan_schrijven_mag(id));
-- Wie de toegang wijzigt: enkel de maker of een beheerder.
create or replace function maps.plannen_toegang_bewaken() returns trigger
language plpgsql security definer set search_path to '' as $f$
begin
  if new.toegang is distinct from old.toegang and auth.uid() is not null
     and old.aangemaakt_door is distinct from auth.uid() and not maps.plan_beheer_mag(old.id) then
    raise exception 'Enkel wie het plan maakte of een beheerder kan de toegang wijzigen.';
  end if;
  return new;
end $f$;
drop trigger if exists plannen_toegang_bewaken on maps.plannen;
create trigger plannen_toegang_bewaken before update of toegang on maps.plannen for each row execute function maps.plannen_toegang_bewaken();

-- Schrijven op elke tabel met plan_id (chat, opmerkingen en het logboek blijven open voor wie het plan ziet).
do $$
declare t text;
begin
  foreach t in array array['bestanden','bestelregels','budgetposten','catering_prijzen','cateringregels','deel_links','facturen','fasen','items','items_prullenbak','laadregels','lagen','leveringen','notities','offertes','plan_vennootschappen','programma','site_leveranciers','site_rollen','stroompunten','taak_dagen','taak_koppelingen','taak_machines','taken','versies','bibliotheek','import_stand'] loop
    if to_regclass('maps.' || t) is null then continue; end if;
    execute format('drop policy if exists plan_toegang_maken on maps.%I', t);
    execute format('create policy plan_toegang_maken on maps.%I as restrictive for insert with check (maps.plan_schrijven_mag(plan_id))', t);
    execute format('drop policy if exists plan_toegang_wijzigen on maps.%I', t);
    execute format('create policy plan_toegang_wijzigen on maps.%I as restrictive for update using (maps.plan_schrijven_mag(plan_id)) with check (maps.plan_schrijven_mag(plan_id))', t);
    execute format('drop policy if exists plan_toegang_wissen on maps.%I', t);
    execute format('create policy plan_toegang_wissen on maps.%I as restrictive for delete using (maps.plan_schrijven_mag(plan_id))', t);
  end loop;
  -- Tabellen zonder evenementenfilter krijgen ook het leesfilter.
  foreach t in array array['bibliotheek','import_stand','feedback'] loop
    if to_regclass('maps.' || t) is null then continue; end if;
    execute format('drop policy if exists plan_toegang_lezen on maps.%I', t);
    execute format('create policy plan_toegang_lezen on maps.%I as restrictive for select using (maps.plan_open_voor_mij(plan_id))', t);
  end loop;
end $$;

-- Leden van een plan: lezen voor wie het plan ziet, wijzigen door de maker of een beheerder.
drop policy if exists lezen on maps.plan_toegang;
create policy lezen on maps.plan_toegang for select using (organisatie_id in (select unnest(maps.mijn_organisaties('lezer'))) and maps.plan_toegestaan(plan_id));
drop policy if exists schrijven on maps.plan_toegang;
create policy schrijven on maps.plan_toegang for all
  using (organisatie_id in (select unnest(maps.mijn_organisaties('bewerker'))) and (maps.plan_beheer_mag(plan_id) or exists (select 1 from maps.plannen p where p.id = plan_id and p.aangemaakt_door = auth.uid())))
  with check (organisatie_id in (select unnest(maps.mijn_organisaties('bewerker'))) and (maps.plan_beheer_mag(plan_id) or exists (select 1 from maps.plannen p where p.id = plan_id and p.aangemaakt_door = auth.uid())));
grant select, insert, update, delete on maps.plan_toegang to authenticated;

-- Collega's om te kiezen (nog voor het plan bestaat): actieve leden van een organisatie waar ik lid van ben.
create or replace function maps.org_collegas(p_org uuid)
returns table(user_id uuid, naam text, rol text)
language sql stable security definer set search_path to '' as $f$
  select l.user_id, coalesce(nullif(trim(pr.naam), ''), 'Collega'), l.rol
    from maps.leden l left join maps.profielen pr on pr.id = l.user_id
   where l.organisatie_id = p_org and l.actief
     and p_org in (select unnest(maps.mijn_organisaties('lezer')))
   order by 2;
$f$;
grant execute on function maps.org_collegas(uuid) to authenticated;
