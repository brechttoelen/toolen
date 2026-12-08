-- Een taak kan aan meerdere locaties hangen: taken.locatie blijft de eerste (ook voor openingsuren), taken.locaties
-- zijn de extra locaties of ruimtes (zelfde sleutels: 'loc:<id>' of 'ruimte:<id>'). De gedeelde link Locaties toont
-- de taak dan bij elk van die locaties; de link Planning geeft ze mee.
alter table maps.taken add column if not exists locaties text[] not null default '{}';
create index if not exists taken_locaties_idx on maps.taken using gin (locaties) where locaties <> '{}';

do $$
declare n text; f regprocedure;
begin
  select p.oid::regprocedure into f from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'maps' and p.proname = 'deel_link_locaties';
  n := pg_get_functiondef(f);
  if position('t.locaties && sleutels' in n) = 0 then
    n := replace(n, 't.locatie = any(sleutels)', '(t.locatie = any(sleutels) or t.locaties && sleutels)');
    n := replace(n, $a$'locatie', t.locatie, 'openingsuren', t.openingsuren$a$, $a$'locatie', t.locatie, 'locaties', to_jsonb(t.locaties), 'openingsuren', t.openingsuren$a$);
    if position('t.locaties && sleutels' in n) = 0 or position($a$'locaties', to_jsonb(t.locaties)$a$ in n) = 0 then raise exception 'deel_link_locaties: vervangen mislukt'; end if;
    execute n;
  end if;
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'maps' and p.proname = 'deel_link_planning' loop
    n := pg_get_functiondef(f);
    if position($a$'locaties', to_jsonb(t.locaties)$a$ in n) = 0 and position($a$'locatie', t.locatie,$a$ in n) > 0 then
      n := replace(n, $a$'locatie', t.locatie,$a$, $a$'locatie', t.locatie, 'locaties', to_jsonb(t.locaties),$a$);
      execute n;
    end if;
  end loop;
end $$;
