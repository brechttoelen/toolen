-- Deellinks vervallen standaard: 14 dagen na het einde van de wedstrijd, of 90 dagen na het maken als het plan geen datum heeft.
-- "Zonder einddatum" blijft mogelijk door de datum achteraf leeg te maken in Delen.
create or replace function maps.deellink_vervaldatum() returns trigger language plpgsql security definer set search_path = '' as $$
declare eind date;
begin
  if new.geldig_tot is null then
    select coalesce(p.wedstrijd_tot, p.wedstrijd_van) into eind from maps.plannen p where p.id = new.plan_id;
    new.geldig_tot := case when eind is not null then greatest(eind::timestamptz + interval '14 days', now() + interval '14 days') else now() + interval '90 days' end;
  end if;
  return new;
end $$;
revoke execute on function maps.deellink_vervaldatum() from public, anon, authenticated;
drop trigger if exists deel_links_vervaldatum on maps.deel_links;
create trigger deel_links_vervaldatum before insert on maps.deel_links for each row execute function maps.deellink_vervaldatum();

-- Bestaande links zonder einddatum: zelfde regel (nooit vroeger dan binnen 14 dagen).
update maps.deel_links d set geldig_tot = case when coalesce(p.wedstrijd_tot, p.wedstrijd_van) is not null
    then greatest(coalesce(p.wedstrijd_tot, p.wedstrijd_van)::timestamptz + interval '14 days', now() + interval '14 days')
    else now() + interval '90 days' end
  from maps.plannen p where p.id = d.plan_id and d.geldig_tot is null and d.ingetrokken_op is null;
