-- Personen automatisch aan hun account koppelen (zelfde e-mail, lid van dezelfde organisatie),
-- zodat "Voor mij" / "Mijn taken" werkt zonder handmatig koppelen.
create or replace function maps.koppel_persoon_account() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is null and new.email is not null then
    select u.id into new.user_id from auth.users u join maps.leden l on l.user_id = u.id and l.organisatie_id = new.organisatie_id
     where lower(u.email) = lower(trim(new.email)) limit 1;
  end if;
  return new;
end $$;
drop trigger if exists personen_koppel_account on maps.personen;
create trigger personen_koppel_account before insert or update of email on maps.personen for each row execute function maps.koppel_persoon_account();

create or replace function maps.koppel_lid_personen() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update maps.personen p set user_id = new.user_id from auth.users u
   where u.id = new.user_id and p.organisatie_id = new.organisatie_id and p.user_id is null and lower(trim(p.email)) = lower(u.email);
  return new;
end $$;
drop trigger if exists leden_koppel_personen on maps.leden;
create trigger leden_koppel_personen after insert on maps.leden for each row execute function maps.koppel_lid_personen();

-- Bestaande personen koppelen.
update maps.personen p set user_id = u.id from auth.users u join maps.leden l on l.user_id = u.id
 where p.user_id is null and l.organisatie_id = p.organisatie_id and lower(trim(p.email)) = lower(u.email);
