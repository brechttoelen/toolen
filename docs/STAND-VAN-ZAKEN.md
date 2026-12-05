# Toolen Maps: stand van zaken (5 dec 2026)

Bron in de repo: `docs/STAND-VAN-ZAKEN.md` (hier bijwerken). Een kopie staat in het Claude-project "Toolen maps" (`claude/toolen-maps-stand-van-zaken.md`). Oudere nota's in `docs/` (ONTWERP-*, BOUWPLAN-projectfiche, FLCSMAPS-VOORTGANG) zijn van midden november en beschrijven de keuzes van toen, niet de huidige app.

## 1. Omgeving

- Repo `brechttoelen/toolen`: Next.js 16 (zie `AGENTS.md`: niet de Next die je kent), React 19, MapLibre 6. Vercel, project `toolen`. Productie `*.toolen.be` (`flcs.toolen.be`, `proeftuin.toolen.be`, `login.toolen.be`).
- Supabase Toolen `hlpurcdeouegvphvwygu`, schema `maps`. Migraties in `db/00xx_*.sql` en in `lib/migraties.ts`; laatste: `0078_persoon_account_koppelen`.
- Echt plan: WK Oostende `ecbcfa70-79da-421b-9034-b8a4ce34978c` (wedstrijd 29–31 jan 2027, org `edeb100d-…`). Collega's werken er live in. Testplan op `proeftuin.toolen.be`.
- Cronjobs (`vercel.json`): kaartbronnen 05:20, voorbereiding-herinneringen 05:40 (`/api/platform/voorbereiding`).

## 2. Werkafspraken

- Nederlands, beknopt. Geen emoticons in de UI, iconen uit `components/maps/iconen.jsx` (`Icoon`). Teksten met hoofdletter.
- Commit: `git -c user.name=brechttoelen -c user.email=brecht.toelen@start-box.be commit`. Geen Co-Authored-By- of Claude-Session-regels.
- Rechtstreeks naar `main`. Voor elke push: `npx tsc --noEmit`, `npx eslint -c /tmp/eslint.fiche.mjs <bestanden>`, `npx vitest run` (166 tests), `npm run build`, `git pull --rebase origin main`.
- Pas "live" melden als Vercel klaar is: `gh api repos/brechttoelen/toolen/commits/<sha>/status`. In de PWA moet de gebruiker soms "Update afronden" tikken.
- Vercel bouwt niet als enkel `db/`, `docs`, `*.md` of `tests` wijzigen (`scripts/bouwen-nodig.sh`).
- Migraties draaien zonder te vragen; ook in `lib/migraties.ts` zetten.
- Geheimen nooit via de chat; FLCS-repo's niet aanraken; e-mailadres van Brecht is privé.
- Live nakijken met Claude in Chrome (screenshot met `save_to_disk`, sturen met SendUserFile) als de extensie verbonden is.
- Er werken soms twee chats tegelijk aan de app (vooral de gsm-app): altijd eerst pullen.

## 3. Wat er staat

### Kaart-editor (web)
Lagen, fasen, bibliotheek (~1.180 elementen), werkruimtes (Plan, Signalisatie, Stroom, Veiligheid, Branding, TV), deellinks, PDF/Excel. Bouwers:
- Truss: vaste vorm met maten in het zijpaneel (Boog, Wand, Kubus, Toren; `trussvorm.js`, `velden.truss.vorm`) of vrij in de trussbouwer (`TrussTeken.jsx`, rastermodel in `trussraster.js`). Bij de leverancier één regel per constructie ("Trussboog H30V 3 × 2 m", of "Trussconstructie … buitenmaat, m truss"), geen losse stukken.
- Stelling (`StellingBlok`, `StellingStudio`), wanden, binnenplannen.

### Projectfiche per site (`/maps/<plan>/fiche`, `components/fiche/`)
Tabs (`tabs.js`): Overzicht, Planning, Leveranciers, Machines, Laadlijst, Catering, Budget, Contacten, Locaties, Mobiliteit, Notities, Instellingen. Per organisatie aan/uit.

**Planning** (`TabPlanning.jsx`, `TaakPaneel.jsx`, tabel `taken` + `taak_dagen`)
- Onderdelen: Opbouw tot afbraak, eigen pagina per soort (bv. Programma), Voorbereiding, To-do.
- Taak: dagen relatief tot de wedstrijd, uren (nacht loopt door), periode, soort, team (`team` jsonb: verantwoordelijk/mee/uitvoerder, meerdere firma's), koppelingen met de kaart, machines, leveringen.
- Wie: keuzelijst eerst uit de contactenlijst (ons team, firma's in de lijst), daarna andere collega's/contacten; getypte naam die als contact bestaat wordt gekoppeld.
- **Voorbereiding** (`Voorbereiding.jsx`, helpers `vbkern.js`): groepen Te laat/Deze week/Volgende week/Later/Zonder deadline, of per thema/wie; Voor wie-filter; statussen Te doen/Bezig/Wacht op extern/Klaar; thema's (`instellingen.voorbereiding_themas`); stappen, wacht op + sinds, info met klikbare links, bijlagen (storage `<plan>/voorbereiding/<taak>/`); overnemen uit andere editie (deadlines relatief); herinneringsmails per site aan/uit (`instellingen.voorbereiding_herinneren`). Paneel volledig bewerkbaar zonder Instellen.
- **To-do** (`Todos.jsx`): de terreinmeldingen uit de app (`opmerkingen`), afvinken via rpc `todo_status`, paneel met tekst, voor wie, dag, taak, foto's.

**Contacten** (`TabContacten.jsx`)
- Uniforme lijst: ons team (`site_rollen`) + firma's die op de kaart staan, leverancier zijn, een taak hebben, partner zijn of teamleden hebben (`contactFirmas()`).
- Firma als samengevoegde cel, categorieën instelbaar (`contact_categorieen`, `contact_categorie`), "wat doen ze" per firma (`contact_wat`), hoofdcontact (ster), telefoonnummers genormaliseerd (`telefoon.js`), export Excel/PDF, live deellink (`/d/c/<token>`).
- "Nog niet in de contacten": firma's op de kaart en verantwoordelijken uit de planning, met In team / Firma toevoegen / negeren.
- Personen worden automatisch aan hun account gekoppeld via e-mail (migratie 0078), nodig voor "Voor mij".

**Delen/export**: tabs Links en Export, profielen (ook eigen profielen, `deel_profielen`).

### Gsm-app (PWA, `components/mobiel/`)
Tabs: Vandaag (eventdag), Kaart, To-do, Events, Meer. Zwevende tabbalk zoals de FLCS Hub; actieknoppen en "Nieuwe to-do/taak" zweven er als glazen kaart boven. Eén kopstijl: grote titel bovenaan de inhoud; enkel de kaart met plan heeft een balk.
- To-do-tab: To-do's (met foto's tekenen) en Voorbereiding (`VoorbereidingMob.jsx`: Voor mij/Alles open/Klaar, afvinken, status, info, stappen, bijlagen).

## 4. Datamodel (belangrijkste, schema maps)
- `events` → `plannen` (= site; `instellingen` jsonb met o.a. contact- en voorbereidingsinstellingen), `lagen`, `fasen`, `items` (`velden` jsonb, o.a. `truss`, `stelling`, `herkomst`).
- `leveranciers` (soort extern/eigen/stad/partner), `personen` (leverancier_id, user_id, email, telefoon, functie), `site_rollen`, `site_leveranciers`, bestelregels, `leveringen`.
- `taken` (soort, voorbereiding, deadline_anker/dag, status open/bezig/wacht/bevestigd/klaar, team, periode, stappen, wacht_op, wacht_sinds, bijlagen, herinnerd_op), `taak_dagen`, `taak_koppelingen`, `taak_machines`.
- `opmerkingen` (to-do's), `deel_links`, `deel_profielen`.

## 5. Open en ideeën
- Herinneringsmails voorbereiding: gebouwd, nog niet in echt gebruik getest.
- Bijlagen staan in de bucket `maps`; nakijken of die privé blijft voor gevoelige documenten (vergunningen).
- Leveranciers nog deels op naam gekoppeld (`items.velden.herkomst`) in plaats van op id.
- Facturen (manueel, PDF, Peppol) en budget verder uitwerken.
- Trussbouwer: enkel rechte hoeken.
- Oude losse bibliotheekelementen "Trussboog" en "Truss-kubus" kunnen weg zodra niemand ze nog gebruikt.
