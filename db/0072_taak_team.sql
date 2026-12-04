-- Taak: extra verantwoordelijken en wie er meehelpt.
-- team = [{ "p": persoon-id of null, "n": vrije naam of null, "rol": "verantwoordelijk" | "mee", "aantal": getal of null }]
-- (de eerste verantwoordelijke blijft in wie_persoon_id / wie_persoon_tekst).
alter table maps.taken add column if not exists team jsonb not null default '[]'::jsonb;
create index if not exists taken_team_idx on maps.taken using gin (team jsonb_path_ops);
