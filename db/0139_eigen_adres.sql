-- Digitale kaarten op een eigen domein, bijvoorbeeld map.ostend2027.com of map.ostend2027.com/vip.
-- In te stellen bij Digitale kaarten > Link en QR-code. Het domein zelf koppel je in Vercel en in de DNS.
alter table maps.bezoekerskaarten add column if not exists domein text, add column if not exists domein_pad text not null default '';
alter table maps.bezoekerskaarten drop constraint if exists bezoekerskaarten_domein_ok, drop constraint if exists bezoekerskaarten_domein_pad_ok;
alter table maps.bezoekerskaarten
  add constraint bezoekerskaarten_domein_ok check (domein is null or (length(domein) <= 190 and domein ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$' and domein !~ '(^|\.)(toolen\.be|vercel\.app)$')),
  add constraint bezoekerskaarten_domein_pad_ok check (domein_pad ~ '^([a-z0-9][a-z0-9-]{0,38})?$' and domein_pad not in ('k','kd','s','m','b','d','3d','api','fonts'));
create unique index if not exists bezoekerskaarten_domein_uniek on maps.bezoekerskaarten (domein, domein_pad) where domein is not null;

-- Eén domein hoort bij één organisatie: niemand kan een kaart zetten op het domein van een ander.
create or replace function maps.kaart_domein() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.domein is not null and exists (select 1 from maps.bezoekerskaarten b where b.domein = new.domein and b.organisatie_id <> new.organisatie_id) then
    raise exception 'domein bezet' using errcode = '23505';
  end if;
  return new;
end $$;
revoke all on function maps.kaart_domein() from public, anon, authenticated;
drop trigger if exists bezoekerskaarten_zdomein on maps.bezoekerskaarten;
create trigger bezoekerskaarten_zdomein before insert or update of domein, domein_pad on maps.bezoekerskaarten for each row execute function maps.kaart_domein();
