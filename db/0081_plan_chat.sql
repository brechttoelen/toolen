-- Chat per plan: korte berichten tussen wie in het plan werkt (live via Realtime, bewaard voor wie later binnenkomt).
create table if not exists maps.plan_chat (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references maps.plannen(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  naam text not null default '' check (char_length(naam) <= 120),
  tekst text not null check (char_length(tekst) between 1 and 2000),
  item_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists plan_chat_plan_tijd on maps.plan_chat (plan_id, created_at desc);
alter table maps.plan_chat enable row level security;

drop policy if exists "chat lezen" on maps.plan_chat;
create policy "chat lezen" on maps.plan_chat for select to authenticated
  using (maps.plan_toegestaan(plan_id) and (select p.organisatie_id from maps.plannen p where p.id = plan_id) in (select unnest(maps.mijn_organisaties('lezer'))));
drop policy if exists "chat schrijven" on maps.plan_chat;
create policy "chat schrijven" on maps.plan_chat for insert to authenticated
  with check (user_id = auth.uid() and maps.plan_toegestaan(plan_id) and (select p.organisatie_id from maps.plannen p where p.id = plan_id) in (select unnest(maps.mijn_organisaties('lezer'))));
drop policy if exists "chat eigen weg" on maps.plan_chat;
create policy "chat eigen weg" on maps.plan_chat for delete to authenticated using (user_id = auth.uid());

grant select, insert, delete on maps.plan_chat to authenticated;
revoke all on maps.plan_chat from anon;

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'maps' and tablename = 'plan_chat') then
    alter publication supabase_realtime add table maps.plan_chat;
  end if;
end $$;
