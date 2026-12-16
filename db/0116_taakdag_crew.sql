-- Vrijwilligers uit Crewdesk bij een taak op een dag (tab Planning van de fiche).
-- crew = { mensen: [{ k, n }], aantal: getal | null }
--   k: vaste sleutel per persoon of groep die Crewdesk meestuurt (niet terug te rekenen naar Crewdesk);
--   n: voornaam en initiaal, om te tonen als de shift intussen weg is; aantal: als de namen nog niet bekend zijn.
-- Enkel voor de eigen planning: gaat nooit terug naar Crewdesk en staat in geen enkele deellink.
alter table maps.taak_dagen add column if not exists crew jsonb;
alter table maps.taak_dagen drop constraint if exists taak_dagen_crew_vorm;
alter table maps.taak_dagen add constraint taak_dagen_crew_vorm check (crew is null or (jsonb_typeof(crew) = 'object' and pg_column_size(crew) < 20000));
