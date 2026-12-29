# Event- en bezoekerskaart (module `eventkaart`)

Route `/maps/<plan>/kaart`, met drie tabs. Openen via Exporteren › Event- en bezoekerskaart. Code in `components/eventkaart/`.

- **Drukkaart**: gestileerde vectorkaart. Kies elementen uit het plan (per laag, soort of los), icoon, kleur, naam per taal. Export als PDF (RGB of CMYK, afloop, snijtekens, tekst als contour) en SVG met lagen voor Illustrator.
  - **Kiezen op de kaart** (`Kiezen.jsx`): alles uit het plan ligt licht over het blad, blauw staat al op de kaart. Tik iets aan en neem dit item, alles van die soort of de hele laag mee.
  - **Bron van een regel**: losse items, een laag, een groep in een laag, of `soorten` (een of meer elementsoorten over alle lagen, bijvoorbeeld alle hekken samen).
  - **Lijn- en vlakstijlen** (`lijnstijl.js`): alle patronen zijn paden in mm. `lijnVoorstel` geeft een nieuwe lijn meteen een stijl; hekwerk kent er twee: Heras en alle andere hekken.
  - **Zones** (`inst.zones`): zelf getekend, met naar keuze de structuren uit het plan die erin staan. `digitaal: false` houdt een zone van de bezoekerskaart.
  - Wat buiten het blad valt, wordt niet getekend en komt niet in de legende.
- **Wandelwegen**: zelf getekende wegen, trappen apart. Controle op losse delen, plekken zonder weg en plekken die zonder trappen niet te bereiken zijn.
- **Bezoekerskaart**: per soort Altijd, Bij inzoomen, Enkel zoeken of Niet; per plek naam, tekst, foto, uren; knoppen (max. 6), programma, infopagina's, meldingen, QR-code. Pas publiek na "Online zetten".

## Opbouw
- `scene.js` maakt één lijst vormen in mm. Dezelfde lijst gaat naar scherm, SVG, PDF (`uitvoer.js`) en gsm (`publiek/kaart.js`).
- `bron.js`, `raster.js`, `ondergrond.js`, `werker.js`: GRB, OpenFreeMap en hoogtemodel naar vloeiende vlakken, in meter.
- `route.js`: netwerk, kortste weg, aanwijzingen. Gedeeld door het tekenscherm en de gsm.
- `publicatie.js` bepaalt wat online gaat. Wat daar niet uitdrukkelijk in staat, gaat niet mee (test: "wat online gaat").
- `publiek/`: de app van de bezoeker, zonder React. `scripts/bezoekersapp.mjs` bundelt ze vóór elke bouw naar `public/m/bezoeker.js` en `.css` (niet in git).
- Publieke adressen `/k/<adres>` (buiten de middleware): pagina, `nu.json` (versie en meldingen, 20 s in het CDN), `kaart-<versie>.json` (voor altijd), foto's en zoekwoorden. `/k/sw.js` bewaart de kaart op de gsm. `/k/voorbeeld` is het voorbeeld in het instelscherm.
- Databank: `db/0134_eventkaart.sql`. Bewaren gebeurt met `rev`: bij een botsing met een collega wordt niets overschreven.

## Afspraken
- De repo is openbaar: eigen iconen en lettertypen van klanten horen in de databank (Iconenbibliotheek › Iconen toevoegen: SVG, AI, PDF of set), niet in git.
- Iconen op één kaart zijn altijd even groot. Bomen enkel in getekende zones.
- De plaats van de bezoeker verlaat de gsm niet; zoekwoorden worden anoniem geteld.

## Expozone en standhouders
- Tabellen `expozones` (instellingen, categorieën, uiterste datum) en `standhouders` (0135). Scherm: tabblad Standhouders (`Standhouders.jsx`). Gedeelde regels in `stand.js`; Excel en CSV lezen in `rekenblad.js`.
- **Invullink** `/s/<token>`: `app/s`, `lib/standhouder.ts`, `publiek/stand.js` (gebundeld naar `public/m/stand.js`). De standhouder stuurt een voorstel door; enkel `schoonGegevens` bepaalt welke velden doorkomen. Een voorstel komt pas in `gegevens` na goedkeuring, en pas online met een nieuwe versie van de bezoekerskaart.
- Contactpersoon, e-mail, token en voorstel gaan nooit mee in `maakGegevens` (test: "online: geen contactgegevens, links of voorstellen").
- Een standhouder kan meerdere items hebben. `scene.js` tekent die in de kleur van de categorie en zet het nummer in het midden.

## Tenten
- `tentvorm.js` tekent tenten met de maten en dakhoogte uit `components/maps/tentbouw.js`, dezelfde bron als de 3D-weergave. Per regel uit te zetten met "Echte tentvorm".
