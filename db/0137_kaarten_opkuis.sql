-- Na 0136 en de nieuwe versie van de app: wegen en meldingen staan nu per plan, niet meer per kaart.
alter table maps.bezoekerskaarten drop column if exists wegen;
alter table maps.kaart_publicaties drop column if exists meldingen;
