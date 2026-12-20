# Databank Toolen

Project: `toolen` (hlpurcdeouegvphvwygu). Migraties staan hier in `db/`, niet in `supabase/migrations/`, zodat niets automatisch draait. Elke migratie voer je zelf uit in de SQL Editor.

## 0001_basis.sql

Schema `maps`, multi-tenant:
- `organisaties`, `leden`, `uitnodigingen`, `profielen`, `platform_beheerders`, `logboek_organisatie`
- alle tabellen van FLCS Maps (eindtoestand van flcsmaps_001 … 032) met `organisatie_id`
- RLS per organisatie en per status (proef, actief, achterstallig, alleen_lezen, geblokkeerd, verwijderd)
- plaatsen en lezers per pakket, laatste eigenaar beschermd, pakket enkel via Toolen te wijzigen
- deellinks zonder login, met de organisatie erbij
- bucket `maps` (publiek lezen), realtime op items, prullenbak, lagen, opmerkingen, plannen

Getest op een lokale Postgres met Supabase-stubs: `test_0001.sql` (41 controles, alle geslaagd).

De app stuurt de actieve organisatie mee in de header `x-organisatie` (slug uit het adres). Zonder header ziet een gebruiker de organisaties waarvan hij lid is, en komt een nieuwe rij in zijn enige organisatie.

### Uitvoeren

1. SQL Editor → inhoud van `0001_basis.sql` plakken → Run.
2. Project Settings → Data API → Exposed schemas: `maps` toevoegen → Save.
3. Authentication → URL Configuration:
   - Site URL: `https://login.toolen.be`
   - Redirect URLs: `https://*.toolen.be/**` en `https://toolen-theta.vercel.app/**`

### FLCS als eerste organisatie (na je eerste login)

Eerst één keer inloggen op `login.toolen.be` met een link per mail, zodat je gebruiker bestaat. Daarna in de SQL Editor (e-mailadres aanpassen):

```sql
insert into maps.organisaties (slug, naam, kort, status, plaatsen, lezers_max, pakket)
values ('flcs', 'Flanders Classics', 'FLCS', 'actief', 25, 100, 'organisatie');

insert into maps.leden (organisatie_id, user_id, rol)
select o.id, u.id, 'eigenaar' from maps.organisaties o, auth.users u
where o.slug = 'flcs' and u.email = 'JOUW@ADRES';

insert into maps.platform_beheerders (user_id)
select id from auth.users where email = 'JOUW@ADRES';
```

Dan werkt `flcs.toolen.be/maps` (nog leeg: de FLCS-data verhuist in fase 5).

## 0002_import_flcs.sql

Kopieert FLCS Maps uit het Publitool-project naar de organisatie `flcs` in Toolen. De FLCS-databank wordt enkel gelezen; Publitool blijft werken. Mag opnieuw gedraaid worden (wist eerst de vorige import van flcs).

1. In het **Publitool-project**: Connect → Session pooler → noteer de host (bv. `aws-0-eu-central-1.pooler.supabase.com`). Het databankwachtwoord vind je onder Database settings.
2. In de SQL Editor van **Toolen**: `0002_import_flcs.sql` plakken, `HOST` en `WACHTWOORD` invullen (stap 1 van het script), Run.
3. Onderaan staat de controle: per tabel bron = toolen → `ok`. Op het einde worden de verbinding en het wachtwoord weer verwijderd.
4. Bestanden: open `flcs.toolen.be/maps/beheer/import` (of `toolen-theta.vercel.app/maps/beheer/import?org=flcs`) → Kopiëren. Enkel voor platformbeheerders.

Lokaal getest met een nagebootste FLCS-bron (adressen omgezet, gebruikers gekoppeld, twee keer na elkaar gedraaid).

Koppelingen met stock en GridLab staan enkel aan voor organisaties met de module `stock` of `gridlab` (in `organisaties.modules`). In Toolen bestaan die schema's niet, dus voorlopig uit.

## 0003_beheer.sql

Rechten voor het platformbeheer (`/beheer`) en het ledenbeheer per organisatie (`/instellingen`): platform ziet leden, uitnodigingen en profielen van alle organisaties; organisatie aanmaken met eerste eigenaar; uitnodigen als eigenaar (enkel platform of eigenaar); logboek bij wijzigingen van pakket, plaatsen, modules en status. Getest: `test_0003.sql` (18 controles).

Uitvoeren: plakken in de SQL Editor van Toolen → Run. Mag vóór 0002.

## 0004_modules.sql

Modules uit het pakket afdwingen: items van Signalisatie, Stroom, Stellingbouwer, Binnenplan en Branding kunnen zonder die module niet gemaakt of gewijzigd worden (verwijderen mag, bestaande blijven zichtbaar). De editor schermt hetzelfde af: werkruimtes, panelen, stellingbouwer, binnenplan, vrij papierformaat en rasterplan, opbouwmodus, deellink per leverancier. Getest: `test_0004.sql`.

Na het uitvoeren: in `/beheer` bij elke organisatie de juiste modules aanvinken (een organisatie zonder modules heeft enkel de basis).

## 0005_pakketten.sql

Pakketten als tabel (`maps.pakketten`), te beheren in `/beheer` → Pakketten (plaatsen, lezers, vaste modules, modules naar keuze, prijzen, proefdagen). Een pakket kiezen bij een organisatie neemt plaatsen, lezers en modules over; daarna kan je per organisatie afwijken (het scherm toont waar). Koppelingen (stock, gridlab) blijven staan.

Ook: enkel gekende modules in `organisaties.modules`; een nieuwe organisatie neemt lege waarden uit het pakket; de modulebewaking op items is verfijnd: een bestaand item met stroom of doeken verplaatsen, hernoemen of de modulegegevens eraf halen mag, enkel toevoegen of wijzigen van die gegevens wordt geweigerd. Getest: `test_0005.sql`. Mag opnieuw gedraaid worden.

Uitvoeren: plakken in de SQL Editor van Toolen → Run.

## 0006_beveiliging.sql

Opruiming na de beveiligingscontrole van Supabase: `maps.toegang` is geen security definer view meer (nu een functie plus een view met security_invoker, enkel lezen); functies voor ingelogde gebruikers zijn niet meer zonder login aan te roepen (deellinks en `uitnodiging_info` blijven open); vaste search_path voor de laatste hulpfuncties. Uitgevoerd op 9 nov 2026.

## 0007_events.sql

Events (naam, datum, kleur, plaats) en `plannen.event_id`. Het overzicht groepeert plannen per event; zonder deze migratie valt het terug op de editie van de plannen. Bestaande plannen met een editie krijgen automatisch een event zonder datum. Getest: `test_0007.sql`.

## 0008_ontvangers.sql

Delen en exporteren samen: een ontvanger (tentenbouwer, politie, stad) is een deellink met onderdelen (`opties.onderdelen`): plannen met eigen lagen, mappen, fase, kader en verborgen items, 3D van een element, binnenplannen en plannen per werkplek (die laatste enkel in de PDF). `deel_link_lezen` krijgt een tweede parameter `p_deel` (welk onderdeel); oude links zonder onderdelen werken zoals voorheen. Een hele map kiezen neemt ook lagen mee die er later bijkomen. Bestaande PDF-profielen worden ontvangers met de link uit. De laatste PDF van een ontvanger staat in `opties.laatste_pdf` (bestand in de bucket onder `<organisatie_id>/ontvangers/<id>/`). Getest: `test_0008.sql`. Mag opnieuw gedraaid worden. Uitgevoerd op 10 nov 2026.

## 0009_flcs_bijwerken.sql + flcs_bijwerken.sql

De laatste stand uit FLCS Maps ophalen, zo vaak als nodig, zonder te wissen wat in Toolen gemaakt werd. Vervangt `0002_import_flcs.sql` (die wist alles van flcs en kopieerde opnieuw). De eerste keer is het de volledige import.

Uitvoeren: `flcs_bijwerken.sql` plakken in de SQL Editor van Toolen, HOST en WACHTWOORD van het Publitool-project invullen → Run. Het wachtwoord staat enkel tijdens de run in de databank, ook bij een fout wordt de verbinding weer verwijderd. Daarna de bestanden kopiëren via `/maps/beheer/import`.

Per plan (vingerafdruk van plan, lagen, fasen en items): `nieuw`, `bijgewerkt` (gewijzigd in FLCS, FLCS wint), `ongewijzigd` (wat je in Toolen aanpaste blijft), `conflict` (gewijzigd in FLCS én Toolen: overgeslagen, met `flcs_bijwerken(true)` wint FLCS) of `weg in FLCS` (blijft in Toolen). Ontvangers, events, eigen versies en opmerkingen in Toolen blijven staan; items houden hun id. Bibliotheek, leveranciers en vaste aansluitingen: de recentst gewijzigde versie wint. Lokaal getest met een nagebootste FLCS-databank. Functie uitgevoerd op Toolen op 10 nov 2026. Eerste import op 10 nov 2026 via Claude (tijdelijke leesgebruiker `toolen_lezer` in FLCS, daarna verwijderd): 6 plannen, 1.223 items, 1.061 bibliotheekelementen, 92 bestanden nog te kopiëren.

## 0010_inloggen_limieten_systeem.sql

- **MFA:** wie met een wachtwoord inlogt, moet ook een code uit een app geven (aal2), anders geeft de databank niets terug (`mijn_organisaties`, `lid_van`). Platformbeheer vraagt altijd aal2. Inloggen met Microsoft, Google of een e-mailcode zonder MFA blijft werken voor gewone leden.
- **Twee apparaten:** trigger op `auth.sessions`: een derde aanmelding verwijdert de oudste; gelogd in `maps.sessie_log`. Het oude apparaat merkt dat binnen een minuut (`sessie_geldig`) en meldt zich af.
- **Limieten:** `pakketten.max_events_jaar`, `max_deellinks`, `max_opslag_mb` (leeg = onbeperkt), afwijken per organisatie in `organisaties.limieten`. Events en deellinks worden bewaakt (plan zonder event telt als event); opslag enkel getoond.
- **Systeem:** `platform_systeem()` voor `/beheer?blad=systeem`.

Getest: `test_0010.sql`. Uitgevoerd op Toolen op 10 nov 2026.

Gsm kwijt (MFA herstellen voor iemand): in de SQL Editor `delete from auth.mfa_factors where user_id = (select id from auth.users where email = '…');`

### Nog open

- Bestanden: lezen is publiek, opladen kan iedereen die in een organisatie mag schrijven, wijzigen en wissen enkel wie het bestand opleverde of een beheerder. Paden per organisatie (`<organisatie_id>/…`) volgen bij de dataverhuis.
- Stock (`logistiek.artikels`) en GridLab bestaan niet in dit project: die schermen tonen voorlopig niets (fase 4).

## 0011_toegang (inloggen, uitnodigen, toegang per evenement)

- Inloggen: bedrijfscode (de slug, bv. FLCS) + e-mail + wachtwoord, daarna altijd een code uit een app (aal2).
  Microsoft of Google enkel als het platform die per organisatie aanzet (`organisaties.sso`); dan doet het bedrijf zelf de tweede stap.
- Uitnodigen gaat via `/api/uitnodigen` (mail via Brevo). Het token staat enkel als hash in de database, 7 dagen geldig, één keer bruikbaar.
- `leden.event_ids` / `uitnodigingen.event_ids`: null = alle evenementen. Restrictieve policies `evenementen` op events, plannen en alles erin.
- Tweestapsverificatie wissen (gsm kwijt): beheerder via Instellingen › Leden, eigenaar enkel via het platform. Wordt gelogd.
- Test: `test_0011.sql` (rolt alles terug).

Nodig in Vercel (Production en Preview), nooit in de code:
- `SUPABASE_SERVICE_ROLE_KEY` (Supabase › Project settings › API keys › secret)
- `RESEND_API_KEY` (aangeraden, EU) of `BREVO_API_KEY`, `MAIL_VAN` (bv. no-reply@toolen.be), optioneel `MAIL_VAN_NAAM` (standaard "Toolen Maps")

In Supabase (Authentication):
- Sign up uitzetten ("Allow new users to sign up" uit): accounts komen enkel nog via een uitnodiging.
- Minimum wachtwoordlengte op 12.
- Email-provider: magic links en e-mailcodes niet meer gebruikt door de app.

## 0012_werkplekken (bewerker beperken tot werkplekken)

- `leden.werkplekken` (null = het hele plan): bv. `{stroom}` voor de elektricien. Enkel voor bewerkers.
- `items.werkplekken` berekent de database bij elke wijziging (`maps.werkplekken_van`), met dezelfde regels als de lens van de werkplekken in de editor.
- Beperkt: items enkel van die werkplekken maken, wijzigen, wissen; van het plan enkel de instellingen van die werkplekken; geen lagen, fasen, versies, deellinks, plannen of events.
- Test: `test_0012.sql`.

## 0013_huisstijl (eigen logo en kleuren)

- `organisaties.huisstijl` = `{ primair, accent, logo_licht, logo_donker, toolen_verbergen }`, enkel door het platform (Platformbeheer › organisatie › Huisstijl).
- Zichtbaar enkel met de module `huisstijl`. Logo's in de bucket onder `huisstijl/<organisatie>/` als PNG.
- `maps.huisstijl(slug)` en `maps.huisstijl_deellink(token)` zijn publiek (inlogscherm, deellink).
- Test: `test_0013.sql`.

## 0043–0050 · Projectfiche

Zie `docs/BOUWPLAN-projectfiche.md`. Nieuwe tabellen voor de fiche per site (plan): personen, vennootschappen, team per site, leveranciers per site met leveringen, offertes, facturen en budget, taken met een regel per dag, laadlijst, catering en notities.
Elke tabel krijgt dezelfde regels via `maps.fiche_tabel()`: lezen als lezer, schrijven als bewerker, binnen de events van het lid, schrijven enkel met de module `fiche`. Geld (offertes, facturen, budget, cateringprijzen) enkel voor eigenaars, beheerders en leden met `leden.financieel`.
Lezers wijzigen enkel de status van hun eigen taakdagen via `maps.taakdag_status()`.
Getest met `test_0043_fiche.sql` (10 controles, alle geslaagd op 17 nov 2026).

## 0051 · Fiche overnemen en delen

`maps.fiche_overnemen(van, naar)` neemt de fiche mee naar een gekopieerd plan (items via `items.bron_item_id`, lagen op naam). Gebeurt vanzelf bij Nieuw plan → kopie van een bestaand plan, of met de knop in de tab Info.
`maps.deel_link_taken(token)` geeft de taken van de persoon achter een deellink, zonder login.
Getest met `test_0051_fiche_stroom.sql`.

## 0052 · Fiche aan voor Flanders Classics

Zet de module `fiche` aan voor flcs bij de eerste uitrol.

## 0125_hub_mobiliteit.sql

`maps.hub_lezen` geeft per item ook het id en de mobiliteitsvelden (`velden.mob`: soort, doelgroep, type, groep, plaatsen, route, deel_van, telt, wijze). Voor de verkeersstatus per aanrijroute en doelgroep in het live-dashboard van de FLCS Hub. Uitgevoerd op 20 december 2026.
