-- Stroomnoden: een stroompunt is een plek waar stroom vandaan komt (generatorset, vaste aansluiting of nog te
-- bepalen). Het bestaat los van de kaart, zodat de noden al naar de leverancier kunnen voor het plan af is.
-- Een binnenlocatie is een stroompunt met een locatie uit de fiche (locatie = 'loc:<id>' of 'ruimte:<id>').
create table if not exists maps.stroompunten (
  id uuid primary key default gen_random_uuid(),
  organisatie_id uuid not null references maps.organisaties(id) on delete cascade,
  plan_id uuid not null references maps.plannen(id) on delete cascade,
  code text check (code is null or char_length(code) <= 8),   -- letter in de lijst en in de PDF (A, B, …); blijft staan als er een punt wegvalt
  naam text not null default '' check (char_length(naam) <= 200),
  soort text not null default 'onbepaald' check (soort in ('opwekking', 'vast', 'onbepaald')),
  locatie text,                                   -- binnenlocatie: sleutel van een gebouw of ruimte
  kva numeric check (kva is null or kva >= 0),    -- inschatting door de organisator
  aansluiting text,                               -- vaste aansluiting: bv. CEE 63 A 3F
  waar text,                                      -- waar de aansluiting of de opstelling zit
  bijtanken boolean,                              -- bereikbaar om bij te tanken; null = niet ingevuld
  samenstelling jsonb not null default '[]'::jsonb check (jsonb_typeof(samenstelling) = 'array'),  -- [{id, soort, waarde}]
  draaitijd jsonb not null default '[]'::jsonb check (jsonb_typeof(draaitijd) = 'array'),          -- [{id, anker, dag, van, tot}]
  verbruikers jsonb not null default '[]'::jsonb check (jsonb_typeof(verbruikers) = 'array'),      -- in de fiche ingevoerd: [{id, naam, aansluiting, kw, uren}]
  materiaal jsonb not null default '[]'::jsonb check (jsonb_typeof(materiaal) = 'array'),          -- [{id, naam, aantal}]
  opmerking text,
  leverancier_id uuid references maps.leveranciers(id) on delete set null,
  item_id uuid references maps.items(id) on delete set null,   -- de bron of aansluiting op de kaart, zodra geplaatst
  status text not null default 'concept' check (status in ('concept', 'verstuurd', 'bevestigd')),
  volgorde integer not null default 0,
  aangemaakt_door uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists stroompunten_plan on maps.stroompunten (plan_id, volgorde);
alter table maps.stroompunten enable row level security;

drop trigger if exists stroompunten_org on maps.stroompunten;
create trigger stroompunten_org before insert on maps.stroompunten for each row execute function maps.org_vullen();
drop trigger if exists stroompunten_org_vast on maps.stroompunten;
create trigger stroompunten_org_vast before update on maps.stroompunten for each row execute function maps.org_vast();
drop trigger if exists stroompunten_updated on maps.stroompunten;
create trigger stroompunten_updated before update on maps.stroompunten for each row execute function maps.zet_updated_at();

-- Zelfde rechten als de andere tabellen van de fiche.
drop policy if exists "lezen" on maps.stroompunten;
create policy "lezen" on maps.stroompunten for select
  using (organisatie_id in (select unnest(maps.mijn_organisaties('lezer'))));
drop policy if exists "schrijven" on maps.stroompunten;
create policy "schrijven" on maps.stroompunten for all
  using (organisatie_id in (select unnest(maps.mijn_organisaties('bewerker'))))
  with check (organisatie_id in (select unnest(maps.mijn_organisaties('bewerker'))));
drop policy if exists "evenementen" on maps.stroompunten;
create policy "evenementen" on maps.stroompunten as restrictive for all
  using (maps.plan_toegestaan(plan_id)) with check (maps.plan_toegestaan(plan_id));
drop policy if exists "module_maken" on maps.stroompunten;
create policy "module_maken" on maps.stroompunten as restrictive for insert
  with check (maps.org_heeft_module(organisatie_id, 'fiche'));
drop policy if exists "module_wijzigen" on maps.stroompunten;
create policy "module_wijzigen" on maps.stroompunten as restrictive for update
  using (maps.org_heeft_module(organisatie_id, 'fiche'));
drop policy if exists "module_wissen" on maps.stroompunten;
create policy "module_wissen" on maps.stroompunten as restrictive for delete
  using (maps.org_heeft_module(organisatie_id, 'fiche'));

grant select, insert, update, delete on maps.stroompunten to authenticated;
revoke all on maps.stroompunten from anon;
