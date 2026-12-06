-- Chat: een bericht kan aan één persoon gericht zijn (aan). Enkel de afzender en de ontvanger zien het.
alter table maps.plan_chat add column if not exists aan uuid;
alter table maps.plan_chat add column if not exists aan_naam text check (char_length(aan_naam) <= 120);
drop policy if exists "chat lezen" on maps.plan_chat;
create policy "chat lezen" on maps.plan_chat for select to authenticated
  using ((aan is null or aan = auth.uid() or user_id = auth.uid()) and maps.plan_toegestaan(plan_id) and (select p.organisatie_id from maps.plannen p where p.id = plan_id) in (select unnest(maps.mijn_organisaties('lezer'))));
