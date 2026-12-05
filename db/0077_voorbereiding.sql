-- Voorbereiding uitgebreider: statussen bezig/wacht, deelstappen, wachten op extern, bijlagen en herinneringen.
-- Thema van een voorbereidende taak = taken.soort (de lijst staat in plannen.instellingen.voorbereiding_themas).
alter table maps.taken drop constraint if exists taken_status_check;
alter table maps.taken add constraint taken_status_check check (status = any (array['open','bezig','wacht','bevestigd','klaar']));
alter table maps.taken add column if not exists stappen jsonb not null default '[]'::jsonb;   -- [{ id, t, klaar }]
alter table maps.taken add column if not exists wacht_op text;                                 -- bij wie het ligt (vrije tekst of firmanaam)
alter table maps.taken add column if not exists wacht_sinds date;
alter table maps.taken add column if not exists bijlagen jsonb not null default '[]'::jsonb;  -- [{ pad, naam, grootte, op }]
alter table maps.taken add column if not exists herinnerd_op date;                             -- laatste herinneringsmail voor de deadline
