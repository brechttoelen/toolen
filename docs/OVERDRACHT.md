# Overdracht Toolen Maps (5 dec 2026)

Voor een nieuwe chat. Eerst `STAND-VAN-ZAKEN.md` lezen (in de repo onder `docs/`, in het project als `claude/toolen-maps-stand-van-zaken.md`): omgeving, werkafspraken, wat er staat, datamodel, open punten. Dit document vult aan met wat daar niet in staat.

## Omgeving (aanvulling)
- FLCS-projecten enkel lezen, tenzij Brecht iets uitdrukkelijk vraagt: hub `ecqfvrxbvmznxxsykgxp` (flcs-hub), Publitool `vojkrpenkqsphaflsdfh` (flcs-pub). Schrijven in de hub-databank niet rechtstreeks.
- Testplan: `93f5a5f1-6c3f-4674-9a22-53a4d3c2ba8f` op `proeftuin.toolen.be`. Item openen: `/maps/<plan>?item=<id>&c=<lng>,<lat>&z=20`. Fiche: `/maps/<plan>/fiche?tab=planning&onderdeel=voorbereiding&taak=<id>`.
- Aanmelden FLCS via de hub-brug (Microsoft): `lib/ssoBrug.ts`, `app/auth/brug/*`; rollen viewer/editor/admin/superadmin = lezer/bewerker/beheerder/eigenaar.

## Afspraken (aanvulling)
- Echt plan (WK Oostende): data aanpassen op Brechts vraag mag (contacten importeren, taken toevoegen), maar geen wijzigende knoppen in de UI zonder vraag.
- Aankopen tot aan de betaalstap; downloads vragen toestemming; cookies afwijzen; `node_modules` niet patchen.
- Een bouwer lokaal testen: tijdelijk `app/proef/page.jsx` met `dynamic(..., { ssr: false })`, `npx next dev -p 3111`, Playwright. `app/proef` verwijderen voor de build.

## Contacten importeren (patroon)
SQL DO-blok: leverancier opzoeken of maken (soort extern/partner/stad), personen invoegen (bestaand e-mailadres overslaan), dan in `plannen.instellingen` `contacten_extra`, `contact_categorie` en `contact_wat` bijwerken. Teamleden: persoon bij de eigen leverancier "Flanders Classics NV" (`d34a0164-…`) + rij in `site_rollen`.

## Openstaand van vroeger (niet opnieuw nagevraagd)
- Stadia: zoeken en route zodra `NEXT_PUBLIC_STADIA_SLEUTEL` in Vercel staat (Brecht zet de sleutel).
- Paarse heklijn in "TS Overijse 26" vervormd; "Binnenplan openen · 1 items" (taalfout).
- Wachtwoord voor Flanders Classics-adressen echt blokkeren in plaats van verbergen; periodieke rolcontrole via de hub.
- Geparkeerd: stadsplan-traject (grote DWG, Lambert 72).
