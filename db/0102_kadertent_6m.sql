-- Bibliotheek: kadertent van 6 m breed, verlengbaar per travee van 5 m (naast 5, 8, 10 … m). Kopie van de 5 m.
insert into maps.bibliotheek (naam, icoon, stijl, actief, familie, diepte_m, breedte_m, categorie, varianten, tekenwijze, collectie_id, eigenschappen, organisatie_id)
select 'Kadertent 6 m breed (per travee 5 m)', icoon, stijl, true, familie, 6, 5, categorie, varianten, tekenwijze, collectie_id,
  eigenschappen || jsonb_build_object('variant', '6 m', 'tekening_ref', 'tt-kadertent-6-m-breed-per-travee-5-m', 'omschrijving', replace(eigenschappen->>'omschrijving', '5 m breed', '6 m breed')),
  organisatie_id
from maps.bibliotheek where naam = 'Kadertent 5 m breed (per travee 5 m)' and plan_id is null
  and not exists (select 1 from maps.bibliotheek where naam = 'Kadertent 6 m breed (per travee 5 m)');
