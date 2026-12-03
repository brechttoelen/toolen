-- Eventdag op de gsm: to-do's zijn meldingen met een paar extra velden.
--   taak_id         de taak waar de to-do bij hoort (optioneel)
--   voor_persoon_id voor wie de to-do is (optioneel; leeg = voor het team)
--   foto_pad        foto in de opslag (bucket van de app)
--   dag             dag waarop het moet gebeuren (optioneel)
--   klaar_op/door   wanneer en door wie afgevinkt
alter table maps.opmerkingen
  add column if not exists taak_id uuid references maps.taken(id) on delete set null,
  add column if not exists voor_persoon_id uuid references maps.personen(id) on delete set null,
  add column if not exists foto_pad text,
  add column if not exists dag date,
  add column if not exists klaar_op timestamptz,
  add column if not exists klaar_door uuid;
create index if not exists opmerkingen_taak_idx on maps.opmerkingen (taak_id);
create index if not exists opmerkingen_plan_idx on maps.opmerkingen (plan_id);

-- Afvinken: bewerkers altijd; lezers wat ze zelf maakten of wat voor hen is.
create or replace function maps.todo_status(p_id uuid, p_status text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare o maps.opmerkingen; mag boolean;
begin
  if p_status not in ('open', 'opgelost') then raise exception 'Onbekende status %', p_status; end if;
  select * into o from maps.opmerkingen where id = p_id;
  if not found then return false; end if;
  if not maps.plan_toegestaan(coalesce(o.plan_id, maps.item_plan(o.item_id))) then return false; end if;
  mag := o.organisatie_id = any (maps.mijn_organisaties('bewerker'))
      or (o.organisatie_id = any (maps.mijn_organisaties('lezer'))
          and (o.auteur_id = auth.uid()
               or exists (select 1 from maps.personen p where p.id = o.voor_persoon_id and p.user_id = auth.uid())));
  if not mag then raise exception 'Geen rechten op deze to-do.' using errcode = '42501'; end if;
  update maps.opmerkingen
     set status = p_status,
         klaar_op = case when p_status = 'opgelost' then now() end,
         klaar_door = case when p_status = 'opgelost' then auth.uid() end
   where id = p_id;
  return true;
end $$;
revoke all on function maps.todo_status(uuid, text) from public;
grant execute on function maps.todo_status(uuid, text) to authenticated;

-- Deellink van een persoon (ploeg zonder account): ook het id van de taakdag en de plaats,
-- zodat de ploeg een taak klaar kan melden.
create or replace function maps.deel_link_taken(p_token text)
returns jsonb language sql stable security definer set search_path = '' as $$
  with d as (
    select d.* from maps.deel_links d
     where p_token is not null and length(p_token) >= 20 and d.token = p_token
       and d.ingetrokken_op is null and (d.geldig_tot is null or d.geldig_tot > now())
       and d.persoon_id is not null and maps.org_deelbaar(d.organisatie_id))
  select jsonb_build_object(
    'persoon', (select p.naam from maps.personen p join d on d.persoon_id = p.id),
    'rol', (select r.rol from maps.site_rollen r join d on d.persoon_id = r.persoon_id and d.plan_id = r.plan_id),
    'wedstrijd_van', (select pl.wedstrijd_van from maps.plannen pl join d on d.plan_id = pl.id),
    'wedstrijd_tot', (select pl.wedstrijd_tot from maps.plannen pl join d on d.plan_id = pl.id),
    'taken', coalesce((
      select jsonb_agg(jsonb_build_object('id', td.id, 'titel', t.titel, 'info', t.info, 'waar', t.waar_tekst, 'anker', td.anker, 'dag', td.dag,
                                          'uur_van', td.uur_van, 'uur_tot', td.uur_tot, 'status', td.status) order by td.anker desc, td.dag, td.uur_van nulls last)
        from d join maps.taak_dagen td on td.plan_id = d.plan_id
        join maps.taken t on t.id = td.taak_id
       where td.uitvoerder_persoon_id = d.persoon_id or t.wie_persoon_id = d.persoon_id), '[]'::jsonb))
  from d;
$$;

create or replace function maps.deel_link_taakdag_status(p_token text, p_id uuid, p_status text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare dl maps.deel_links; td maps.taak_dagen; t maps.taken;
begin
  if p_status not in ('open', 'klaar') then raise exception 'Onbekende status %', p_status; end if;
  select * into dl from maps.deel_links d
   where p_token is not null and length(p_token) >= 20 and d.token = p_token
     and d.ingetrokken_op is null and (d.geldig_tot is null or d.geldig_tot > now())
     and d.persoon_id is not null and maps.org_deelbaar(d.organisatie_id);
  if not found then return false; end if;
  select * into td from maps.taak_dagen where id = p_id and plan_id = dl.plan_id;
  if not found then return false; end if;
  select * into t from maps.taken where id = td.taak_id;
  if not (td.uitvoerder_persoon_id = dl.persoon_id or t.wie_persoon_id = dl.persoon_id) then return false; end if;
  update maps.taak_dagen
     set status = p_status, klaar_op = case when p_status = 'klaar' then now() end, klaar_door = null
   where id = p_id;
  return true;
end $$;
revoke all on function maps.deel_link_taakdag_status(text, uuid, text) from public;
grant execute on function maps.deel_link_taakdag_status(text, uuid, text) to anon, authenticated;

-- Flanders Classics: de gsm-app aan (de Eventdag gebruikt de fiche én de gsm-app).
update maps.organisaties set modules = array_append(modules, 'mobiel') where slug = 'flcs' and not ('mobiel' = any(modules));
