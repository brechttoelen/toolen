-- Expozone: standhouders bij een plan (module 'eventkaart').
--
-- expozones     instellingen van de expozone: naam, categorieën, uiterste datum om in te vullen
-- standhouders  één rij per standhouder: nummer, naam, plaats in het plan, gegevens, en wat hij zelf doorstuurt (voorstel)
--
-- Een standhouder vult zijn gegevens in via een geheime link (/s/<token>). Enkel de server leest en schrijft daarvoor, via
-- de drie functies onderaan. Een voorstel wordt nooit vanzelf openbaar: een bewerker keurt het eerst goed.

create table if not exists maps.expozones (
  id              uuid primary key default gen_random_uuid(),
  organisatie_id  uuid not null references maps.organisaties(id) on delete cascade,
  plan_id         uuid not null unique references maps.plannen(id) on delete cascade,
  instellingen    jsonb not null default '{}'::jsonb check (jsonb_typeof(instellingen) = 'object' and pg_column_size(instellingen) < 200000),
  rev             integer not null default 1,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists expozones_org on maps.expozones (organisatie_id);

create table if not exists maps.standhouders (
  id              uuid primary key default gen_random_uuid(),
  organisatie_id  uuid not null references maps.organisaties(id) on delete cascade,
  plan_id         uuid not null references maps.plannen(id) on delete cascade,
  nummer          text not null default '' check (length(nummer) <= 12),
  naam            text not null check (length(naam) between 1 and 120),
  categorie       text not null default '' check (length(categorie) <= 40),
  items           uuid[] not null default '{}' check (cardinality(items) <= 60),
  plaats          jsonb check (plaats is null or jsonb_typeof(plaats) = 'array'),
  gegevens        jsonb not null default '{}'::jsonb check (jsonb_typeof(gegevens) = 'object' and pg_column_size(gegevens) < 60000),
  contact         text not null default '' check (length(contact) <= 120),
  email           text not null default '' check (length(email) <= 200),
  op_kaart        boolean not null default true,
  op_druk         boolean not null default true,
  volgorde        integer not null default 0,
  token           text not null unique default encode(extensions.gen_random_bytes(20), 'hex') check (token ~ '^[0-9a-f]{40}$'),
  link_aan        boolean not null default true,
  voorstel        jsonb check (voorstel is null or (jsonb_typeof(voorstel) = 'object' and pg_column_size(voorstel) < 60000)),
  voorstel_op     timestamptz,
  voorstel_status text check (voorstel_status in ('ingezonden', 'teruggestuurd', 'goedgekeurd')),
  boodschap       text not null default '' check (length(boodschap) <= 1000),
  fotos_geteld    integer not null default 0,
  rev             integer not null default 1,
  aangemaakt_door uuid default auth.uid(),
  bewerkt_door    uuid default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists standhouders_plan on maps.standhouders (plan_id);
create index if not exists standhouders_org on maps.standhouders (organisatie_id);

-- Zelfde rechten als de andere tabellen van de eventkaart (0134).
do $$
declare t text;
begin
  foreach t in array array['expozones', 'standhouders'] loop
    execute format('alter table maps.%I enable row level security', t);
    execute format('revoke all on maps.%I from anon, authenticated', t);
    execute format('grant all on maps.%I to service_role', t);
    execute format('grant select, insert, update, delete on maps.%I to authenticated', t);
    execute format('drop policy if exists lezen on maps.%I', t);
    execute format('create policy lezen on maps.%I for select to authenticated using (organisatie_id in (select unnest(maps.mijn_organisaties(''lezer''))))', t);
    execute format('drop policy if exists schrijven on maps.%I', t);
    execute format('create policy schrijven on maps.%I for all to authenticated using (organisatie_id in (select unnest(maps.mijn_organisaties(''bewerker'')))) with check (organisatie_id in (select unnest(maps.mijn_organisaties(''bewerker''))))', t);
    execute format('drop policy if exists module_maken on maps.%I', t);
    execute format('create policy module_maken on maps.%I as restrictive for insert to authenticated with check (maps.org_heeft_module(organisatie_id, ''eventkaart''))', t);
    execute format('drop policy if exists module_wijzigen on maps.%I', t);
    execute format('create policy module_wijzigen on maps.%I as restrictive for update to authenticated using (maps.org_heeft_module(organisatie_id, ''eventkaart''))', t);
    execute format('drop policy if exists werkplekken_maken on maps.%I', t);
    execute format('create policy werkplekken_maken on maps.%I as restrictive for insert to authenticated with check (maps.werkplek_mag(organisatie_id, null::text[]))', t);
    execute format('drop policy if exists werkplekken_wijzigen on maps.%I', t);
    execute format('create policy werkplekken_wijzigen on maps.%I as restrictive for update to authenticated using (maps.werkplek_mag(organisatie_id, null::text[]))', t);
    execute format('drop policy if exists werkplekken_wissen on maps.%I', t);
    execute format('create policy werkplekken_wissen on maps.%I as restrictive for delete to authenticated using (maps.werkplek_mag(organisatie_id, null::text[]))', t);
    execute format('drop policy if exists evenementen on maps.%I', t);
    execute format('create policy evenementen on maps.%I as restrictive for all to authenticated using (maps.plan_toegestaan(plan_id)) with check (maps.plan_toegestaan(plan_id))', t);
    execute format('drop policy if exists plan_toegang_maken on maps.%I', t);
    execute format('create policy plan_toegang_maken on maps.%I as restrictive for insert to authenticated with check (maps.plan_schrijven_mag(plan_id))', t);
    execute format('drop policy if exists plan_toegang_wijzigen on maps.%I', t);
    execute format('create policy plan_toegang_wijzigen on maps.%I as restrictive for update to authenticated using (maps.plan_schrijven_mag(plan_id)) with check (maps.plan_schrijven_mag(plan_id))', t);
    execute format('drop policy if exists plan_toegang_wissen on maps.%I', t);
    execute format('create policy plan_toegang_wissen on maps.%I as restrictive for delete to authenticated using (maps.plan_schrijven_mag(plan_id))', t);
    execute format('drop trigger if exists %I on maps.%I', t || '_org', t);
    execute format('create trigger %I before insert on maps.%I for each row execute function maps.org_vullen()', t || '_org', t);
    execute format('drop trigger if exists %I on maps.%I', t || '_org_vast', t);
    execute format('create trigger %I before update on maps.%I for each row execute function maps.org_vast()', t || '_org_vast', t);
  end loop;
end $$;

-- Een standhouder verhuist niet van plan.
create or replace function maps.expo_plan_vast() returns trigger language plpgsql set search_path to ''
as $$ begin if new.plan_id is distinct from old.plan_id then raise exception 'Dit kan niet van plan veranderen.' using errcode = '42501'; end if; return new; end $$;
revoke all on function maps.expo_plan_vast() from public, anon, authenticated;
drop trigger if exists standhouders_plan_vast on maps.standhouders;
create trigger standhouders_plan_vast before update on maps.standhouders for each row execute function maps.expo_plan_vast();
drop trigger if exists expozones_plan_vast on maps.expozones;
create trigger expozones_plan_vast before update on maps.expozones for each row execute function maps.expo_plan_vast();

-- Wat de standhouder via zijn link te zien krijgt. Nooit contactgegevens of de id's van het plan.
create or replace function maps.stand_fiche(p_token text) returns jsonb language sql stable security definer set search_path to ''
as $$
  select jsonb_build_object('naam', s.naam, 'nummer', s.nummer, 'gegevens', s.gegevens - 'intern', 'voorstel', s.voorstel, 'status', s.voorstel_status, 'boodschap', s.boodschap,
    'event', p.naam, 'van', p.wedstrijd_van, 'totdag', p.wedstrijd_tot, 'tot', x.instellingen ->> 'tot', 'uitleg', x.instellingen -> 'uitleg',
    'talen', coalesce(b.instellingen -> 'talen', '["nl", "en", "fr"]'::jsonb), 'accent', b.instellingen ->> 'accent',
    'open', s.link_aan and coalesce((nullif(x.instellingen ->> 'tot', ''))::date >= (now() at time zone 'Europe/Brussels')::date, true))
  from maps.standhouders s join maps.plannen p on p.id = s.plan_id left join maps.expozones x on x.plan_id = s.plan_id left join maps.bezoekerskaarten b on b.plan_id = s.plan_id
  where s.token = p_token and s.link_aan and maps.org_heeft_module(s.organisatie_id, 'eventkaart');
$$;
revoke all on function maps.stand_fiche(text) from public, anon, authenticated;
grant execute on function maps.stand_fiche(text) to service_role;

create or replace function maps.stand_insturen(p_token text, p_voorstel jsonb) returns boolean language plpgsql security definer set search_path to ''
as $$
begin
  if jsonb_typeof(p_voorstel) <> 'object' or not coalesce((maps.stand_fiche(p_token) ->> 'open')::boolean, false) then return false; end if;
  update maps.standhouders set voorstel = p_voorstel, voorstel_op = now(), voorstel_status = 'ingezonden' where token = p_token;
  return found;
end $$;
revoke all on function maps.stand_insturen(text, jsonb) from public, anon, authenticated;
grant execute on function maps.stand_insturen(text, jsonb) to service_role;

-- Een foto opladen mag enkel zolang de link open is, en hoogstens veertig keer per standhouder. Geeft het plan terug.
create or replace function maps.stand_foto_mag(p_token text) returns uuid language plpgsql security definer set search_path to ''
as $$
declare v uuid;
begin
  if not coalesce((maps.stand_fiche(p_token) ->> 'open')::boolean, false) then return null; end if;
  update maps.standhouders set fotos_geteld = fotos_geteld + 1 where token = p_token and fotos_geteld < 40 returning plan_id into v;
  return v;
end $$;
revoke all on function maps.stand_foto_mag(text) from public, anon, authenticated;
grant execute on function maps.stand_foto_mag(text) to service_role;
