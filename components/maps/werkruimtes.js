'use client';

// Werkruimtes: één plan, vier blikken. Plan toont alles; Signalisatie, Stroom en
// Veiligheid zijn een lens op dezelfde data: eigen gereedschap, eigen paneel links,
// eigen detail rechts, kerncijfers onderaan en de rest van de kaart gedimd.
// Geen aparte data: alles blijft gewone items.

import { isSign, instSign } from './signalisatie';
import { stroomVan, isKastNaam } from './stroom';
import { veiligheidVan, isPubliekeStructuur } from './veiligheid';
import { isVerkeer } from './verkeer';
import { dragerVan, brandingCijfers } from './branding';
import { isKabelcam } from './kabelcam';
import { isMobItem, geldtOp } from './mobiliteit';
import { parcoursRollen, inbeeldInst, inbeeldCijfers, rolVan } from './parcoursrol';
import { isPost, crewCijfers, CREW_MAP } from './crew';
import { isIt, itBerekening, itCijfers, IT_KLEUR, AP_OM } from './it';

export const WR_SLEUTEL = 'fm-werkruimte';
// Module uit het pakket die een werkruimte nodig heeft (Plan heeft er geen nodig).
export const WR_MODULE = { sign: 'signalisatie', stroom: 'stroom', veiligheid: 'veiligheid', branding: 'branding', planning: 'fiche', crew: 'crewdesk' };

// Gereedschap van een werkruimte. Soorten:
//   { id }                       bestaand gereedschap uit gereedschap.js (selecteer, route, meten, vast …)
//   { id, element: (el) => bool } bibliotheek-element plaatsen; meerdere treffers = keuzelijstje
//   { id, lijn: {…} }            lijn tekenen met vooringevulde velden (kabel)
//   { id, punt: {…} }            punt zetten met vooringevulde naam (PPO)
//   { id, actie: 'signZet' }     bordpunt zetten (bestaande zetmodus van Signalisatie)
//   { id, actie: 'verkeerZet' }  verkeersbord zetten (het bord kies je in het paneel)
//   { id: 'kabel' }              kabel: klik bron/kast, dan verbruiker (eigen klikmodus in de editor)
//   scheiding: true              dit gereedschap begint een nieuwe groep in de balk (dunne lijn erboven)
// Dezelfde filters dienen in het binnenplan (menu Stroom), vandaar export.
export const elStroomBron = (el) => el.categorie !== 'Veiligheid' && Number(el.eigenschappen?.kva) > 0 && !el.eigenschappen?.eigen_generator;
// Stekkerdoos of verdeeldoos: kleine kast (ingang Schuko of CEE, n × Schuko) uit de bibliotheek.
export const elStekkerdoos = (el) => !!el.eigenschappen?.stekkerdoos;
export const elKast = (el) => !elStekkerdoos(el) && Number(el.eigenschappen?.ampere) > 0 && (el.eigenschappen?.rol === 'kast' || isKastNaam(el.naam));
// Verwarming (heaters, boilers) als stroomverbruiker: alles uit de categorie Verwarming met een aansluiting of vermogen.
const heeftVerbruik = (el) => (Array.isArray(el.eigenschappen?.aansluitingen) ? el.eigenschappen.aansluitingen.length > 0 : Number(el.eigenschappen?.kw) > 0);
export const elVerwarming = (el) => (el.categorie === 'Verwarming' || /heater|verwarm|boiler/i.test(el.naam || '')) && heeftVerbruik(el);
// Andere verbruikers (podium, koelwagen, laadpaal, scherm …): alles met een vermogen of aansluitingen dat geen bron, kast of verwarming is.
export const elVerbruiker = (el) => heeftVerbruik(el) && !elStroomBron(el) && !elKast(el) && !elStekkerdoos(el) && !elVerwarming(el);
const elVeilig = (soort) => (el) => veiligheidVan(el) === soort;
// TV: camerastelling-sjablonen (stelling met camera), losse camera's, kranen en crane-dekken, compound.
export const elCameraStelling = (el) => !!el.eigenschappen?.stelling && !!el.eigenschappen?.stelling3d?.camera;
export const elTvCamera = (el) => !elCameraStelling(el) && !el.eigenschappen?.kraan && (el.eigenschappen?.subgroep === "Camera's" || !!el.eigenschappen?.tvcamera);
// Op naam telt alleen wat bij TV of stellingbouw hoort (crane-dek): een spoelbak met '1 kraan' of een brandkraan is geen camerakraan.
export const elKraan = (el) => !!el.eigenschappen?.kraan || (/crane|kraan|jib/i.test(`${el.naam} ${el.eigenschappen?.familie || ''}`) && ['TV-compound', 'Stellingbouw'].includes(el.categorie) && el.tekenwijze !== 'sjabloon');
export const elCompound = (el) => el.categorie === 'TV-compound' && !elTvCamera(el) && !isKabelcam(el) && !el.eigenschappen?.kraan;

// Mobiliteit: de knop Tekenen opent een paneel (zoals Tekenen in het plan) met wat je in dit onderdeel tekent en
// de elementen die je er vaak zet. Elk element komt in zijn eigen MOB-laag; onderaan de volledige bibliotheek.
// Een parking is een gevuld vlak met een dunne rand (dikke lijnen zijn routes): de vulling maakt ze zichtbaar op de luchtfoto.
const PARKING_STIJL = { kleur: '#2563EB', streep: 'vol', dikte: 1, vuldekking: 0.45, label: true };
const PARKING_LAAG = { laag: /^mob\s+parkings?\b/i, laagNaam: 'MOB Parkings', laagKleur: '#2563EB' };
const SHUTTLE_LAAG = { laag: /^mob\s+(shuttle|bussen|opstap)/i, laagNaam: 'MOB Shuttle', laagKleur: '#0EA5E9' };
const MOB_EL = {
  hekken: { id: 'mobhek', naam: 'Hekken', icoon: 'afsluiting', kort: 'Nadar, Heras, afzetpalen', element: (el) => el.categorie === 'Hekken en afsluitingen', laag: /^mob\s+hek/i, laagNaam: 'MOB Hekwerken', laagKleur: '#6B7280' },
  wagens: { id: 'mobwagen', naam: 'Voertuigen', icoon: 'auto', kort: 'Wagens, bestelwagens, vrachtwagens', element: (el) => el.categorie === 'Vervoer' && el.tekenwijze !== 'sjabloon' && !/bus/i.test(el.naam || '') },
  bussen: { id: 'mobbus', naam: 'Bussen', icoon: 'bus', kort: 'Shuttlebussen en reisbussen', element: (el) => el.categorie === 'Vervoer' && /bus/i.test(el.naam || ''), laag: /^mob\s+(bussen|shuttle)/i, laagNaam: 'MOB Bussen', laagKleur: '#0EA5E9' },
  rijplaten: { id: 'mobrijplaat', naam: 'Rijplaten', icoon: 'rechthoek', kort: 'Grondbescherming', element: (el) => el.categorie === 'Grondbescherming' || /rijplaat/i.test(el.naam || ''), laag: /^mob\s+rijpla/i, laagNaam: 'MOB Rijplaten', laagKleur: '#92400E' },
  licht: { id: 'moblicht', naam: 'Lichtmasten', icoon: 'bliksem', kort: 'Met eigen generator', element: (el) => /lichtmast/i.test(el.naam || '') && el.tekenwijze !== 'sjabloon', laag: /^mob\s+licht/i, laagNaam: 'MOB Lichtmasten', laagKleur: '#F59E0B' },
  rekken: { id: 'mobrek', naam: 'Fietsenrekken', icoon: 'fiets', kort: 'Rekken per 20 fietsen', element: (el) => el.eigenschappen?.fietsen_per_stuk > 0 || el.categorie === 'Fietsenstalling', laag: /^mob\s+fiets/i, laagNaam: 'MOB Fietsenrekken', laagKleur: '#16A34A' },
  bib: { id: 'mobbib', naam: 'Volledige bibliotheek', icoon: 'boek', kort: 'Alle elementen', actie: 'bibliotheek' },
};
// In welke MOB-laag een element uit de bibliotheek komt: eerst de vaste soorten (hekken, rijplaten, lichtmasten...),
// anders een laag per categorie ("MOB Tenten"). `sleutel` is waaronder een eigen keuze van het plan bewaard wordt
// (plan.instellingen.mobiliteit.laag_per[sleutel] = laag-id).
const MOB_VAST = ['licht', 'rijplaten', 'rekken', 'bussen', 'hekken'];
const regexVeilig = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function mobLaagVoor(el) {
  if (!el) return null;
  for (const k of MOB_VAST) {
    const m = MOB_EL[k];
    if (m.element(el)) return { sleutel: k, soort: m.naam, laag: m.laag, laagNaam: m.laagNaam, laagKleur: m.laagKleur };
  }
  const cat = el.categorie === 'Vervoer' ? 'Voertuigen' : String(el.categorie || '').trim();
  if (!cat) return null;
  const woorden = cat.split(/\s+/).map(regexVeilig).join('\\s+');
  return { sleutel: `cat:${cat.toLowerCase()}`, soort: cat, laag: new RegExp(`^mob\\s+${woorden}(\\b|$)`, 'i'), laagNaam: `MOB ${cat}`, laagKleur: '#686D76' };
}
// Van de parking naar de site: shuttle (haltes en lijn), te voet en met de fiets. Staat in de tekenlijst van
// Parkeren en van Naar de site, elk met zijn eigen lijnstijl.
const NAAR_SITE = [
  { id: 'halte', naam: 'Halte', icoon: 'bus', kort: 'Klik waar de halte is', punt: { naam: 'Halte', stijl: { kleur: '#0EA5E9', icoon: 'bus' }, velden: { mob: { soort: 'halte' } }, ...SHUTTLE_LAAG }, uitleg: 'Klik waar de halte is' },
  { id: 'shuttlelijn', naam: 'Shuttlelijn', icoon: 'navigeer', kort: 'Klik de punten: volgt de weg', lijn: { naam: 'Shuttle', langsWeg: true, stijl: { kleur: '#0EA5E9', dikte: 4, streep: 'streep', wit_rand: true }, velden: { mob: { soort: 'shuttle' } }, ...SHUTTLE_LAAG }, uitleg: 'Klik de punten in de rijrichting: de lijn volgt meteen de weg · Enter of Klaar om te stoppen · vul daarna rittijd en bussen in' },
  { id: 'looproute', naam: 'Te voet', icoon: 'voetganger', kort: 'Wandelroute van parking naar site', lijn: { naam: 'Te voet', langsWeg: true, profiel: 'foot', stijl: { kleur: '#15803D', dikte: 4, streep: 'stip', wit_rand: true }, velden: { mob: { soort: 'looproute', wijze: 'voet' } }, ...SHUTTLE_LAAG }, uitleg: 'Klik de punten van de parking naar de ingang: de lijn volgt de wandelweg · Enter of Klaar om te stoppen' },
  { id: 'fietsroute', naam: 'Fiets', icoon: 'fiets', kort: 'Fietsroute van parking naar site', lijn: { naam: 'Fiets', langsWeg: true, profiel: 'bike', stijl: { kleur: '#7C3AED', dikte: 4, streep: 'streep', wit_rand: true }, velden: { mob: { soort: 'looproute', wijze: 'fiets' } }, ...SHUTTLE_LAAG }, uitleg: 'Klik de punten van de parking naar de ingang: de lijn volgt de fietsweg · Enter of Klaar om te stoppen' },
];
export const MOB_DELEN = {
  parkeren: [
    { naam: 'Parking', tools: [
      { id: 'parking', naam: 'Parking', icoon: 'parkeren', kort: 'Rechthoek: klik twee hoeken', vlak: { gereedschap: 'rechthoek', naam: 'Parking', stijl: PARKING_STIJL, velden: { mob: { soort: 'parking' } }, ...PARKING_LAAG }, uitleg: 'Teken de parking als rechthoek · de planning schat de plaatsen uit de oppervlakte; zet er wagens in en ze worden geteld' },
      { id: 'parkingvrij', naam: 'Parking in vrije vorm', icoon: 'vlak', kort: 'Klik de hoekpunten', vlak: { gereedschap: 'vlak', naam: 'Parking', stijl: PARKING_STIJL, velden: { mob: { soort: 'parking' } }, ...PARKING_LAAG }, uitleg: 'Teken de parking als veelhoek (klik de hoeken, dubbelklik om te sluiten)' },
      { id: 'aanrijroute', naam: 'Aanrijroute', icoon: 'navigeer', kort: 'Klik de punten: volgt de weg', lijn: { naam: 'Aanrijroute', langsWeg: true, stijl: { kleur: '#2563EB', dikte: 5, wit_rand: true }, velden: { mob: { soort: 'aanrijroute' } }, laag: /^mob\s+aanrij/i, laagNaam: 'MOB Aanrijroutes', laagKleur: '#2563EB' }, uitleg: 'Klik de punten in de rijrichting: de lijn volgt meteen de weg · Enter of Klaar om te stoppen · kies daarna de zone en de dagen' },
      { id: 'eventzone', naam: 'Eventzone', icoon: 'vlak', kort: 'Het terrein waar men naartoe gaat', vlak: { gereedschap: 'vlak', naam: 'Eventzone', stijl: { kleur: '#022056', streep: 'vol', dikte: 3, wit_rand: true, vuldekking: 0.08, label: true }, velden: { mob: { soort: 'eventzone' } }, laag: /^mob\s+eventzones?\b/i, laagNaam: 'MOB Eventzone', laagKleur: '#022056' }, uitleg: 'Teken het terrein (klik de hoeken, dubbelklik om te sluiten) · je kan er meerdere tekenen · zet daarna de ingangen op de rand' },
      { id: 'ingang', naam: 'Ingang', icoon: 'uitgang', kort: 'Klik waar de ingang is', punt: { naam: 'Ingang', stijl: { kleur: '#022056', label: true }, velden: { mob: { soort: 'ingang' } }, laag: /^mob\s+(eventzones?|ingang)/i, laagNaam: 'MOB Eventzone', laagKleur: '#022056' }, uitleg: 'Klik waar de ingang is · ze hoort vanzelf bij de eventzone waar ze op of bij ligt' },
      { id: 'mobzone', viaZone: true, naam: 'Zone', icoon: 'vlak', kort: 'Gebied van een kleurzone', vlak: { gereedschap: 'vlak', naam: 'Zone', stijl: { kleur: '#686D76', streep: 'streep', dikte: 3, wit_rand: true, label: true }, velden: { mob: { soort: 'zone' } }, laag: /^mob\s+zones?\b/i, laagNaam: 'MOB Zones', laagKleur: '#686D76' }, uitleg: 'Teken het gebied van de zone (klik de hoeken, dubbelklik om te sluiten) · een zone telt geen plaatsen' },
    ] },
    { naam: 'Naar de site', tools: NAAR_SITE },
    { naam: 'Elementen', tools: [MOB_EL.wagens, MOB_EL.hekken, MOB_EL.rijplaten, MOB_EL.licht, MOB_EL.bib] },
  ],
  shuttle: [
    { naam: 'Naar de site', tools: NAAR_SITE },
    { naam: 'Elementen', tools: [MOB_EL.bussen, MOB_EL.hekken, MOB_EL.licht, MOB_EL.bib] },
  ],
  fiets: [
    { naam: 'Fiets', tools: [
      { id: 'stalling', naam: 'Fietsstalling', icoon: 'fiets', kort: 'Rechthoek: de rekken erin worden geteld', vlak: { gereedschap: 'rechthoek', naam: 'Fietsstalling', stijl: { kleur: '#16A34A', streep: 'streep', dikte: 3, vuldekking: 0.12, label: true }, velden: { mob: { soort: 'fietsstalling' } }, laag: /^mob\s+fiets/i, laagNaam: 'MOB Fietsenrekken', laagKleur: '#16A34A' }, uitleg: 'Teken de stalling · de rekken erin worden geteld' },
    ] },
    { naam: 'Naar de site', tools: NAAR_SITE },
    { naam: 'Elementen', tools: [MOB_EL.rekken, MOB_EL.hekken, MOB_EL.bib] },
  ],
};

// De balk links per onderdeel: een hoofdknop met een uitklapmenu (zoals Selectie in het plan) en Elementen.
// Tekenen en Elementen openen elk een paneel links (zoals in het plan); Lagen opent de volledige lagenlijst.
const balk = (hoofd, delen) => [{ id: 'selecteer' }, { id: 'moboverzicht', scheiding: true, naam: 'Overzicht', icoon: 'overzicht', overzicht: true }, { ...hoofd, scheiding: true, naam: 'Tekenen', paneel: 'mobtekenen', tekenTools: delen[0].tools.filter((t) => !t.viaZone) }, { id: 'mobelementen', naam: 'Elementen', icoon: 'element', paneel: 'mobteken' }, { id: 'moblagen', scheiding: true, naam: 'Lagen', icoon: 'lagen', paneel: 'lagen' }, { id: 'meten', naam: 'Meten', scheiding: true }];
const MOB_BALK = {
  parkeren: balk({ id: 'mobparking', icoon: 'tekenen' }, MOB_DELEN.parkeren),
  shuttle: balk({ id: 'mobshuttle', icoon: 'tekenen' }, MOB_DELEN.shuttle),
  fiets: balk({ id: 'mobfiets', icoon: 'tekenen' }, MOB_DELEN.fiets),
};

export const WERKRUIMTES = [
  { id: 'plan', accent: '#108AED', icoon: 'kaart', naam: 'Plan', kleur: '#022056', toets: '1', tab: null, tools: null, exports: [] },
  {
    id: 'sign', accent: '#D97706', icoon: 'auto', naam: 'Mobiliteit', beta: true, kleur: '#2563EB', toets: '2', tab: 'sign',
    // Modi: parkeren (parkings per doelgroep), shuttle (haltes, lijnen, capaciteit), fiets (stallingen),
    // verkeer (C3, E1, afsluitingen, omleidingen met F41) en wegwijzers (bordpunten en routes).
    modi: [['parkeren', 'Parkeren'], ['shuttle', 'Shuttle'], ['fiets', 'Fiets'], ['verkeer', 'Verkeer'], ['wegwijzers', 'Wegwijzers']],
    modusTools: MOB_BALK,
    toolsVerkeer: [
      { id: 'selecteer' },
      { id: 'verkeerbord', scheiding: true, naam: 'Bord', icoon: 'bord', actie: 'verkeerZet', uitleg: 'Kies een bord in het paneel en klik op de kaart waar het staat' },
      { id: 'parkeerverbod', scheiding: true, naam: 'Parkeerverbod', icoon: 'parkeerverbod', lijn: { naam: 'Parkeerverbod', stijl: { kleur: '#0057B8', streep: 'streep', dikte: 3 }, velden: { verkeer: { soort: 'parkeerverbod', onderbord: 'periode' } }, laag: /^verkeer$/i }, uitleg: 'Teken de lijn langs de straat waar niet geparkeerd mag worden · om de N m een E1' },
      { id: 'afsluiting', naam: 'Afsluiting', icoon: 'afsluiting', lijn: { naam: 'Afsluiting', stijl: { kleur: '#C8102E', dikte: 5 }, velden: { verkeer: { soort: 'afsluiting', onderbord: 'hulpdiensten' } }, laag: /^verkeer$/i }, uitleg: 'Teken de lijn dwars over de weg · nadars van 2,5 m en een C3' },
      { id: 'omleiding', naam: 'Omleiding', icoon: 'omleiding', lijn: { naam: 'Omleiding', stijl: { kleur: '#B45309', dikte: 4 }, velden: { verkeer: { soort: 'omleiding' } }, laag: /^verkeer$/i }, uitleg: 'Teken de omleidingsroute · daarna F41-borden voorstellen in het paneel' },
      { id: 'meten', naam: 'Meten', scheiding: true },
    ],
    exportsVerkeer: [{ id: 'verkeersplan', naam: 'Signalisatieplan PDF', primair: true }, { id: 'verkeerlijst', naam: 'Stuklijst CSV' }],
    tools: [
      { id: 'selecteer' },
      { id: 'bordpunt', scheiding: true, naam: 'Bordpunt', icoon: 'bord', actie: 'signZet', uitleg: 'Klik op de kaart om een bordpunt te zetten' },
      { id: 'route', naam: 'Route', icoon: 'navigeer', profiel: 'car' },
      { id: 'ppo', naam: 'PPO', icoon: 'vlag', punt: { naam: 'PPO', stijl: { kleur: '#2563EB', icoon: 'vlag' } }, uitleg: 'Klik waar de route begint (PPO-punt)' },
      { id: 'meten', naam: 'Meten', scheiding: true },
    ],
    exports: [{ id: 'drukbestand', naam: 'Drukbestand borden', primair: true }, { id: 'bestellijst', naam: 'Bestellijst CSV' }],
  },
  {
    id: 'stroom', groep: 'techniek', accent: '#7C3AED', icoon: 'bliksem', naam: 'Stroom', kleur: '#7C3AED', toets: '3', tab: 'stroom',
    tools: [
      { id: 'selecteer' },
      { id: 'bron', scheiding: true, naam: 'Bron', icoon: 'bliksem', element: elStroomBron },
      { id: 'generatorplek', naam: 'Generatorplek', icoon: 'generator', element: (el) => !!el.eigenschappen?.generatorplek, uitleg: 'Klik waar een generator kan staan · sluit er kasten en verbruikers op aan: de planning stelt de nodige kVA voor · later het element wisselen naar de gekozen generator' },
      { id: 'kast', naam: 'Kast', icoon: 'kast', element: elKast },
      { id: 'stekkerdoos', naam: 'Stekkerdoos', icoon: 'stekkerdoos', element: elStekkerdoos, uitleg: 'Kies een stekkerdoos of verdeeldoos en klik waar ze ligt · daarna met Kabel aansluiten op een kast of bron, en verbruikers erop' },
      { id: 'verwarming', naam: 'Verwarming', icoon: 'vlam', element: elVerwarming, uitleg: 'Kies een heater of boiler en klik waar hij staat · daarna met Kabel aansluiten op een kast of bron' },
      { id: 'kabel', scheiding: true, naam: 'Kabel', icoon: 'kabel', uitleg: 'Klik de bron of kast, dan de verbruiker · de kabel komt als rechte lijn, versleep de tussenpunten' },
      { id: 'kabelgoot', naam: 'Kabelgoot', icoon: 'kabelgoot', element: (el) => /kabelgoot|kabelbrug/i.test(el.naam || '') },
      { id: 'vast', naam: 'Vaste aansluiting', icoon: 'vasteaansluiting' },
      { id: 'meten', naam: 'Meten', scheiding: true },
    ],
    exports: [{ id: 'stroomplan', naam: 'Stroomdossier PDF', primair: true }, { id: 'kabellijst', naam: 'Kabellijst' }],
  },
  {
    id: 'veiligheid', accent: '#DC2626', icoon: 'schild', naam: 'Veiligheid', beta: true, kleur: '#DC2626', toets: '4', tab: 'veiligheid',
    tools: [
      { id: 'selecteer' },
      { id: 'uitgang', scheiding: true, naam: 'Uitgang', icoon: 'uitgang', element: elVeilig('uitgang'), uitleg: 'Trek een lijn over de opening in de tentwand' },
      { id: 'vluchtweg', naam: 'Vluchtweg', icoon: 'loper', element: elVeilig('vluchtweg') },
      { id: 'brandweer', scheiding: true, naam: 'Brandweer', icoon: 'brandweer', element: (el) => ['brandweertoegang', 'opstelplaats'].includes(veiligheidVan(el)) },
      { id: 'blusser', naam: 'Blusser', icoon: 'blusser', element: elVeilig('blusser') },
      { id: 'verzamel', scheiding: true, naam: 'Verzamelplaats', icoon: 'verzamel', element: elVeilig('verzamelplaats') },
      { id: 'ehbo', naam: 'EHBO', icoon: 'ehbo', element: (el) => ['ehbo', 'aed'].includes(veiligheidVan(el)) },
      { id: 'meten', naam: 'Meten', scheiding: true },
    ],
    exports: [{ id: 'veiligheidsplan', naam: 'Veiligheidsplan PDF', primair: true }, { id: 'checklist', naam: 'Checklist brandweer' }],
  },
  {
    id: 'branding', accent: '#DB2777', icoon: 'vlag', naam: 'Branding', beta: true, kleur: '#EA580C', toets: '5', tab: 'branding',
    tools: [
      { id: 'selecteer' },
      { id: 'heras', scheiding: true, naam: 'Heras + doek', icoon: 'heras', element: (el) => dragerVan(el) === 'hek', uitleg: 'Teken de hekkenlijn · daarna met het penseel de doeken per hek' },
      { id: 'drape', naam: 'Pipe & drape', icoon: 'drape', element: (el) => dragerVan(el) === 'drape', uitleg: 'Teken de lijn · per sectie van 3 m een gordijn of een bedrukt doek' },
      { id: 'totem', scheiding: true, naam: 'Totem', icoon: 'totem', element: (el) => dragerVan(el) === 'totem', uitleg: 'Klik waar de totem staat · zijde 1 is de voorkant' },
      { id: 'beachvlag', naam: 'Beachvlag', icoon: 'beachvlag', element: (el) => dragerVan(el) === 'vlag', uitleg: 'Klik waar de vlag staat · draai om de richting van het doek te kiezen' },
      { id: 'truss', naam: 'Truss', icoon: 'truss', element: (el) => dragerVan(el) === 'truss', uitleg: 'Kubus: klik waar hij staat (zijde 1 = voorkant) · Boog: teken de overspanning van toren tot toren' },
      { id: 'frame', naam: 'Frame', icoon: 'frame', element: (el) => dragerVan(el) === 'frame', uitleg: 'Klik waar het frame staat · voorkant = onderkant bij draaiing 0' },
      { id: 'penseel', scheiding: true, naam: 'Penseel', icoon: 'penseel', actie: 'brandPenseel', uitleg: 'Kies links een ontwerp en klik of sleep over hekken, totemzijden of vlaggen · Esc stopt' },
      { id: 'meten', naam: 'Meten', scheiding: true },
    ],
    exports: [{ id: 'brandingplan', naam: 'Brandingplan PDF', primair: true }, { id: 'brandinglijst', naam: 'Bestellijst CSV' }],
  },
  {
    // TV: camerastellingen, camera's, kranen, kabelwegen en de compound (wagens, studio's, zones).
    id: 'tv', accent: '#0F766E', icoon: 'camera', naam: 'TV', beta: true, kleur: '#0F766E', toets: '6', tab: 'bibliotheek', bibCat: 'TV-compound',
    tools: [
      { id: 'selecteer' },
      { id: 'camerastelling', scheiding: true, naam: 'Camerastelling', icoon: 'camerastelling', element: elCameraStelling, perFamilie: true, uitleg: 'Kies een camerastelling en klik waar ze staat · de variant (leuning, trapblok, wielen) kies je daarna rechts · open de stellingbouwer om aan te passen' },
      { id: 'camera', naam: 'Camera', icoon: 'camera', element: elTvCamera, uitleg: 'Klik waar de camera staat · lens en kijkrichting stel je rechts in' },
      { id: 'kabelcam', naam: 'Kabelcam', icoon: 'kabelcam', element: isKabelcam, uitleg: 'Klik verreiker A en dan verreiker B (dubbelklik = klaar) · de camera hangt aan de kabel; positie en kijkrichting stel je rechts in' },
      { id: 'kraan', naam: 'Kraan', icoon: 'kraan', element: elKraan, uitleg: 'Kies een kraan en klik waar de dolly staat · draai het item om de arm te richten · op een stelling: zet eerst een crane-dek' },
      { id: 'kabelweg', scheiding: true, naam: 'Kabelweg', icoon: 'kabelweg', lijn: { naam: 'TV-kabelweg', stijl: { kleur: '#0F766E', streep: 'streep', dikte: 3 }, velden: { tvkabel: { soort: 'glasvezel' } }, laag: /^tv|camera|broadcast/i }, uitleg: 'Teken de kabelweg van camera naar compound · de lengte telt mee in de cijfers onderaan' },
      { id: 'kabelgoot', naam: 'Kabelgoot', icoon: 'kabelgoot', element: (el) => /kabelgoot|kabelbrug/i.test(el.naam || '') },
      { id: 'compound', scheiding: true, naam: 'Compound', icoon: 'vrachtwagen', element: elCompound, groep: true, uitleg: 'Kies een wagen, studio of zone en klik waar hij staat' },
      { id: 'meten', naam: 'Meten', scheiding: true },
    ],
    exports: [],
  },
  {
    // Water: darmen van een hydrant of tappunt (vaste aansluiting) naar de verbruikers, eventueel via een verdeler.
    // Wat waar aan hangt volgt uit de tekening (water.js); de vaste aansluitingen staan hier altijd aan.
    id: 'water', groep: 'techniek', accent: '#0284C7', icoon: 'druppel', naam: 'Water', beta: true, kleur: '#0284C7', toets: null, tab: 'water',
    tools: [
      { id: 'selecteer' },
      { id: 'waterdarm', scheiding: true, naam: 'Darm', icoon: 'darm', lijn: { naam: 'Waterdarm', stijl: { kleur: '#0284C7', dikte: 3, wit_rand: true }, velden: { water: { darm: true } }, laag: /^water$/i, laagNaam: 'Water', laagKleur: '#0284C7' }, uitleg: 'Klik op een hydrant of tappunt, klik de bochten, eindig op de verbruiker (dubbelklik = klaar)' },
      { id: 'waterverdeler', naam: 'Verdeler', icoon: 'verdeler', punt: { naam: 'Verdeler', stijl: { kleur: '#0284C7', label: true }, velden: { water: { verdeler: 3 } }, laag: /^water$/i, laagNaam: 'Water', laagKleur: '#0284C7' }, uitleg: 'Klik waar de verdeler ligt · leg er de darmen tegen' },
      { id: 'vast', naam: 'Waterpunt', icoon: 'druppel' },
      { id: 'meten', naam: 'Meten', scheiding: true },
    ],
    exports: [],
  },
  {
    // IT: netwerkboxen met hun access points en camera's (bv. iBite). Zit met Stroom en Water in de werkplek Techniek.
    id: 'it', groep: 'techniek', accent: IT_KLEUR, icoon: 'wifi', naam: 'IT', beta: true, kleur: IT_KLEUR, toets: null, tab: 'it',
    tools: [
      { id: 'selecteer' },
      { id: 'itbox', scheiding: true, naam: 'Netwerkbox', icoon: 'netwerkbox', punt: { naam: 'Netwerkbox', stijl: { kleur: IT_KLEUR, label: true }, velden: { it: { soort: 'box', status: 'bevestigd' }, stroom: { rol: 'verbruiker', aansluitingen: [{ naam: 'Schuko', ampere: 16, fase: '1F', kw: 0.3 }] } }, laag: /^it$/i, laagNaam: 'IT', laagKleur: IT_KLEUR }, uitleg: 'Klik waar de netwerkbox staat · nummer, leverancier en status stel je rechts in · de box telt mee als stroomverbruiker' },
      { id: 'itap', naam: 'Access point', icoon: 'wifi', punt: { naam: 'Access point', stijl: { icoon: 'wifi', kleur: '#1570EF', wit_rand: true }, velden: { it: { soort: 'ap' } }, laag: /^it$/i, laagNaam: 'IT', laagKleur: IT_KLEUR }, uitleg: 'Klik waar het access point hangt · het hoort bij de dichtstbijzijnde netwerkbox' },
      { id: 'itaplijn', naam: "AP's langs een lijn", icoon: 'aplijn', lijn: { naam: "AP's langs lijn", stijl: { kleur: '#1570EF', streep: 'stip', dikte: 3, wit_rand: true }, velden: { it: { soort: 'aplijn', om: AP_OM } }, laag: /^it$/i, laagNaam: 'IT', laagKleur: IT_KLEUR }, uitleg: `Teken de lijn (bv. een cateringlijn) · om de ${AP_OM} m komt een access point, de afstand pas je rechts aan` },
      { id: 'itcamera', naam: 'Camera', icoon: 'camera', punt: { naam: 'Camera', stijl: { icoon: 'camera', kleur: '#101828', wit_rand: true }, velden: { it: { soort: 'camera', status: 'bevestigd' } }, laag: /^it$/i, laagNaam: 'IT', laagKleur: IT_KLEUR }, uitleg: 'Klik waar de camera hangt · kijkrichting en optie stel je rechts in' },
      { id: 'itkabel', naam: 'Netwerkkabel', icoon: 'kabel', lijn: { naam: 'Netwerkkabel', stijl: { kleur: IT_KLEUR, streep: 'streep', dikte: 2 }, velden: { it: { soort: 'kabel' } }, laag: /^it$/i, laagNaam: 'IT', laagKleur: IT_KLEUR }, uitleg: 'Teken de kabel van de box naar een access point of camera · de meters tellen bij de box' },
      { id: 'meten', naam: 'Meten', scheiding: true },
    ],
    exports: [],
  },
  {
    // Planning (ontwerp K1): wat op de kaart nog niet gepland is, per leverancier en stap; inplannen voor een groep.
    id: 'planning', accent: '#15803D', icoon: 'kalender', naam: 'Planning', kleur: '#15803D', toets: '8', tab: 'planning',
    tools: [{ id: 'selecteer' }, { id: 'meten', naam: 'Meten', scheiding: true }],
    exports: [],
  },
  {
    // In beeld, stap 1: het parcours en zijn zones (afsluitingen, safetyzone, publiek). Wat het parcours is kies je
    // in het paneel; de rest volgt uit de tekening (parcoursrol.js). Dragers, bekleden en camerabeeld komen later.
    id: 'inbeeld', accent: '#B45309', icoon: 'oog', naam: 'In beeld', beta: true, kleur: '#B45309', toets: '9', tab: 'inbeeld',
    tools: [{ id: 'selecteer' }, { id: 'inbeeldparcours', scheiding: true, naam: 'Parcours', icoon: 'route', paneel: 'inbeeld', uitleg: 'Parcours, afsluitingen, safetyzone en publiek' },
      { id: 'bekleden', scheiding: true, naam: 'Bekleden', icoon: 'penseel', actie: 'ibPenseel', uitleg: 'Kies links een partner en klik op de kaart waar zijn doeken hangen' },
      { id: 'geenpubliek', scheiding: true, naam: 'Geen publiek', icoon: 'vlak', vlak: { gereedschap: 'vlak', naam: 'Geen publiek', stijl: { kleur: '#475569', streep: 'streep', dikte: 2, vuldekking: 0.18, label: true }, velden: { parcours: { rol: 'geenpubliek' } }, laag: /^geen publiek$/i, laagNaam: 'Geen publiek', laagKleur: '#475569' }, uitleg: 'Teken het vlak waar geen publiek mag staan (klik de hoeken, dubbelklik om te sluiten)' },
      { id: 'meten', naam: 'Meten', scheiding: true }],
    exports: [],
  },
  {
    // Crew: stewardposten per zone met hun bezetting; Crewdesk maakt er shifts van (zie crew.js).
    id: 'crew', accent: '#0E7490', icoon: 'gebruiker', naam: 'Crew', beta: true, kleur: '#0E7490', toets: '0', tab: 'crew',
    tools: [
      { id: 'selecteer' },
      { id: 'crewzones', scheiding: true, naam: 'Zones', icoon: 'lagen', paneel: 'crew', uitleg: 'Zones en posten met hun bezetting' },
      { id: 'crewzone', naam: 'Nieuwe zone', icoon: 'plus', actie: 'crewZone', uitleg: 'Een nieuwe zone maken; nieuwe posten komen erin' },
      { id: 'post', scheiding: true, naam: 'Post', icoon: 'gebruiker', punt: { naam: 'Post', stijl: { kleur: '#0E7490', icoon: 'f-persoon', label: true }, velden: { post: { taak: 'Steward', slots: [] } }, inMap: CREW_MAP, laagNaam: 'Zone 1', laagKleur: '#0E7490' }, uitleg: 'Klik waar de post staat · ze komt in de actieve zone · rechts vul je taak en bezetting in' },
      { id: 'meten', naam: 'Meten', scheiding: true },
    ],
    exports: [],
  },
];
export const werkruimteOp = (id) => WERKRUIMTES.find((w) => w.id === id) || WERKRUIMTES[0];

export function onthoudWerkruimte(id) { onthoudTechniek(id); try { localStorage.setItem(WR_SLEUTEL, id); } catch {} }
// Werkplek Techniek: Stroom, Water en IT in één knop bovenaan, met een switch in het paneel.
// De drie blijven aparte werkruimtes (eigen gereedschap, paneel, cijfers); de knop opent de laatst gebruikte.
export const TECHNIEK = { id: 'techniek', naam: 'Techniek', icoon: 'techniek', toets: '3', leden: ['stroom', 'water', 'it'] };
const TECH_SLEUTEL = 'fm-techniek';
export const inTechniek = (id) => TECHNIEK.leden.includes(id);
export function laatsteTechniek(beschikbaar = () => true) {
  let v = null; try { v = localStorage.getItem(TECH_SLEUTEL); } catch { /* geen opslag */ }
  if (inTechniek(v) && beschikbaar(v)) return v;
  return TECHNIEK.leden.find(beschikbaar) || 'stroom';
}
export function onthoudTechniek(id) { if (inTechniek(id)) try { localStorage.setItem(TECH_SLEUTEL, id); } catch { /* geen opslag */ } }

export function laatsteWerkruimte() { try { const v = localStorage.getItem(WR_SLEUTEL); return WERKRUIMTES.some((w) => w.id === v) ? v : 'plan'; } catch { return 'plan'; } }

// Welke items horen bij een werkruimte (de rest wordt gedimd, blijft wel selecteerbaar).
export function relevanteItems(wrId, { plan, items, lagenMap, elementenMap, modus = null, dag = null }) {
  if (wrId === 'plan' || wrId === 'planning') return null;
  const laagNaam = (it) => (lagenMap.get(it.laag_id)?.naam || '').toLowerCase();
  const el = (it) => (it.element_id ? elementenMap.get(it.element_id) : null);
  const set = new Set();
  if (wrId === 'sign' && ['parkeren', 'shuttle', 'fiets'].includes(modus)) {
    // Met een gekozen dag wordt grijs wat op die dag niet geldt (een route of shuttle van een andere dag).
    for (const it of items) if (isMobItem(it, lagenMap.get(it.laag_id), el(it)) && geldtOp(it, dag)) set.add(it.id);
  } else if (wrId === 'sign' && modus === 'verkeer') {
    for (const it of items) if (isVerkeer(it) || /^verkeer$/.test(laagNaam(it))) set.add(it.id);
  } else if (wrId === 'sign') {
    const inst = instSign(plan);
    const routeIds = new Set(inst.routes.flatMap((r) => [r.lijn_id, r.ppo_id].filter(Boolean)));
    for (const it of items) if (!isVerkeer(it) && (isSign(it) || routeIds.has(it.id) || /signali|bord|parking/.test(laagNaam(it)) || /^ppo\b/i.test(it.naam || ''))) set.add(it.id);
  } else if (wrId === 'stroom') {
    for (const it of items) if (stroomVan(it, el(it)).rol || /stroom|elektr/.test(laagNaam(it)) || /kabelgoot|kabelbrug/i.test(el(it)?.naam || '')) set.add(it.id);
  } else if (wrId === 'branding') {
    for (const it of items) if (dragerVan(el(it)) || /branding|doek|sponsor/.test(laagNaam(it))) set.add(it.id);
  } else if (wrId === 'inbeeld') {
    const res = parcoursRollen({ items, lagen: [...lagenMap.values()], elementenMap, inst: inbeeldInst(plan) });
    if (res.hoofd) set.add(res.hoofd.id);
    for (const a of res.afsluitingen) set.add(a.id);
    for (const b of res.bruggen) set.add(b.id);
    for (const it of items) if (rolVan(it) || it.velden?.tvcamera || it.velden?.stelling?.camera) set.add(it.id);
  } else if (wrId === 'crew') {
    for (const it of items) if (isPost(it)) set.add(it.id);
  } else if (wrId === 'it') {
    for (const it of items) if (isIt(it) || /^it$|netwerk/.test(laagNaam(it))) set.add(it.id);
  } else if (wrId === 'water') {
    for (const it of items) if (it.velden?.water || /^water/.test(laagNaam(it))) set.add(it.id);
  } else if (wrId === 'tv') {
    for (const it of items) {
      const e = el(it);
      if (isTvItem(it, e) || /^tv|camera|broadcast|compound/.test(laagNaam(it))) set.add(it.id);
    }
  } else if (wrId === 'veiligheid') {
    for (const it of items) {
      const e = el(it);
      if (veiligheidVan(e) || isPubliekeStructuur(it, e) || Number(e?.eigenschappen?.kva) > 0 || /veiligheid|ehbo|hulpdienst|nood|evacuatie|brandweer/.test(laagNaam(it))) set.add(it.id);
    }
  }
  return set;
}

// Kerncijfers voor de balk onderaan.
export const isTvItem = (it, e) => !!(it.velden?.tvcamera || it.velden?.stelling?.camera || it.velden?.tvkabel || (e && (isKabelcam(e) || elCameraStelling(e) || elTvCamera(e) || elKraan(e) || e.categorie === 'TV-compound')));
// Cijfers voor TV: camera's (los en op stellingen), stellingen, kranen en meters kabelweg.
export function tvTelling(items, elementenMap, lengte) {
  let cam = 0; let stel = 0; let kraan = 0; let kabel = 0; let wagens = 0;
  for (const it of items) {
    const e = it.element_id ? elementenMap.get(it.element_id) : null;
    if (it.velden?.stelling?.camera) { stel += 1; cam += 1; } else if (it.velden?.tvcamera || (e && (elTvCamera(e) || isKabelcam(e)))) cam += 1;
    if (e && elKraan(e)) kraan += 1;
    if (e && elCompound(e)) wagens += 1;
    if (it.velden?.tvkabel && it.geometrie?.type === 'LineString') kabel += lengte(it.geometrie);
  }
  return { cam, stel, kraan, kabel: Math.round(kabel), wagens };
}

export function kerncijfers(wrId, { items, stroom, sign, veilig, verkeer, branding, tv, inbeeld, crew }) {
  if (wrId === 'it') return itCijfers(itBerekening(items || []));
  if (wrId === 'crew') return crewCijfers(crew);
  if (wrId === 'inbeeld') return inbeeldCijfers(inbeeld);
  if (wrId === 'tv' && tv) return [`${tv.cam} camera's`, `${tv.stel} camerastelling${tv.stel === 1 ? '' : 'en'}`, tv.kraan ? `${tv.kraan} kra${tv.kraan === 1 ? 'an' : 'nen'}` : null, `${tv.kabel} m kabelweg`, tv.wagens ? `${tv.wagens} in de compound` : null].filter(Boolean).join(' · ');
  if (wrId === 'branding') return brandingCijfers(branding);
  if (wrId === 'sign' && verkeer) return [`${verkeer.punten} borden`, `${verkeer.e1} E1`, `${verkeer.nadars} nadars`, verkeer.controleren ? `${verkeer.controleren} te controleren` : null].filter(Boolean).join(' · ');
  if (wrId === 'sign' && sign) return [`${sign.punten} punten`, `${sign.panelen} panelen`, sign.controleren ? `${sign.controleren} te controleren` : null].filter(Boolean).join(' · ');
  if (wrId === 'stroom' && stroom) {
    const verbr = [...stroom.knopen.values()].filter((k) => k.s.rol === 'verbruiker');
    const kw = verbr.reduce((t, k) => t + (Number(k.s.kw) || 0), 0);
    const m = stroom.kabelLijst.reduce((t, c) => t + c.meter, 0);
    return [`${kw.toFixed(0)} kW gevraagd`, `gelijktijdigheid ${String(stroom.gelijktijdigheid).replace('.', ',')}`, `${m} m kabel`, stroom.kabelbruggen ? `${stroom.kabelbruggen} kabelbruggen` : null].filter(Boolean).join(' · ');
  }
  if (wrId === 'veiligheid' && veilig) {
    const p = veilig.tenten.reduce((t, c) => t + c.personen, 0);
    const u = veilig.tenten.reduce((t, c) => t + c.uitgangen.length, 0);
    const f = veilig.tenten.reduce((t, c) => t + c.fouten, 0); const w = veilig.tenten.reduce((t, c) => t + c.waarschuwingen, 0);
    return [`${veilig.tenten.length} publieke tenten`, `${p} personen`, `${u} uitgangen`, f ? `${f} fout${f === 1 ? '' : 'en'}` : null, w ? `${w} waarschuwing${w === 1 ? '' : 'en'}` : null].filter(Boolean).join(' · ');
  }
  return `${items.length} items`;
}
