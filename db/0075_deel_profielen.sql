-- Eigen profielen voor gedeelde links, per organisatie: een naam en de opties die een link krijgt
-- (wat hij mag: notities, opmerkingen, attesten, materialen, pdf, stroom, planning, taal).
create table if not exists maps.deel_profielen (
  id uuid primary key default gen_random_uuid(),
  organisatie_id uuid not null references maps.organisaties(id) on delete cascade,
  naam text not null,
  opties jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists deel_profielen_org on maps.deel_profielen (organisatie_id);
alter table maps.deel_profielen enable row level security;
create policy lezen on maps.deel_profielen for select to authenticated using (organisatie_id in (select unnest(maps.mijn_organisaties('lezer'))));
create policy schrijven on maps.deel_profielen for all to authenticated
  using (organisatie_id in (select unnest(maps.mijn_organisaties('bewerker'))))
  with check (organisatie_id in (select unnest(maps.mijn_organisaties('bewerker'))));
grant select, insert, update, delete on maps.deel_profielen to authenticated;
