-- Vaste aansluitingen: ook water (hydrant, tappunt, kast met waterteller) en een bronsleutel om een import
-- (bv. het register van de stad Oostende) later opnieuw te kunnen inladen zonder dubbels.
alter table maps.vaste_aansluitingen add column if not exists water boolean not null default false;
alter table maps.vaste_aansluitingen add column if not exists bron text;
create unique index if not exists vaste_aansluitingen_bron on maps.vaste_aansluitingen (organisatie_id, bron) where bron is not null;
