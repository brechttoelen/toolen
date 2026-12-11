# Centrale paneelstijl

Geldt voor alle rechterpanelen en voor nieuwe schermen. Componenten in `components/maps/paneelstijl.jsx`, CSS in het blok "Centrale paneelstijl" achteraan `components/maps/maps.css`. Ontwerp: Design-canvas "Toolen Maps – Rechterpanelen".

## Opbouw
- Paneel op lichtgrijs (`--fm-lijf`), elke groep een witte sectie (`Blok`) met dunne rand, 8 px ertussen. Rechte hoeken.
- Kop: naam, menu, sluiten; vaste keuzes als label links, keuze rechts.
- `Samenvatting`: één groot getal of maat met een regel eronder.
- Sectiekop: titel met hoofdletter (nooit alles in hoofdletters), `teller` grijs, `samen` rechts als de sectie dicht is, `vast` voor een sectie zonder inklappen.
- `Rij`: label links, waarde rechts, pijltje als je erop kunt klikken.
- Uitleg altijd achter `Info` (de i), nooit als losse tekst. Geen emoticons, iconen uit de vaste Icoon-bibliotheek, geen gekleurde blokjes of bolletjes.

## Velden en knoppen
- Velden, selects en losse knoppen vullen de volle breedte. Meerdere knoppen naast elkaar: `Knoppen`.
- Verwijderen: `Gevaar`, rode tekstknop onderaan rechts.

## Keuze of actie
| Soort | Waarvoor | Uitzicht |
|---|---|---|
| Knop (`.fm-knop`) | Een actie | Wit met rand |
| Hoofdknop (`.fm-knop.zwart`) | De ene belangrijkste actie | Zwart |
| Segment (`.fm-segment`) | Precies één keuze uit een paar | Aaneengesloten, gekozen zwart |
| Chip (`Chips`) | Nul, één of meer keuzes | Grijs gevuld zonder rand; aan: blauwe rand, vet, vinkteken; deels: stippellijn en streepje |
| Schakelaar (`Schakelaar`) | Aan/uit van één instelling | Ronde pil-toggle rechts |
| Lijstregel (`KiesRij`) | Items uit een lijst kiezen, eventueel met eigen menu | Hele regel klikt; gekozen: vet, lichte achtergrond, vinkteken rechts |

Geen losse vinkjes: elke `.fm-vink` wordt een pil-toggle.

## Dagen en datums
- `DagKnoppen`: tot zeven dagen chips (vier per rij), meer dagen een maandraster met snelkeuze per soort.
- Van-tot: `vanTot()` uit `vanTot.js` houdt van ≤ tot; de andere kant schuift mee. Gebruik `minVoor()` voor het `min`-attribuut.

## Draaien
- `DraaiVeld`: draaischijf per 5° (Shift vrij), invoer, −/+ per 1° (Shift 15°), en "Richten op lijn" / "Haaks op lijn".
