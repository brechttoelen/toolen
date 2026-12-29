-- Meerdere digitale kaarten per plan (bezoekers, VIP, pers, ...), elk met een eigen adres en eventueel een toegangscode.
--
-- wandelwegen      één keer getekend per plan, voor alle digitale kaarten
-- kaart_meldingen  meldingen per plan; elke melding geldt voor alle kaarten of enkel voor gekozen kaarten
-- kaart_pogingen   teller tegen het raden van toegangscodes (enkel de server; geen leesbaar IP-adres)

alter table maps.bezoekerskaarten drop constraint if exists bezoekerskaarten_plan_id_key;
create index if not exists bezoekerskaarten_plan on maps.bezoekerskaarten (plan_id);
alter table maps.bezoekerskaarten add column if not exists naam text not null default 'Bezoekers' check (length(naam) between 1 and 60);
alter table maps.bezoekerskaarten add column if not exists toegangscode text check (toegangscode is null or (toegangscode ~ '^[A-Za-z0-9-]{6,40}$' and length(replace(toegangscode, '-', '')) >= 6));
alter table maps.bezoekerskaarten add column if not exists toegang_sleutel text not null default encode(extensions.gen_random_bytes(20), 'hex');

create table if not exists maps.wandelwegen (
  id              uuid primary key default gen_random_uuid(),
  organisatie_id  uuid not null references maps.organisaties(id) on delete cascade,
  plan_id         uuid not null unique references maps.plannen(id) on delete cascade,
  wegen           jsonb not null default '[]'::jsonb check (jsonb_typeof(wegen) = 'array' and pg_column_size(wegen) < 2000000),
  rev             integer not null default 1,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists wandelwegen_org on maps.wandelwegen (organisatie_id);
create table if not exists maps.kaart_meldingen (
  id              uuid primary key default gen_random_uuid(),
  organisatie_id  uuid not null references maps.organisaties(id) on delete cascade,
  plan_id         uuid not null unique references maps.plannen(id) on delete cascade,
  meldingen       jsonb not null default '[]'::jsonb check (jsonb_typeof(meldingen) = 'array' and pg_column_size(meldingen) < 60000),
  rev             integer not null default 1,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists kaart_meldingen_org on maps.kaart_meldingen (organisatie_id);

-- Zelfde rechten als de andere tabellen van de eventkaart (0134).
do $$
declare t text;
begin
  foreach t in array array['wandelwegen', 'kaart_meldingen'] loop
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

drop trigger if exists wandelwegen_plan_vast on maps.wandelwegen;
create trigger wandelwegen_plan_vast before update on maps.wandelwegen for each row execute function maps.expo_plan_vast();
drop trigger if exists kaart_meldingen_plan_vast on maps.kaart_meldingen;
create trigger kaart_meldingen_plan_vast before update on maps.kaart_meldingen for each row execute function maps.expo_plan_vast();

-- De sleutel staat in het cookie van wie de juiste code gaf. Een andere code maakt een nieuwe sleutel: iedereen moet dan
-- opnieuw de code geven. Een gebruiker kan de sleutel nooit zelf kiezen.
create or replace function maps.kaart_sleutel() returns trigger language plpgsql set search_path to ''
as $$
begin
  if tg_op = 'INSERT' or new.toegangscode is distinct from old.toegangscode then new.toegang_sleutel := encode(extensions.gen_random_bytes(20), 'hex'); else new.toegang_sleutel := old.toegang_sleutel; end if;
  return new;
end $$;
revoke all on function maps.kaart_sleutel() from public, anon, authenticated;
drop trigger if exists bezoekerskaarten_sleutel on maps.bezoekerskaarten;
create trigger bezoekerskaarten_sleutel before insert or update on maps.bezoekerskaarten for each row execute function maps.kaart_sleutel();

create table if not exists maps.kaart_pogingen (
  kaart_id  uuid not null references maps.bezoekerskaarten(id) on delete cascade,
  wie       text not null check (length(wie) <= 64),
  venster   timestamptz not null,
  aantal    integer not null default 0,
  primary key (kaart_id, wie, venster)
);
create index if not exists kaart_pogingen_venster on maps.kaart_pogingen (venster);
alter table maps.kaart_pogingen enable row level security;
revoke all on maps.kaart_pogingen from anon, authenticated;
grant all on maps.kaart_pogingen to service_role;

-- Code nakijken. Hoogstens dertig foute pogingen per tien minuten vanaf hetzelfde netwerk; juiste codes tellen niet mee,
-- want op een event delen veel mensen één netwerk. Hoofdletters, spaties en streepjes maken niet uit.
create or replace function maps.kaart_open(p_slug text, p_code text, p_wie text) returns jsonb language plpgsql security definer set search_path to ''
as $$
declare k maps.bezoekerskaarten%rowtype; v timestamptz := date_bin('10 minutes', now(), '2026-01-01'); n integer;
begin
  select b.* into k from maps.bezoekerskaarten b join maps.kaart_publicaties p on p.kaart_id = b.id and p.aan where b.slug = p_slug;
  if not found or k.toegangscode is null then return jsonb_build_object('status', 'geen'); end if;
  delete from maps.kaart_pogingen where venster < now() - interval '1 day';
  insert into maps.kaart_pogingen as q (kaart_id, wie, venster, aantal) values (k.id, left(p_wie, 64), v, 1)
    on conflict (kaart_id, wie, venster) do update set aantal = q.aantal + 1 returning q.aantal into n;
  if n > 30 then return jsonb_build_object('status', 'wacht'); end if;
  if lower(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) <> lower(regexp_replace(k.toegangscode, '[^A-Za-z0-9]', '', 'g')) then return jsonb_build_object('status', 'fout'); end if;
  update maps.kaart_pogingen q set aantal = q.aantal - 1 where q.kaart_id = k.id and q.wie = left(p_wie, 64) and q.venster = v;
  return jsonb_build_object('status', 'ok', 'id', k.id, 'sleutel', k.toegang_sleutel);
end $$;
revoke all on function maps.kaart_open(text, text, text) from public, anon, authenticated;
grant execute on function maps.kaart_open(text, text, text) to service_role;

-- De invulpagina van een standhouder neemt taal en kleur van de eerste kaart van het plan.
create or replace function maps.stand_fiche(p_token text) returns jsonb language sql stable security definer set search_path to ''
as $$
  select jsonb_build_object('naam', s.naam, 'nummer', s.nummer, 'gegevens', s.gegevens - 'intern', 'voorstel', s.voorstel, 'status', s.voorstel_status, 'boodschap', s.boodschap,
    'event', p.naam, 'van', p.wedstrijd_van, 'totdag', p.wedstrijd_tot, 'tot', x.instellingen ->> 'tot', 'uitleg', x.instellingen -> 'uitleg',
    'talen', coalesce(b.instellingen -> 'talen', '["nl", "en", "fr"]'::jsonb), 'accent', b.instellingen ->> 'accent',
    'open', s.link_aan and coalesce((nullif(x.instellingen ->> 'tot', ''))::date >= (now() at time zone 'Europe/Brussels')::date, true))
  from maps.standhouders s join maps.plannen p on p.id = s.plan_id left join maps.expozones x on x.plan_id = s.plan_id left join lateral (select q.instellingen from maps.bezoekerskaarten q where q.plan_id = s.plan_id order by q.created_at limit 1) b on true
  where s.token = p_token and s.link_aan and maps.org_heeft_module(s.organisatie_id, 'eventkaart');
$$;
revoke all on function maps.stand_fiche(text) from public, anon, authenticated;
grant execute on function maps.stand_fiche(text) to service_role;

