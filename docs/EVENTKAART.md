# Event- en bezoekerskaart (module `eventkaart`)

Route `/maps/<plan>/kaart`, met vier tabs: Drukkaart, Wandelwegen, Standhouders en Digitale kaarten. Openen via Exporteren › Event- en bezoekerskaart. Code in `components/eventkaart/`.

- **Drukkaart**: gestileerde vectorkaart. Kies elementen uit het plan (per laag, soort of los), icoon, kleur, naam per taal. Export als PDF (RGB of CMYK, afloop, snijtekens, tekst als contour) en SVG met lagen voor Illustrator.
  - **Toevoegen uit het plan** (`Toevoegen.jsx`, regels in `plansoorten.js`): eerst een soort kiezen, dan licht enkel die soort op. Maatvarianten van een element vormen één soort (`stamNaam`); techniek en alles buiten het blad staan apart. "Allemaal" maakt een regel die het plan volgt, "Zelf aantikken" een regel met losse items. Wat eerder weggelaten werd, komt terug in dezelfde regel. Tik je op de kaart zonder gekozen soort, dan zie je wat daar ligt.
  - **Bron van een regel**: losse items, een laag, een groep in een laag, of `soorten` (een of meer elementsoorten over alle lagen, bijvoorbeeld alle hekken samen).
  - **Lijn- en vlakstijlen** (`lijnstijl.js`): alle patronen zijn paden in mm. `lijnVoorstel` geeft een nieuwe lijn meteen een stijl; hekwerk kent er twee: Heras en alle andere hekken.
  - **Zones** (`inst.zones`): zelf getekend, met naar keuze de structuren uit het plan die erin staan. `digitaal: false` houdt een zone van de bezoekerskaart.
  - **Rechtsklik** (`wegmenu.js`, `Snelmenu.jsx`; op een aanraakscherm lang drukken): weghalen wat er ligt, alles van die regel, of aanpassen. Elk doel is één wijziging, dus één stap ongedaan maken. Weghalen verandert enkel de kaart, nooit het plan.
  - **Zones liggen onder gebouwen en bomen** (per zone om te keren met "Boven de gebouwen"). Hoekpunten klikken vast op gebouwen, andere zones en het parcours (`kleef.js`, Alt = niet). "Doorzichtig" is 100 min `dekking`.
  - **Wijspunt**: het blauwe bolletje bij een gekozen icoon. `inst.wijs[sleutel]` in meter tegenover het item; een los icoon heeft `wijst`. Op de digitale kaart staat de plek op het wijspunt. Een los icoon dat je zelf plaatst of versleept krijgt `vast: true` en schuift niet meer opzij voor het parcours; dicht bij de lijn klikt het erop vast (Alt = niet).
  - **Namen verslepen**: zones `schuif['z:<id>']`, gebouwen `schuif['h:<id>']` (`herkenning[].naam`, `inKleur: false` = enkel een naam).
  - **Bruggen** (`brug.js`): renners erover en publiek eronder, of een trap voor het publiek over het parcours. Uit de naam, anders uit de stelling (helling of trap). Een gemengde regel splits je in het paneel; rechtsklik zet één brug naar de andere soort. De gsm zegt "Onder de brug door" of "Trap over het parcours". Iconen `flcs-brug-*` uit de databank gaan voor op `basis-brug-*`.
  - **Tribune** (`tribune.js`, vulling `rijen`): oplopende rijen met stoeltjes, lage kant naar het parcours. `plat` is de oude tekening met streepjes. Te verslepen: `schuif['t:<regel>:<item>']` in mm; een tribune die als zone getekend is, verhuist zelf.
  - **Wandelwegen** staan standaard niet op de drukkaart (`wandel.opDruk`; de oude sleutel `aan` telt niet meer). Eigen blok in het paneel, en via rechtsklik weg te halen. De digitale kaart verandert niet mee.
  - **Uitsnede**: slepen, scrollen of knijpen verschuift en vergroot de kaart onder een vast blad (`Blad.jsx`, x' = x · F + D). Verandert de schaal, dan schalen de verschuivingen in mm mee (`zetUitsnede`), zodat alles op zijn plek van de kaart blijft. De vorige tekening blijft staan tot de nieuwe ondergrond er is. "Vul met parcours" en "Vul met alles" kiezen de grootste schaal die past.
  - **Bogen**: het plan bewaart een krom stuk als hoekpunten met `parameters.bogen`. `metBogen` (`uitplan.js`) maakt er bij het laden echte punten van; de eventkaart werkt overal met die punten en schrijft nooit naar items.
  - **Volgorde van de legende**: slepen (`Sorteer.jsx`), of pijltjes op het toetsenbord.
  - Wat buiten het blad valt, wordt niet getekend en komt niet in de legende.
- **Wandelwegen**: één keer per plan, voor alle digitale kaarten. Zelf getekende wegen. Per weg: toegankelijk, moeilijk (`toegang: 'moeilijk'`) of niet voor rolstoelen (`toegang: 'niet'`; de oude `trap: true` telt ook zo). De rolstoelroute mijdt wat niet kan en telt een moeilijk stuk drie keer. Controle op losse delen, plekken zonder weg, plekken die met een rolstoel niet te bereiken zijn en trapbruggen die niet zo aangeduid zijn.
- **Digitale kaarten**: één per doelgroep (bezoekers, VIP, pers, ...). De kaart volgt de drukkaart: dezelfde iconen op dezelfde plaats, met hetzelfde wijzerlijntje (`ix`, `iy` naast het echte punt `x`, `y`). Uitgezoomd passen ze niet allemaal; dan gaat voor wat er maar één keer is. Tenten en vlakken zonder icoon krijgen geen bol (`stil`), maar je kan ze wel aantikken als je ze aanzet. Een los icoon dat Expo of Activaties heet, opent de lijst van de standhouders (`expoLos`). Per kaart, per soort Zoals de drukkaart, Pas bij inzoomen, Enkel zoeken of Niet; per plek naam, tekst, foto, uren; knoppen (max. 6), programma, infopagina's, meldingen, QR-code. Pas publiek na "Online zetten".
  - **Beelden per plek** (`beelden.js`, `publiek/draai.js`): tot 8 foto's om door te vegen (`foto` + `fotos`) en een draaibeeld (`draai`: 12 tot 72 beelden van één rondje, op bestandsnaam). `binnen` is één panorama van 360° (cilinder) om binnen rond te kijken (`publiek/rondkijken.js`). Geen 3D op de gsm. De foto's gaan mee in de offline kopie; het draaibeeld staat apart in `gegevens.draai` en laadt pas na een tik.

## Opbouw
- `scene.js` maakt één lijst vormen in mm. Dezelfde lijst gaat naar scherm, SVG, PDF (`uitvoer.js`) en gsm (`publiek/kaart.js`).
- `bron.js`, `raster.js`, `ondergrond.js`, `werker.js`: GRB, OpenFreeMap en hoogtemodel naar vloeiende vlakken, in meter.
- `route.js`: netwerk, kortste weg, aanwijzingen. Gedeeld door het tekenscherm en de gsm.
- `publicatie.js` bepaalt wat online gaat. Wat daar niet uitdrukkelijk in staat, gaat niet mee (test: "wat online gaat").
- `publiek/`: de app van de bezoeker, zonder React. `scripts/bezoekersapp.mjs` bundelt ze vóór elke bouw naar `public/m/bezoeker.js` en `.css` (niet in git).
- Publieke adressen `/k/<adres>` (buiten de middleware): pagina, `nu.json` (versie en meldingen, 20 s in het CDN), `kaart-<versie>.json` (voor altijd), foto's en zoekwoorden. `/k/sw.js` bewaart de kaart op de gsm. `/k/voorbeeld` is het voorbeeld in het instelscherm.
- Databank: `db/0134_eventkaart.sql`, `0136_kaarten_per_doelgroep.sql`. Bewaren gebeurt met `rev`: bij een botsing met een collega wordt niets overschreven.

## Afspraken
- De repo is openbaar: eigen iconen en lettertypen van klanten horen in de databank (Iconenbibliotheek › Iconen toevoegen: SVG, AI, PDF of set), niet in git.
- Iconen op één kaart zijn altijd even groot. Bomen enkel in getekende zones.
- De plaats van de bezoeker verlaat de gsm niet; zoekwoorden worden anoniem geteld.

## Meerdere digitale kaarten
- Per kaart (`bezoekerskaarten`): naam, adres, drukkaart als ondergrond, plekken, teksten, knoppen, programma, toegangscode. Per plan: `wandelwegen`, `kaart_meldingen` en de standhouders.
- Een melding heeft `kaarten: null` (alle) of een lijst. `meldingenVan` in `lib/bezoekerskaart.ts` filtert op de server: een andere kaart krijgt ze nooit te zien.
- **Toegangscode**: `POST /k/<adres>/open` kijkt na via `maps.kaart_open` (hoogstens 30 foute pogingen per 10 minuten per netwerk) en zet `toegang_sleutel` in een HttpOnly-cookie. Een andere code maakt een nieuwe sleutel. Elk antwoord van zo'n kaart is `private, no-store`. In een QR-code staat de code achter `#`, dus nooit in een serverlog.
- Naam, adres en toegang werken meteen. Al de rest gaat pas online met een nieuwe versie; `verouderd` toont welke kaarten achterlopen en "Alles bijwerken" zet ze in één keer online.
- Cache: Vercel bewaart een antwoord van een route enkel met `s-maxage`. `VOOR_ALTIJD` houdt het daarom vijf minuten in het netwerk en voor altijd op de gsm.

## Expozone en standhouders
- Tabellen `expozones` (instellingen, categorieën, uiterste datum) en `standhouders` (0135). Scherm: tabblad Standhouders (`Standhouders.jsx`). **Aanduiden** (`Aanduiden.jsx`): één voor één op een rustige kaart, met een voorstel op naam. Er wordt pas bewaard na een tik of "Klopt". Gedeelde regels in `stand.js`; Excel en CSV lezen in `rekenblad.js`.
- **Eén icoon of nummers**: `inst.expo.weergave` is standaard `icoon`: op de drukkaart één icoon voor de hele zone (groepen verder dan `samen` meter uit elkaar krijgen elk een icoon), met `nummers` een nummer per stand en een lijst. Op de gsm staat uitgezoomd altijd één icoon (`expo.punten`); een tik opent de lijst, en bij inzoomen verschijnen de stands apart zodra ze uit elkaar te houden zijn (`standZoom`).
- **Invullink** `/s/<token>`: `app/s`, `lib/standhouder.ts`, `publiek/stand.js` (gebundeld naar `public/m/stand.js`). De standhouder stuurt een voorstel door; enkel `schoonGegevens` bepaalt welke velden doorkomen. Een voorstel komt pas in `gegevens` na goedkeuring, en pas online met een nieuwe versie van de bezoekerskaart.
- Contactpersoon, e-mail, token en voorstel gaan nooit mee in `maakGegevens` (test: "online: geen contactgegevens, links of voorstellen").
- Een standhouder kan meerdere items hebben. `scene.js` tekent die in de kleur van de categorie en zet het nummer in het midden.

## Tenten
- `tentvorm.js` tekent tenten met de maten en dakhoogte uit `components/maps/tentbouw.js`, dezelfde bron als de 3D-weergave. Per regel uit te zetten met "Echte tentvorm".

## Volgorde van blokken en tenten
- `diepte.js` zet blokken en tenten van achter naar voor. Het vergelijkt twee vormen waar ze boven elkaar liggen, niet op hun onderste hoek: dat ging mis bij schuine buren. Alle schaduwen liggen samen onder de blokken. Nieuwe containers, wagens en koelcellen krijgen standaard 3 m hoogte in plaats van 5.

## Toevoegen in meerdere keren
- Wat je later bijzet, komt bij de regel die er al staat (`bestaandeRegel`), tenzij je "Aparte regel" kiest. Dubbele regels met dezelfde naam en vorm voeg je samen in het paneel (`voegSamen`): de stijl van de geopende regel telt.

## Houtlook
- Vulling "Houten planken" (`hout.js`) voor vlakken en zones: drie tinten van de gekozen kleur, met naden, als vectoren. Losse platen worden eerst één vloer. Richting en plankbreedte (mm op het blad) zijn instelbaar.

## Eén icoon, meer aanwijsbolletjes
- `inst.wijsMeer[sleutel]` = extra plekken (lon, lat) waar een icoon ook naartoe wijst (`wijzers.js`). Toevoegen met rechtsklik of in het paneel, slepen om te verzetten, op het icoon loslaten om weg te halen. `regel.wijsAlle` geeft elk samengenomen ding een bolletje. De digitale kaart krijgt ze als `plek.m`; de route gaat naar de eerste plek.

## Eigen lijnen en vlakken
- `inst.tekening` (`tekening.js`, paneel `Tekenen.jsx`): vrij getekende lijnen en vlakken om de kaart bij te werken, los van het plan. Hoogte: `onder` (onder gebouwen en bomen), `midden` (boven gebouwen), `boven` (boven parcours en tenten, onder iconen). Binnen een hoogte telt de volgorde van de lijst. Een nieuwe tekening neemt de stijl van de vorige over. Standaard niet in de legende, wel digitaal.

## Zones zoeken op de digitale kaart
- `vlakkenVan` in `publicatie.js`: zones en getekende vlakken met een naam worden een soort (`zone-<id>`) en een plek met `vlak` (omtrek), dus met info, foto, zoekwoorden en knop zoals elke andere plek. Uit te zetten met `zoekbaar: false`, `digitaal: false`, of per digitale kaart. De route loopt tot aan de rand van de zone.

## Naamplaatje
- `plaatje: true` op een los icoon of een regel (vorm icoon): teken en naam samen in een balkje (`plaatje.js`), schaalt mee met de labelgrootte. `tekstkleur` = letters. `los.groep` = gezamenlijke naam in de legende, zodat bijvoorbeeld alle VIP-zones één regel zijn. Op de gsm (`plek.pl`) verschijnt het plaatje vanaf `labelVanaf` en als er plaats is, anders het ronde icoon.

## Naam bij een icoon
- Staat er maar één ding in een regel (of één icoon voor een groep), dan is het label de naam van de regel, in de taal van de kaart. Bij meerdere dingen krijgt elk zijn eigen naam; `regel.namen[item]` gaat altijd voor.
- Kant (onder, boven, links, rechts) en een tweede regel zitten per icoon in `inst.naamplek[sleutel]` (`naamstijl.js`), te kiezen met rechtsklik of in het paneel. De digitale kaart neemt dit over (`plek.kant`, `plek.regels`).

## Info bij een icoon
- De info (naam, korte regel, tekst, foto, uren) zit per digitale kaart in `instellingen.plekken[id]`. Je komt er via rechtsklik op het icoon van de drukkaart › Info voor bezoekers, of door het icoon aan te tikken op het voorbeeld (`bezoekerskaart-plek`). Bij een standhouder opent zijn fiche.

## Bezoekers sturen over de wandelwegen (0138)

Per weg (`wandelwegen.wegen[]`, scherm Aanpassen, met Shift meerdere tegelijk): `naam`, `voorkeur` ('hoofd' | 'liever'),
`richting` ('heen' | 'terug', volgens de tekenrichting), `grond`, `toegang`, `dicht` [{ dag?, van, tot? }] in Brusselse tijd en
`wie` (geen = iedereen, lijst = digitale kaarten, lege lijst = enkel crew). Een weg die niet voor een kaart is, zit niet in haar gegevens.

- **Rekenen** (`route.js`, `weg.js`): hoofdweg telt 0,6, liever niet 3, druk 2,5 per meter; de getoonde afstand blijft de echte.
  Dicht valt weg, ook als hij dicht zal zijn tegen dat je er bent. Op een eenrichtingsweg mag je hoogstens 15 m terug (gps).
  `slimmeRoute` geeft ook `mijdt` en `door`: welke wegen dicht of druk zijn, zodat de gsm kan zeggen waarom.
- **Live**: `kaart_meldingen.wegen` { id: { s, tot? } } via `maps.zet_wegstand`, één weg per keer, zonder nieuw versienummer.
  Gaat voor op de uren en komt mee in `nu.json` (`w`). De gsm kijkt elke 2 à 2,5 minuten, tijdens het navigeren elke 45 à 75 seconden.
- **Vaste routes** (`wandelwegen.routes[]`): naam, kleur en aangeklikte punten; de lijn volgt de wegen van elke kaart. Sluit ze niet
  aan, dan gaat ze niet online. Op de drukkaart komen ze in de laag Wandelroutes en in de legende (`wandel.vast`, `vastDikte`).
- **Naamplaatjes** klappen op de gsm pas open vanaf `plaatVanaf` (standaard zoom 5,5); daarvoor zie je het icoon.
- Een tik op een tent zonder icoon en zonder eigen info gaat naar de zone eronder.

- **Tik op de tent zelf** (`raak.js`): bij elk icoon gaat de getekende vorm mee waar het wijspunt in ligt (`plek.raak`, grondvorm plus
  hoogte). Een tik daarop telt als een tik op het icoon. Horen er meer iconen bij dezelfde vorm, dan wint het dichtste wijspunt.
- **Gebouw bijtekenen** (`tekening[]` met `bouw: true`, `hoogte` in m, `opKaart`): staat in de laag Gebouwen tussen de andere, van achter naar voor.
  Zonder eigen `vul` volgt het de kleur van de gebouwen. Shift geeft rechte hoeken op de eerste zijde (`rechtOp`). De knop "Inkleuren" is de
  vroegere knop "Gebouw": een bestaand gebouw een kleur, hoogte of naam geven.
- Een getekend vlak kan ook de stijl **Tribune met stoeltjes** krijgen: oplopende rijen, met de lage kant naar het parcours, in de laag Tribunes.
- Een getekend gebouw dat voor de helft of meer op een bestaand gebouw ligt, staat op het dak daarvan (`proefPunten`); de hoogte komt daar bovenop.
- Een getekend gebouw kan ook op een eerder getekend gebouw staan (volgorde in de lijst), zoals een daklicht op een hal.
- Vulling **Staantribune** (`staan`): zelfde opbouw als de tribune met stoeltjes, met bredere treden en leunbeugels. Ook als soort zone. `isTribune` in lijnstijl.js geldt voor beide.
- Kaartje van een plek op de gsm: één hoofdknop "Navigeer", enkel voor op het terrein. Google Maps en "Alles tonen" zijn weg (vraag van Brecht, 29 dec). Buiten het terrein volgt een melding.
- **Vlonders en platen** (`padVan`, `padDelen`, `vlonders` in hout.js): een lijn met lijnstijl Planken, of een regel met Houten planken, krijgt de echte
  breedte uit het plan (plaatmaat × rijen). Aansluitende stukken worden één geheel met één rand; de planken volgen hun eigen pad. Uit te zetten met `echt: false`.

## Soorten kramen bij eten en drinken

`aanbod.js` leest uit de naam van een kraam op het plan wat er te krijgen is ("Container 20 ft Frituur / hamburger" geeft Frieten en Hamburgers), met vertalingen en zoekwoorden. Bij een soort over eten of drinken staat dat vanzelf aan. De gsm toont het onder de naam van het icoon, in de fiche als er meer dan vijf zijn, en vindt "friet" via zoeken: dan blijven enkel de plekken met frieten staan. Per soort zet je het af, hernoem je of zet je één soort uit (`soorten[id].aanbod = { aan, uit, namen }`). Een kraam die niet herkend wordt, komt nooit vanzelf online: eerst een naam geven. De naam van de leverancier gaat dus niet mee.

## Bruggen uit de stellingbouwer

`brugbouw.js` tekent een brugregel (`regel.brug`) uit de stelling op het plan: echte lengte, hellingen, trappen en doorgangen. Bij `renners` loopt het parcours erover en gaat het publiek eronderdoor (groene doorsteek met pijlen); bij `publiek` ligt een groene trap over het parcours. Per regel: `teken3d` (standaard aan), `groot` (overdrijven, 1 tot 3, standaard 2, nooit hoger dan 4 mm of ruim de helft van de kortste helling) en `brugIcoon` (icoon erbij). Een brug zonder stelling, of te ver van het parcours, houdt haar icoon.

De doorsteek is een zachte groene strook; `doorzicht` per regel (0 tot 90 %, standaard 60). Onder 25 % komt de volle stijl terug, met witte rand en witte pijlen. Doorsteken komen vanzelf uit de stelling: één per brug, bij de doorgang voor voetgangers of anders de breedste. Verslepen, weghalen of bijzetten bewaart de hele rij in `doorsteek[itemId]`, in meter vanaf het midden van de brug, zodat ze blijven kloppen bij een andere schaal of looprichting. "Zoals de stelling" wist die rij. Op de gsm staat er geen icoon, maar blijft de brug vindbaar en telt ze mee in de aanwijzingen.

Het parcours volgt op een rennersbrug de as van de stelling (`brugAs`, `overBrug`): van voet tot voet, met de echte hoeken (90° bij haakse hellingen, de knik tussen delen). Ernaast sluit een vloeiende bocht aan over hoogstens 14 m. Per regel uit te zetten met `hoeken: false`. Een brug met een scherpe hoek wordt lager getild, anders lijkt de hoek scheef. Waar de stelling een trap heeft, staan er treden op het dek.

## Tegelijk aan dezelfde drukkaart

Bewaart iemand anders intussen dezelfde drukkaart, dan voegt `useBewaren` de twee standen samen (`samenvoegen.js`, `drieweg`): wat maar één van beide wijzigde komt mee, en bij exact hetzelfde veld telt wat op het scherm staat. Er is dus geen keuze meer tussen "Nieuwste laden" en je eigen werk. "Terug" begint daarna opnieuw. Bij wandelwegen, standhouders en digitale kaarten blijft de melding bestaan.

## Groepen

`groepen.js`: plekken die dicht bij elkaar liggen onder één icoon (`inst.groepen`: naam, icoon, `leden` als sleutels van plekken). Digitaal staat er een icoon met het aantal; een tik zoomt in, toont de plekken en een lijst (`publiek/app.js`, `openGroep`). Geen vlak of omtrek: dat wil Brecht niet. Zoeken op een plek in een groep opent die meteen. Per digitale kaart kan een groep afzonderlijk staan (`bezoek.groepen[id] = 'apart'`). Op de drukkaart kiest `groepDruk` per export tussen afzonderlijk en samen; het groepsplaatje is te verslepen (`schuif['groep:<id>']`). Het paneel stelt zelf iconen met hetzelfde beeld binnen 80 m voor. Let op: twee bestanden mogen nooit enkel in hoofdletters verschillen.

## Eigen plaats van iconen op de digitale kaart

Per digitale kaart staan iconen los van de drukkaart (`plaats.js`). Met "Iconen verplaatsen" sleep je in het voorbeeld het icoon of het bolletje waar het naar wijst; de pagina stuurt dat terug met `bezoekerskaart-verzet`. Bewaard in meter: `wijs[id]` (verschuiving van het wijspunt) en `schuif[id]` (icoon tegenover het wijspunt). Zonder eigen plaats geldt `iconenPlek`: `druk` (zoals de drukkaart) of `plek` (op de plek zelf, zonder lijntje).

## Stellingen die geen brug zijn

Een podium, platform of toren is hetzelfde element als een brug. `brugSoort` kijkt naar de naam; wat geen brug is, komt nooit in een brugregel (`bestaandeRegel`), en wat er vroeger in belandde krijgt bij het openen een eigen regel (`haalUitBruggen`). Zo'n stelling staat als blok op de kaart, met haar echte omtrek (`stellingVlak`) en hoogte (`stellingHoogte`). Een trap voor het publiek wordt enkel getekend als ze het parcours kruist.

## Toiletten en rolstoeltoilet

Een plek met een rolstoeltoilet telt ook als gewone toiletten (`toilet.js`): ze komt mee bij de knop en het zoeken naar "Toiletten", toont dat ze toegankelijk is, en is ook te vinden met "rolstoel" of "PMR". Omgekeerd komt een gewoon toilet nooit bij "Rolstoeltoilet".

## Zoeken en menu op de gsm

Zoeken is een wit vak, het menu een aparte knop met het woord "Menu" ernaast. In het menu staan taal en "Route voor rolstoel" bovenaan.

## Houten vloeren

Alle houten vloeren en vlonders met dezelfde kleur, dekking en `nerf` worden samen één vloer met één zachte rand, ook als ze in het plan van een andere soort zijn (`houtvloer` in `scene.js`, `vlonders` in `hout.js`). Kieren tot 1,4 mm op het blad gaan dicht. `nerf` (0 tot 100, standaard 35) bepaalt hoe sterk de planken opvallen. Een vloer met een eigen randlijn blijft apart.

## Zone "Niet toegankelijk"

Vlakstijl `banen`: een lichte waas met brede zachte banen, en een grijs verbodsteken boven de naam van de zone (`bordje`), ook als de naam zelf uit staat. In te stellen: `arceerKleur`, `baan` (mm van baan tot baan, standaard 4) en `baanDekking` (procent, standaard 32). Kiezen zet meteen rustige kleuren en geen rand.

## Bediening met één hand (gsm)

`publiek/vegen.js`: elk venster (info, menu, zoeken, programma, kaartje onderaan, expozone) is naar beneden dicht te vegen, de volle vensters ook naar rechts; het kaartje omhoog vegen opent "Meer info". Onderaan elk vol venster staat ook "Sluiten". In een lijst sluit vegen pas als je bovenaan staat. De terugknop van de gsm sluit telkens het bovenste venster; pas als alles dicht is, verlaat je de kaart. Kiest iemand een soort via een knop, het menu of zoeken, dan blijft enkel die soort op de kaart staan tot het kaartje weg is. Wie ingezoomd of verschoven is, ziet boven de plaatsknop "Hele kaart".

## Grootte van de naamplaatjes (VIP)

Op de drukkaart `iconen.plaat` (procent, standaard 75, bij Iconen), op de gsm `plaatMaat` per digitale kaart (standaard 85, bij Kaart en werking). Alles in het plaatje schaalt mee.

## Versies van een drukkaart
Een versie volgt een hoofdkaart en bewaart enkel wat anders is: `drukkaarten.instellingen = { volgt: <id>, anders: <verschil> }` (`versie.js`, getest). Lijsten met een id (elementen, zones, losse iconen, tekening, groepen) vergelijken per stuk. Verschoven iconen staan in mm en schalen mee als de versie een andere schaal heeft.
`EventkaartScherm` houdt de ruwe rijen bij; `volledig()` maakt er kaarten met volledige instellingen van. Al de rest (drukkaart, digitale kaarten, wandelwegen, standhouders) krijgt enkel die volledige kaarten. Bewaren zet de volledige stand terug om naar een verschil; botsingen worden op de volledige stand samengevoegd.
Hoofdkaart verwijderen maakt van haar versies losse kaarten. Een versie van een versie bestaat niet: de nieuwe volgt dezelfde hoofdkaart en neemt de verschillen over. Export: elke kaart apart, of alle samen als zip (`Versies.jsx`).

## Icoon met een woord (VIP)
Een icoon kan `gegevens.woord` hebben (`flcs-vip`: "VIP"). Een naamplaatje met dat icoon laat het woord weg uit de naam (`zonderWoord` in `plaatje.js`), op de drukkaart en op de gsm. De naam zelf verandert niet: legende, zoeken en info houden de volledige naam. Uit te zetten bij Iconen, "Woord van het icoon niet herhalen" (`iconen.woordWeg`).

## Verschillende formaten in één keer
Keuze "Meerdere formaten" bij Exporteren (`Formaten.jsx`, rekenwerk in `formaatblad.js`, getest). Elk formaat is een tijdelijk blad met de oppervlakte van de drukkaart, gedeeld door "Iconen en tekst", en een eigen uitsnede (alles, parcours of het huidige blad). Papier wordt een PDF die verkleind wordt (`maal` in `pdfBestand`, de afloop blijft echt 3 mm), schermformaten een PNG. Is er opzij plaats, dan schuift de kaart weg van de legende. De keuze zit in `instellingen.formaten`; de drukkaart zelf verandert niet. `exportrij.jsx` tekent de bladen één voor één buiten beeld; ook "Alle versies als PDF" gebruikt dat.

## Zones op gras

Ligt een zone met strepen (`vlakStijl: 'banen'`) voor minstens 60 % op zichtbaar gras, dan knipt `scene.js` ze bij op de afgeronde rand van dat gras en op de wegen (`opGras`, `padRingen`, `knipGras`). Zo steekt ze niet uit over de straat. De strepen van alle zones lopen in dezelfde maat door, zodat buren op elkaar aansluiten. De getekende zone zelf verandert niet.

## Kleuren per groep

`kleurgroep.js` deelt elk icoon in bij een groep: publiek, VIP, pers en media, TV, EHBO of parcours. Eerst telt een woord in de naam (VIP, TV, media, pers), dan de tekening. `iconen.kleurgroep` bewaart per groep `{ aan, kleur }`, `iconen.ingroep` de eigen keuze per icoon (leeg = eigen kleur). Er verandert pas iets na "Kleuren toepassen"; dan krijgen de iconen gewoon hun `kleur` en `teken`, dus druk, legende en digitale kaart volgen vanzelf. Alle groepen staan standaard aan; parcours heeft de donkerblauwe kleur van de parcourslijn, VIP een lichter blauw.

## Digitale kaart op een eigen domein

Per digitale kaart in te stellen bij Link en QR-code (`DomeinPaneel.jsx`, `eigenadres.js`): `domein` en `domein_pad` op `maps.bezoekerskaarten` (migratie 0139, uniek per domein en pad, één organisatie per domein). `middleware.ts` herkent een vreemd domein (`klantDomein` in `lib/org.ts`) en stuurt alles naar `/kd/<domein>/<pad>`; daar zoekt `opDomein` de kaart. App, login en API zijn er niet te bereiken. De gegevens zelf blijven op `/k/<slug>/...` van hetzelfde domein, de service worker geldt er voor het hele domein (`data-eigen`) en de cookie van de toegangscode heeft er pad `/`.

Koppelen: het domein toevoegen in Vercel en een CNAME-record zetten. De app kijkt dat na via `https://<domein>/k/domein.json` en de publieke DNS. Pas als het werkt, kan het adres in de link en de QR-code (`instellingen.eigenAdres`). Een volledig domein zonder `map.` ervoor heeft een A-record nodig in plaats van een CNAME.

## LED-schermen op trailer

`ledscherm.js` tekent elke LED-trailer uit het plan in 3D: de trailer in de stand `parameters.rot`, het scherm los daarvan in de stand `parameters.kop_rot`, net als in Toolen Maps. De maat van het beeld komt uit de naam van het element (7 × 4 m). Kijkt een scherm weg van de lezer, dan zie je de achterkant; de gloed op de grond (`schermLicht`) toont waar het beeld is. De gloed bestaat uit vlakken in elkaar, geen kleurverloop, zodat ze ook in de PDF vector blijft.

Instellingen op de regel, voor alle schermen samen: `scherm3d`, `schermGroot` (standaard 1,8 keer de echte maat), `schermLicht` en `schermIcoon`. Een scherm op de kaart anders draaien dan in het plan: `instellingen.schermDraai[item]`. Automatisch geplaatste iconen wijken uit; wat met de hand gezet is, blijft staan. Op de gsm staat het icoon er tot het scherm groot genoeg in beeld is (`d3`).
