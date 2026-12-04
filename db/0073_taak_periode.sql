-- Taak als periode (bv. een wegafsluiting): begin = eerste taak_dag (dag + uur_van), einde hier.
-- periode = { "tot_anker": "start"|"einde", "tot_dag": n, "tot_uur": "18:00" }
alter table maps.taken add column if not exists periode jsonb;
