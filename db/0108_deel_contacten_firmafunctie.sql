-- Deellink Contacten: ook wat de firma doet op deze site (instellingen.contact_wat, anders site_leveranciers.wat), zoals in de fiche.
CREATE OR REPLACE FUNCTION maps.deel_link_contacten(p_token text, p_deel text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'maps', 'public'
AS $function$
declare
  dl maps.deel_links%rowtype;
  pl maps.plannen%rowtype;
  inst jsonb;
  cats jsonb;
  enkel_ster boolean;
  sterren jsonb;
  extra jsonb;
  uit jsonb;
  v_deel jsonb;
  v_c jsonb;
begin
  if p_token is null or length(p_token) < 20 then return null; end if;
  select * into dl from maps.deel_links
   where token = p_token and ingetrokken_op is null and (geldig_tot is null or geldig_tot > now());
  if not found then return null; end if;
  if p_deel is not null then
    select e into v_deel from jsonb_array_elements(case when jsonb_typeof(dl.opties->'onderdelen') = 'array' then dl.opties->'onderdelen' else '[]'::jsonb end) e
     where e->>'id' = p_deel and e->>'soort' = 'contacten' limit 1;
    if v_deel is null then return null; end if;
    v_c := coalesce(v_deel->'contacten', '{}'::jsonb);
  else
    if dl.opties->'contacten' is null then return null; end if;
    v_c := dl.opties->'contacten';
  end if;
  if not maps.org_deelbaar(dl.organisatie_id) then return null; end if;
  select * into pl from maps.plannen where id = dl.plan_id;
  if not found then return null; end if;
  if p_deel is null then update maps.deel_links set keer_geopend = coalesce(keer_geopend, 0) + 1 where id = dl.id; end if;

  inst := coalesce(pl.instellingen, '{}'::jsonb);
  cats := case when jsonb_typeof(v_c->'categorieen') = 'array' then v_c->'categorieen' else null end;
  enkel_ster := coalesce((v_c->>'enkel_sleutel')::boolean, false);
  sterren := coalesce(inst->'contacten_ster', '[]'::jsonb);
  extra := coalesce(inst->'contacten_extra', '[]'::jsonb);

  with firma_ids as (
    select sl.leverancier_id as id from maps.site_leveranciers sl where sl.plan_id = pl.id
    union select t.wie_leverancier_id from maps.taken t where t.plan_id = pl.id and t.wie_leverancier_id is not null
    union select (x->>'l')::uuid from maps.taken t, jsonb_array_elements(case when jsonb_typeof(t.team) = 'array' then t.team else '[]'::jsonb end) x
           where t.plan_id = pl.id and x->>'rol' = 'uitvoerder' and coalesce(x->>'l', '') <> ''
    union select (e #>> '{}')::uuid from jsonb_array_elements(extra) e
    union select p.leverancier_id from maps.site_rollen r join maps.personen p on p.id = r.persoon_id
           where r.plan_id = pl.id and p.leverancier_id is not null
  ),
  firmas as (
    select l.id, l.naam,
           case when l.soort = 'eigen' then 'Ons team'
                else coalesce(inst->'contact_categorie'->>l.id::text,
                              case when extra ? l.id::text or l.soort = 'partner' then 'Partners' else 'Leveranciers' end) end as cat,
           coalesce(nullif(btrim(inst->'contact_wat'->>l.id::text), ''),
                    (select string_agg(distinct nullif(btrim(sl.wat), ''), ', ') from maps.site_leveranciers sl where sl.plan_id = pl.id and sl.leverancier_id = l.id)) as wat
      from maps.leveranciers l join firma_ids f on f.id = l.id
  ),
  mensen as (
    select p.id, p.naam, p.functie, p.telefoon, p.email, f.naam as org, f.cat, r.rol, f.wat
      from maps.personen p join firmas f on f.id = p.leverancier_id and f.cat <> 'Ons team'
      left join maps.site_rollen r on r.persoon_id = p.id and r.plan_id = pl.id
    union all
    select p.id, p.naam, p.functie, p.telefoon, p.email, coalesce(lv.naam, '') as org, 'Ons team', r.rol, null::text
      from maps.site_rollen r join maps.personen p on p.id = r.persoon_id
      left join maps.leveranciers lv on lv.id = p.leverancier_id
     where r.plan_id = pl.id and (p.leverancier_id is null or lv.soort = 'eigen')
  )
  select jsonb_agg(jsonb_build_object('naam', m.naam, 'rol', coalesce(nullif(btrim(m.rol), ''), m.functie), 'telefoon', m.telefoon, 'email', m.email,
                                      'org', m.org, 'wat', m.wat, 'cat', m.cat, 'ster', sterren ? m.id::text) order by m.org, m.naam)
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
