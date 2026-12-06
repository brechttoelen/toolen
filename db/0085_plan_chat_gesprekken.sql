-- Chat als gesprekken: antwoorden op een bericht en de collega's van het plan om een privégesprek mee te starten.
alter table maps.plan_chat add column if not exists antwoord_op uuid references maps.plan_chat(id) on delete set null;
create index if not exists plan_chat_plan_tijd on maps.plan_chat (plan_id, created_at desc);

-- Collega's van het plan (actieve leden van de organisatie): enkel id en naam, geen e-mailadres.
create or replace function maps.plan_leden(p_plan uuid)
returns table (user_id uuid, naam text)
language sql stable security definer set search_path = maps, public as $$
  select l.user_id, coalesce(nullif(trim(pr.naam), ''), 'Collega') as naam
  from maps.plannen p
  join maps.leden l on l.organisatie_id = p.organisatie_id and l.actief
  left join maps.profielen pr on pr.id = l.user_id
  where p.id = p_plan
    and maps.plan_toegestaan(p_plan)
    and p.organisatie_id in (select unnest(maps.mijn_organisaties('lezer')))
  order by 2;
$$;
revoke all on function maps.plan_leden(uuid) from public;
grant execute on function maps.plan_leden(uuid) to authenticated;
