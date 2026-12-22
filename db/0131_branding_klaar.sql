-- Opbouwfiches branding: de ploeg vinkt via de deellink (opties.branding) aan wat gehangen is.
-- velden.branding_klaar = { "<plek>|<kant>|<ontwerp>": tijdstip }
create or replace function maps.deel_branding_klaar(p_token text, p_item uuid, p_sleutel text, p_klaar boolean)
returns jsonb language plpgsql security definer set search_path = maps, public as $$
declare dl maps.deel_links%rowtype; v jsonb;
begin
  select * into dl from maps.deel_links where token = p_token and ingetrokken_op is null and (geldig_tot is null or geldig_tot > now());
  if not found or not coalesce((dl.opties->>'branding')::boolean, false) then raise exception 'Geen geldige link' using errcode = '42501'; end if;
  if p_sleutel is null or length(p_sleutel) = 0 or length(p_sleutel) > 300 then raise exception 'Ongeldige plek'; end if;
  update maps.items
     set velden = jsonb_set(coalesce(velden, '{}'), '{branding_klaar}',
       case when p_klaar then coalesce(velden->'branding_klaar', '{}') || jsonb_build_object(p_sleutel, now())
            else coalesce(velden->'branding_klaar', '{}') - p_sleutel end)
   where id = p_item and plan_id = dl.plan_id
   returning velden->'branding_klaar' into v;
  if v is null then raise exception 'Item niet gevonden'; end if;
  return v;
end $$;
revoke all on function maps.deel_branding_klaar(text, uuid, text, boolean) from public;
grant execute on function maps.deel_branding_klaar(text, uuid, text, boolean) to anon, authenticated;

do $$
declare d text := pg_get_functiondef('maps.deel_link_lezen'::regproc);
begin
  if position('''branding_klaar''' in d) = 0 then
    execute replace(d, '''doek_kanten''', '''doek_kanten'', ''branding_klaar''');
  end if;
end $$;
