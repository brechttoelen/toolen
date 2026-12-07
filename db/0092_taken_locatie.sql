-- Locaties in de fiche: een taak kan aan een locatie of ruimte hangen (Waar), en een programmapunt kan de
-- openingsuren van die plek zijn. Sleutels: 'loc:<id>' voor een locatie, 'ruimte:<id>' voor een ruimte
-- (id = het item van het binnenplan, of een eigen id voor een ruimte zonder plan).
alter table maps.taken add column if not exists locatie text;
alter table maps.taken add column if not exists openingsuren boolean not null default false;
create index if not exists taken_locatie_idx on maps.taken (plan_id, locatie) where locatie is not null;
