-- Deellink met de contactenlijst van een site (opties.contacten), zonder login.
-- opties.contacten = { categorieen: [..] | null (alles), enkel_sleutel: bool }
-- Firma's: leveranciers op de site, uitvoerders van taken, partners (instellingen.contacten_extra)
-- en de firma's van mensen in het siteteam. Ons team: mensen in site_rollen zonder firma of van de eigen organisatie.
-- Enkel wat de link toont, gaat over de lijn: gefilterd op categorie en sleutelcontacten.
create or replace function maps.deel_link_contacten(p_token text)
 returns jsonb language plpgsql security definer set search_path to 'maps', 'public' as $function$
declare
  dl maps.deel_links%rowtype;
  pl maps.plannen%rowtype;
  inst jsonb;
  cats jsonb;
  enkel_ster boolean;
  sterren jsonb;
  extra jsonb;
  uit jsonb;
begin
  if p_token is null or length(p_token) < 20 then return null; end if;
  select * into dl from maps.deel_links
   where token = p_token and ingetrokken_op is null and (geldig_tot is null or geldig_tot > now());
  if not found or dl.opties->'contacten' is null then return null; end if;
  if not maps.org_deelbaar(dl.organisatie_id) then return null; end if;
  select * into pl from maps.plannen where id = dl.plan_id;
  if not found then return null; end if;
  update maps.deel_links set keer_geopend = coalesce(keer_geopend, 0) + 1 where id = dl.id;

  inst := coalesce(pl.instellingen, '{}'::jsonb);
  cats := case when jsonb_typeof(dl.opties->'contacten'->'categorieen') = 'array' then dl.opties->'contacten'->'categorieen' else null end;
  enkel_ster := coalesce((dl.opties->'contacten'->>'enkel_sleutel')::boolean, false);
  sterren := coalesce(inst->'contacten_ster', '[]'::jsonb);
  extra := coalesce(inst->'contacten_extra', '[]'::jsonb);

  with firma_ids as (
    select sl.leverancier_id as id from maps.site_leveranciers sl where sl.plan_id = pl.id
    union select t.wie_leverancier_id from maps.taken t where t.plan_id = pl.id and t.wie_leverancier_id is not null
    union select (x->>'l')::uuid from maps.taken t, jsonb_array_elements(coalesce(t.team, '[]'::jsonb)) x
           where t.plan_id = pl.id and x->>'rol' = 'uitvoerder' and coalesce(x->>'l', '') <> ''
    union select (e #>> '{}')::uuid from jsonb_array_elements(extra) e
    union select p.leverancier_id from maps.site_rollen r join maps.personen p on p.id = r.persoon_id
           where r.plan_id = pl.id and p.leverancier_id is not null
  ),
  firmas as (
    select l.id, l.naam,
           case when l.soort = 'eigen' then 'Ons team'
                else coalesce(inst->'contact_categorie'->>l.id::text,
                              case when extra ? l.id::text or l.soort = 'partner' then 'Partners' else 'Leveranciers' end) end as cat
      from maps.leveranciers l join firma_ids f on f.id = l.id
  ),
  mensen as (
    -- contactpersonen van de firma's (niet de eigen organisatie)
    select p.id, p.naam, p.functie, p.telefoon, p.email, f.naam as org, f.cat, r.rol
      from maps.personen p join firmas f on f.id = p.leverancier_id and f.cat <> 'Ons team'
      left join maps.site_rollen r on r.persoon_id = p.id and r.plan_id = pl.id
    union all
    -- ons team: wie in het siteteam zit zonder firma of van de eigen organisatie
    select p.id, p.naam, p.functie, p.telefoon, p.email, coalesce(lv.naam, '') as org, 'Ons team', r.rol
      from maps.site_rollen r join maps.personen p on p.id = r.persoon_id
      left join maps.leveranciers lv on lv.id = p.leverancier_id
     where r.plan_id = pl.id and (p.leverancier_id is null or lv.soort = 'eigen')
  )
  select jsonb_agg(jsonb_build_object('naam', m.naam, 'rol', coalesce(nullif(btrim(m.rol), ''), m.functie), 'telefoon', m.telefoon, 'email', m.email,
                                      'org', m.org, 'cat', m.cat, 'ster', sterren ? m.id::text) order by m.org, m.naam)
    into uit
    from mensen m
   where (cats is null or cats ? m.cat or (sterren ? m.id::text and cats ? 'Sleutelcontacten'))
     and (not enkel_ster or sterren ? m.id::text);

  return jsonb_build_object(
    'plan', pl.naam,
    'event', (select e.naam from maps.events e where e.id = pl.event_id),
    'wedstrijd_van', pl.wedstrijd_van, 'wedstrijd_tot', pl.wedstrijd_tot,
    'categorieen', coalesce(inst->'contact_categorieen', '["Leveranciers","Partners","Stedelijke diensten","Hulpdiensten","Pers"]'::jsonb),
    'enkel_sleutel', enkel_ster,
    'personen', coalesce(uit, '[]'::jsonb));
end $function$;

grant execute on function maps.deel_link_contacten(text) to anon, authenticated;
