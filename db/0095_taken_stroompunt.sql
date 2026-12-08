-- Levering, installatie en ophalen van een stroompunt zijn gewone taken in de planning, gekoppeld aan het stroompunt.
alter table maps.taken add column if not exists stroompunt_id uuid references maps.stroompunten(id) on delete set null;
create index if not exists taken_stroompunt on maps.taken (stroompunt_id) where stroompunt_id is not null;
-- Een stroompunt kan ook een vaste aansluiting uit het register zijn (stroomkast van de stad, een gebouw).
alter table maps.stroompunten add column if not exists vast_id uuid references maps.vaste_aansluitingen(id) on delete set null;
