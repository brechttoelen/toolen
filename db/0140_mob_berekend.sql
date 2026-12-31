-- 0140: berekende capaciteit van de mobiliteit bewaren, voor de Hub (FLCS Hub live: parkings per zone).
-- De editor rekent per zone en per parking de plaatsen uit (opgegeven, geschat uit de oppervlakte of geteld uit getekende
-- wagens) en bewaart die samenvatting hier bij elke wijziging (components/maps/mobOpslag.js). De Hub leest ze met de
-- koppelsleutel (maps.hub_mob) en neemt precies die getallen over. Enkel aantallen, geen namen van personen.
-- Ook: maps.hub_lezen geeft de dagen, plaatsen_samen, opstap en ingang van velden.mob mee (stond al op de databank).

create table if not exists maps.mob_berekend (
  plan_id        uuid primary key references maps.plannen (id) on delete cascade,
  organisatie_id uuid not null,
  data           jsonb not null,
  berekend_op    timestamptz not null default now(),
  door           uuid default auth.uid()
);
comment on table maps.mob_berekend is 'Capaciteit van de mobiliteit zoals de editor ze berekent, per zone en parking per dag; gelezen door de Hub (0140).';
alter table maps.mob_berekend enable row level security;

drop policy if exists lezen on maps.mob_berekend;
create policy lezen on maps.mob_berekend for select to authenticated
  using (organisatie_id in (select unnest(maps.mijn_organisaties('lezer'))));
drop policy if exists schrijven on maps.mob_berekend;
create policy schrijven on maps.mob_berekend for all to authenticated
  using (organisatie_id in (select unnest(maps.mijn_organisaties('bewerker'))) or maps.plan_schrijven_mag(plan_id))
  with check (
    (organisatie_id in (select unnest(maps.mijn_organisaties('bewerker'))) or maps.plan_schrijven_mag(plan_id))
    and exists (select 1 from maps.plannen p where p.id = plan_id and p.organisatie_id = mob_berekend.organisatie_id));
grant select, insert, update on maps.mob_berekend to authenticated;

create or replace function maps.hub_mob(p_sleutel text, p_plan uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_org uuid := maps.koppeling_org(p_sleutel, 'hub');
begin
  if v_org is null then raise exception 'Ongeldige sleutel.' using errcode = '42501'; end if;
  return (select jsonb_build_object('data', m.data, 'berekend_op', m.berekend_op)
            from maps.mob_berekend m join maps.plannen p on p.id = m.plan_id
           where m.plan_id = p_plan and p.organisatie_id = v_org and p.verwijderd_op is null);
end $$;
revoke all on function maps.hub_mob(text, uuid) from public;
grant execute on function maps.hub_mob(text, uuid) to anon;

-- hub_lezen: dagen, plaatsen_samen, opstap en ingang (idempotent).
do $$
declare d text := pg_get_functiondef('maps.hub_lezen'::regproc);
begin
  if position('plaatsen_samen' in d) = 0 then
    d := replace(d, $r$'wijze', i.velden #>> '{mob,wijze}')$r$,
      $r$'wijze', i.velden #>> '{mob,wijze}', 'dagen', i.velden #> '{mob,dagen}', 'plaatsen_samen', i.velden #> '{mob,plaatsen_samen}',
                              'opstap', i.velden #>> '{mob,opstap}', 'ingang', i.velden #>> '{mob,ingang}')$r$);
    execute d;
  end if;
end $$;
