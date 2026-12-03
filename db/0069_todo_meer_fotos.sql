-- To-do's: meerdere foto's (foto_paden). foto_pad blijft de eerste, voor oudere schermen.
alter table maps.opmerkingen add column if not exists foto_paden text[] not null default '{}';
update maps.opmerkingen set foto_paden = array[foto_pad] where foto_pad is not null and cardinality(foto_paden) = 0;

-- Foto's van een to-do wijzigen (toevoegen, tekenen, weghalen): bewerkers, de maker, of voor wie hij is.
create or replace function maps.todo_fotos(p_id uuid, p_paden text[])
returns boolean language plpgsql security definer set search_path = '' as $$
declare o maps.opmerkingen; mag boolean; pl uuid;
begin
  select * into o from maps.opmerkingen where id = p_id;
  if not found then return false; end if;
  pl := coalesce(o.plan_id, maps.item_plan(o.item_id));
  if not maps.plan_toegestaan(pl) then return false; end if;
  mag := o.organisatie_id = any (maps.mijn_organisaties('bewerker'))
      or (o.organisatie_id = any (maps.mijn_organisaties('lezer'))
          and (o.auteur_id = auth.uid()
               or exists (select 1 from maps.personen p where p.id = o.voor_persoon_id and p.user_id = auth.uid())));
  if not mag then raise exception 'Geen rechten op deze to-do.' using errcode = '42501'; end if;
  if exists (select 1 from unnest(coalesce(p_paden, '{}')) x where x not like pl::text || '/todo/%' or x like '%..%') then
    raise exception 'Ongeldig pad.';
  end if;
  update maps.opmerkingen set foto_paden = coalesce(p_paden, '{}'), foto_pad = (coalesce(p_paden, '{}'))[1] where id = p_id;
  return true;
end $$;
revoke all on function maps.todo_fotos(uuid, text[]) from public;
grant execute on function maps.todo_fotos(uuid, text[]) to authenticated;
