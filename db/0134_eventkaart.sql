-- Eventkaart: kaart voor drukwerk en digitale bezoekerskaart (module 'eventkaart').
--
-- drukkaarten       een gestileerde kaart bij een plan (instellingen; de tekening zelf wordt in de browser gemaakt)
-- kaart_iconen      eigen iconen en lettertypen van de organisatie
-- bezoekerskaarten  de kaart achter de QR-code: instellingen, wandelwegen, info per plek, meldingen
-- kaart_publicaties wat bezoekers effectief zien. Enkel de server leest dit voor de publieke pagina.
-- bezoeker_zoek     anoniem geteld waar bezoekers op zoeken, per dag

create or replace function maps.module_ids()
returns text[] language sql immutable set search_path to ''
as $$
  select array['stroom','signalisatie','stelling','branding','veiligheid','binnen','groot','terrein','leveranciers','integraties','huisstijl','feedback','mobiel','fiche','stock','gridlab','crewdesk','hub','eventkaart'];
$$;
update maps.organisaties set modules = array_append(modules, 'eventkaart')
 where id in ('edeb100d-8573-47a7-800d-bb06f5fab944', '1f40db81-21ca-4acd-9e85-22844cf05598', 'dd992f4d-e7ae-48a6-9ce6-2e4de3277eae') and not ('eventkaart' = any (modules));

create table if not exists maps.drukkaarten (
  id              uuid primary key default gen_random_uuid(),
  organisatie_id  uuid not null references maps.organisaties(id) on delete cascade,
  plan_id         uuid not null references maps.plannen(id) on delete cascade,
  naam            text not null default 'Kaart' check (length(naam) between 1 and 120),
  instellingen    jsonb not null default '{}'::jsonb check (pg_column_size(instellingen) < 2000000),
  rev             integer not null default 1,
  aangemaakt_door uuid default auth.uid(),
  bewerkt_door    uuid default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists drukkaarten_plan on maps.drukkaarten (plan_id);
create index if not exists drukkaarten_org on maps.drukkaarten (organisatie_id);

create table if not exists maps.kaart_iconen (
  id              uuid primary key default gen_random_uuid(),
  organisatie_id  uuid not null references maps.organisaties(id) on delete cascade,
  soort           text not null default 'icoon' check (soort in ('icoon', 'lettertype')),
  sleutel         text not null check (sleutel ~ '^[a-z0-9][a-z0-9-]{0,60}$'),
  naam            text not null check (length(naam) between 1 and 80),
  categorie       text not null default 'Eigen',
  kleur           text,
  teken           text,
  gegevens        jsonb not null check (pg_column_size(gegevens) < 1500000),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (organisatie_id, sleutel)
);

create table if not exists maps.bezoekerskaarten (
  id              uuid primary key default gen_random_uuid(),
  organisatie_id  uuid not null references maps.organisaties(id) on delete cascade,
  plan_id         uuid not null references maps.plannen(id) on delete cascade,
  drukkaart_id    uuid references maps.drukkaarten(id) on delete set null,
  slug            text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$'),
  instellingen    jsonb not null default '{}'::jsonb check (pg_column_size(instellingen) < 2000000),
  wegen           jsonb not null default '[]'::jsonb check (jsonb_typeof(wegen) = 'array' and pg_column_size(wegen) < 2000000),
  rev             integer not null default 1,
  aangemaakt_door uuid default auth.uid(),
  bewerkt_door    uuid default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (plan_id)
);
create index if not exists bezoekerskaarten_org on maps.bezoekerskaarten (organisatie_id);
create index if not exists bezoekerskaarten_drukkaart on maps.bezoekerskaarten (drukkaart_id);

create table if not exists maps.kaart_publicaties (
  kaart_id        uuid primary key references maps.bezoekerskaarten(id) on delete cascade,
  organisatie_id  uuid not null references maps.organisaties(id) on delete cascade,
  plan_id         uuid not null references maps.plannen(id) on delete cascade,
  aan             boolean not null default true,
  versie          integer not null default 1,
  gegevens        jsonb not null check (pg_column_size(gegevens) < 6000000),
  meldingen       jsonb not null default '[]'::jsonb check (jsonb_typeof(meldingen) = 'array' and pg_column_size(meldingen) < 60000),
  gepubliceerd_op timestamptz not null default now(),
  gepubliceerd_door uuid default auth.uid(),
  updated_at      timestamptz not null default now()
);
create index if not exists kaart_publicaties_plan on maps.kaart_publicaties (plan_id);
create index if not exists kaart_publicaties_org on maps.kaart_publicaties (organisatie_id);

create table if not exists maps.bezoeker_zoek (
  kaart_id        uuid not null references maps.bezoekerskaarten(id) on delete cascade,
  organisatie_id  uuid not null references maps.organisaties(id) on delete cascade,
  plan_id         uuid not null references maps.plannen(id) on delete cascade,
  dag             date not null default current_date,
  woord           text not null check (length(woord) between 2 and 40),
  aantal          integer not null default 0,
  zonder          integer not null default 0,
  primary key (kaart_id, dag, woord)
);
create index if not exists bezoeker_zoek_plan on maps.bezoeker_zoek (plan_id);
create index if not exists bezoeker_zoek_org on maps.bezoeker_zoek (organisatie_id);

-- Zelfde rechten als de andere tabellen bij een plan: lezers kijken, bewerkers wijzigen, met de grens per event, plan en werkplek.
do $$
declare t text;
begin
  foreach t in array array['drukkaarten', 'bezoekerskaarten', 'kaart_publicaties', 'bezoeker_zoek', 'kaart_iconen'] loop
    execute format('alter table maps.%I enable row level security', t);
    execute format('revoke all on maps.%I from anon, authenticated', t);
    execute format('grant all on maps.%I to service_role', t);
    execute format('drop policy if exists lezen on maps.%I', t);
    execute format('create policy lezen on maps.%I for select to authenticated using (organisatie_id in (select unnest(maps.mijn_organisaties(''lezer''))))', t);
    execute format('drop policy if exists module_maken on maps.%I', t);
    execute format('drop policy if exists module_wijzigen on maps.%I', t);
    execute format('drop policy if exists schrijven on maps.%I', t);
    if t <> 'bezoeker_zoek' then
      execute format('grant select, insert, update, delete on maps.%I to authenticated', t);
      execute format('create policy schrijven on maps.%I for all to authenticated using (organisatie_id in (select unnest(maps.mijn_organisaties(''bewerker'')))) with check (organisatie_id in (select unnest(maps.mijn_organisaties(''bewerker''))))', t);
      execute format('create policy module_maken on maps.%I as restrictive for insert to authenticated with check (maps.org_heeft_module(organisatie_id, ''eventkaart''))', t);
      execute format('create policy module_wijzigen on maps.%I as restrictive for update to authenticated using (maps.org_heeft_module(organisatie_id, ''eventkaart''))', t);
      execute format('drop policy if exists werkplekken_maken on maps.%I', t);
      execute format('create policy werkplekken_maken on maps.%I as restrictive for insert to authenticated with check (maps.werkplek_mag(organisatie_id, null::text[]))', t);
      execute format('drop policy if exists werkplekken_wijzigen on maps.%I', t);
      execute format('create policy werkplekken_wijzigen on maps.%I as restrictive for update to authenticated using (maps.werkplek_mag(organisatie_id, null::text[]))', t);
      execute format('drop policy if exists werkplekken_wissen on maps.%I', t);
      execute format('create policy werkplekken_wissen on maps.%I as restrictive for delete to authenticated using (maps.werkplek_mag(organisatie_id, null::text[]))', t);
      execute format('drop trigger if exists %I on maps.%I', t || '_org', t);
      execute format('create trigger %I before insert on maps.%I for each row execute function maps.org_vullen()', t || '_org', t);
      execute format('drop trigger if exists %I on maps.%I', t || '_org_vast', t);
      execute format('create trigger %I before update on maps.%I for each row execute function maps.org_vast()', t || '_org_vast', t);
    else
      execute format('grant select on maps.%I to authenticated', t);
    end if;
    if t <> 'kaart_iconen' then
      execute format('drop policy if exists evenementen on maps.%I', t);
      execute format('create policy evenementen on maps.%I as restrictive for all to authenticated using (maps.plan_toegestaan(plan_id)) with check (maps.plan_toegestaan(plan_id))', t);
      execute format('drop policy if exists plan_toegang_maken on maps.%I', t);
      execute format('create policy plan_toegang_maken on maps.%I as restrictive for insert to authenticated with check (maps.plan_schrijven_mag(plan_id))', t);
      execute format('drop policy if exists plan_toegang_wijzigen on maps.%I', t);
      execute format('create policy plan_toegang_wijzigen on maps.%I as restrictive for update to authenticated using (maps.plan_schrijven_mag(plan_id)) with check (maps.plan_schrijven_mag(plan_id))', t);
      execute format('drop policy if exists plan_toegang_wissen on maps.%I', t);
      execute format('create policy plan_toegang_wissen on maps.%I as restrictive for delete to authenticated using (maps.plan_schrijven_mag(plan_id))', t);
    end if;
  end loop;
end $$;

-- Een kaart en haar publicatie horen altijd bij hetzelfde plan; een kaart verhuist niet van plan.
create or replace function maps.eventkaart_plan() returns trigger language plpgsql security definer set search_path to ''
as $$
declare p uuid;
begin
  if tg_op = 'UPDATE' and new.plan_id is distinct from old.plan_id then raise exception 'Een kaart kan niet van plan veranderen.' using errcode = '42501'; end if;
  if tg_table_name = 'kaart_publicaties' then
    select plan_id into p from maps.bezoekerskaarten where id = new.kaart_id;
    if p is distinct from new.plan_id then raise exception 'Deze publicatie hoort bij een ander plan.' using errcode = '42501'; end if;
  elsif new.drukkaart_id is not null then
    select plan_id into p from maps.drukkaarten where id = new.drukkaart_id;
    if p is distinct from new.plan_id then raise exception 'Deze drukkaart hoort bij een ander plan.' using errcode = '42501'; end if;
  end if;
  return new;
end $$;
revoke all on function maps.eventkaart_plan() from public, anon, authenticated;
drop trigger if exists kaart_publicaties_plan_vast on maps.kaart_publicaties;
create trigger kaart_publicaties_plan_vast before insert or update on maps.kaart_publicaties for each row execute function maps.eventkaart_plan();
drop trigger if exists bezoekerskaarten_plan_vast on maps.bezoekerskaarten;
create trigger bezoekerskaarten_plan_vast before insert or update on maps.bezoekerskaarten for each row execute function maps.eventkaart_plan();

-- Zoekwoorden tellen (enkel de server, geen gegevens over de bezoeker). Hoogstens 3000 verschillende woorden per dag.
create or replace function maps.zoek_tellen(p_slug text, p_woorden jsonb) returns void language plpgsql security definer set search_path to ''
as $$
declare k maps.bezoekerskaarten%rowtype; v_n integer;
begin
  if jsonb_typeof(p_woorden) <> 'array' or jsonb_array_length(p_woorden) > 20 then return; end if;
  select b.* into k from maps.bezoekerskaarten b join maps.kaart_publicaties p on p.kaart_id = b.id and p.aan where b.slug = p_slug;
  if not found then return; end if;
  select count(*) into v_n from maps.bezoeker_zoek where kaart_id = k.id and dag = current_date;
  insert into maps.bezoeker_zoek (kaart_id, organisatie_id, plan_id, woord, aantal, zonder)
  select k.id, k.organisatie_id, k.plan_id, x.w, 1, max(x.z) from (
    select left(lower(btrim(e ->> 'w')), 40) as w, case when coalesce((e ->> 'n')::boolean, false) then 1 else 0 end as z from jsonb_array_elements(p_woorden) e where jsonb_typeof(e) = 'object'
  ) x where length(x.w) between 2 and 40 and (v_n < 3000 or exists (select 1 from maps.bezoeker_zoek q where q.kaart_id = k.id and q.dag = current_date and q.woord = x.w))
  group by x.w
  on conflict (kaart_id, dag, woord) do update set aantal = maps.bezoeker_zoek.aantal + 1, zonder = maps.bezoeker_zoek.zonder + excluded.zonder;
end $$;
revoke all on function maps.zoek_tellen(text, jsonb) from public, anon, authenticated;
grant execute on function maps.zoek_tellen(text, jsonb) to service_role;
