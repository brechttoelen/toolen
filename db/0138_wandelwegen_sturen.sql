-- Bezoekers sturen: vaste routes met een kleur, en de stand van een weg op de dag zelf (open, druk of dicht).
-- De stand staat bij de meldingen: hij werkt meteen, zonder nieuwe versie van de kaart.
alter table maps.wandelwegen add column if not exists routes jsonb not null default '[]'::jsonb;
alter table maps.wandelwegen drop constraint if exists wandelwegen_routes_check;
alter table maps.wandelwegen add constraint wandelwegen_routes_check check (jsonb_typeof(routes) = 'array' and pg_column_size(routes) < 200000);
alter table maps.kaart_meldingen add column if not exists wegen jsonb not null default '{}'::jsonb;
alter table maps.kaart_meldingen drop constraint if exists kaart_meldingen_wegen_check;
alter table maps.kaart_meldingen add constraint kaart_meldingen_wegen_check check (jsonb_typeof(wegen) = 'object' and pg_column_size(wegen) < 60000);

-- Eén weg tegelijk, in één stap: twee mensen die elk een andere weg dichtzetten, overschrijven elkaar niet, en het
-- versienummer van de meldingen blijft gelijk. Werkt met de rechten van wie aangemeld is (geen security definer).
create or replace function maps.zet_wegstand(p_plan uuid, p_weg text, p_stand text, p_tot timestamptz default null) returns jsonb language plpgsql set search_path to ''
as $$
declare v jsonb;
begin
  if p_weg is null or p_weg !~ '^[A-Za-z0-9_-]{1,40}$' then raise exception 'Onbekende weg' using errcode = '22023'; end if;
  if p_stand is not null and p_stand not in ('open', 'druk', 'dicht') then raise exception 'Onbekende stand' using errcode = '22023'; end if;
  insert into maps.kaart_meldingen (plan_id) values (p_plan) on conflict (plan_id) do nothing;
  update maps.kaart_meldingen m set wegen = case when p_stand is null then m.wegen - p_weg else m.wegen || jsonb_build_object(p_weg, jsonb_strip_nulls(jsonb_build_object('s', p_stand, 'tot', p_tot, 'op', now()))) end where m.plan_id = p_plan returning m.wegen into v;
  if v is null then raise exception 'Geen rechten om deze weg te wijzigen' using errcode = '42501'; end if;
  return v;
end $$;
revoke all on function maps.zet_wegstand(uuid, text, text, timestamptz) from public, anon;
grant execute on function maps.zet_wegstand(uuid, text, text, timestamptz) to authenticated, service_role;
notify pgrst, 'reload schema';
