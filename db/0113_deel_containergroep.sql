-- Deellink: containeropstellingen zoals in de editor. Items krijgen hun groep_id mee (een opstelling is één geheel
-- bij zweven en kiezen) en elementen de sleutels voor wagens (voertuig, variant, kleur_3d, kleur_dak), zodat de
-- wagen op een container ook in de 3D van de link staat.
do $mig$
declare d text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'maps' and p.proname = 'deel_link_lezen';
  if position($a$'groep_id', i.groep_id$a$ in d) = 0 then
    if position($a$'id', i.id, 'laag_id', i.laag_id, 'element_id', i.element_id,$a$ in d) = 0 then raise exception 'deel_link_lezen: items niet gevonden'; end if;
    d := replace(d, $a$'id', i.id, 'laag_id', i.laag_id, 'element_id', i.element_id,$a$, $a$'id', i.id, 'laag_id', i.laag_id, 'element_id', i.element_id, 'groep_id', i.groep_id,$a$);
  end if;
  if position($a$'voertuig'$a$ in d) = 0 then
    if position($a$'subgroep', 'tags', 'gevel')$a$ in d) = 0 then raise exception 'deel_link_lezen: sleutellijst niet gevonden'; end if;
    d := replace(d, $a$'subgroep', 'tags', 'gevel')$a$, $a$'subgroep', 'tags', 'gevel', 'voertuig', 'variant', 'kleur_3d', 'kleur_dak')$a$);
  end if;
  execute d;
end $mig$;
