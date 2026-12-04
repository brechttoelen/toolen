-- Firma's die niet leveren maar wel in de contacten staan (veiligheidspartner, politie, locatie): soort 'partner'.
alter table maps.leveranciers drop constraint if exists leveranciers_soort_check;
alter table maps.leveranciers add constraint leveranciers_soort_check check (soort = any (array['extern', 'eigen', 'stad', 'partner']));
