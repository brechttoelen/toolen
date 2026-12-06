# Beveiligingscontrole Toolen Maps (6 dec 2026)

Red-team-controle op de live omgeving: databank (RLS, functies, rechten), opslag, API-routes, aanmelden, deellinks, invoer en weergave, beveiligingskoppen en afhankelijkheden. Geen aanvallen op productie uitgevoerd; rechten getest door de functies na te bootsen als een lid, een niet-lid en een deellinkhouder.

## Opgelost

| # | Ernst | Bevinding | Oplossing |
|---|---|---|---|
| 1 | Hoog | Bestanden in mappen zonder organisatie of plan (`doeken/` met drukbestanden, `bibliotheek/`, `vast/`) waren leesbaar én oplijstbaar via de opslag-API voor elke ingelogde gebruiker van elke organisatie en voor elke deellinkhouder. In een multi-tenant platform kon een klant zo de drukbestanden van een andere klant ophalen. | `0079_opslag_per_organisatie`: zo'n bestand is enkel nog leesbaar als het gebruikt wordt door een bibliotheekelement of vaste aansluiting die je mag zien, of als je het zelf oplaadde. Getest: lid FLCS ja, niet-lid nee, ongebruikte bestanden nee. |
| 2 | Laag | Triggerfuncties `koppel_persoon_account` en `koppel_lid_personen` waren aanroepbaar via de API. | Uitvoerrecht ingetrokken. |
| 4 | Midden | Deellinks zonder vervaldatum (37 van 37), ook met de contactenlijst. | `0080_deellink_vervaldatum`: nieuwe links vervallen standaard 14 dagen na het einde van de wedstrijd (zonder datum: 90 dagen); bestaande links kregen dezelfde datum (nooit vroeger dan binnen 14 dagen). "Zonder einddatum" kan nog door de datum in Delen leeg te maken. |
| 5 | Midden | Geen `script-src` in de CSP. | CSP met nonce en `strict-dynamic` in **rapportmodus** (`middleware.ts`); overtredingen komen als "CSP: …" in Beheer › Systeem › Fouten (`/api/csp`). Na een week nakijken en dan afdwingen. |
| 3 | Midden | Productie-afhankelijkheid `dompurify` (via jspdf) met gekende lekken. | `npm audit fix`: 0 lekken in productie-afhankelijkheden. Overblijvend: enkel ontwikkeltools (eslint, typescript-eslint, cross-spawn). |

## Te doen (keuze of actie van Brecht)

| # | Ernst | Bevinding | Voorstel |
|---|---|---|---|
| 6 | Laag/midden | "Leaked password protection" van Supabase Auth staat uit (controle tegen gelekte wachtwoorden via HaveIBeenPwned). | Aanzetten in Supabase › Authentication › Passwords. Kan enkel in het dashboard. |
| 7 | Laag | Elke bewerker van elke organisatie kan bestanden opladen in `doeken/`, `bibliotheek/` en andere gedeelde mappen (niet overschrijven, wel opslag vullen). Bucket zonder limiet op bestandstype. | Nieuwe uploads onder `<organisatie>/...` zetten en `pad_schrijven` voor gedeelde mappen beperken. |
| 8 | Laag | Deellinktokens staan leesbaar in de databank (uitnodigingen wel als hash). Bij een databanklek werken de links. | Tokens als hash bewaren bij een volgende grote aanpassing van de deellinks. |
| 9 | Info | `maps.backups` bevat volledige kopieën met persoonsgegevens, enkel leesbaar voor platformbeheer. | Bewaartermijn nakijken (GDPR). |

## Nagekeken en in orde
- **RLS**: aan op alle tabellen; policies per organisatie (`mijn_organisaties`) met beperkende policies per plan/event, module en werkplek. Tabellen zonder policy (`backups`, `brug_sessies`, `fouten`, `kaartbron_status`, `mail_log`) zijn dus dicht voor de API.
- **Functies met verhoogde rechten** (123): allemaal met vaste `search_path`; elke functie met een id of organisatie als invoer controleert lidmaatschap of rol. Publiek aanroepbare functies vragen een token van ≥ 20 tekens (deellinks: 64 hex-tekens, ± 244 bits).
- **Rollen**: enkel een eigenaar maakt of wijzigt eigenaars (trigger), minstens één eigenaar blijft, uitnodigingen gebonden aan het e-mailadres en 7 dagen geldig, MFA verplicht behalve bij Microsoft via de hub.
- **Organisatie van een rij** wordt afgeleid van het plan; een rij met een plan van een andere organisatie wordt geweigerd.
- **Bestandsroute `/b/`**: rechten per pad in de databank, zelfde antwoord voor "bestaat niet" en "mag niet", HTML/SVG/JS nooit als pagina (tekst + `sandbox`-CSP + `nosniff`).
- **Aanmelden**: geen open redirect (`veiligVerder`), herstellinks altijd naar `login.toolen.be` (geen host-header-kaping), wachtwoord vergeten zonder hint of het adres bestaat en met limiet, wachtwoord wijzigen vraagt eerst de tweede stap, hub-brug met PKCE-geheim in cookie.
- **API-routes**: alle routes controleren aanmelding en rol; cron-routes met `CRON_SECRET`; geen SSRF (vaste doeladressen); DWG-omzetting begrensd op 4 MB.
- **Weergave**: geen ongefilterde HTML uit invoer; SVG-borden escapen alle tekst; React 19 blokkeert `javascript:`-links.
- **Koppen**: HSTS met preload, `nosniff`, `frame-ancestors 'self'` (deellinks mogen ingebed), geen `X-Powered-By`.
- **Geheimen**: enkel publieke sleutels in de browser (Supabase publishable, Esri); de service-sleutel blijft op de server.
