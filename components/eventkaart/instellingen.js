// Alles wat aan een eventkaart in te stellen is, met zijn standaardwaarde. Een bewaarde kaart bevat enkel wat afwijkt;
// metStandaard() vult de rest aan, zodat oudere kaarten blijven werken als er instellingen bijkomen.
import { ONDERGROND_STANDAARD } from './ondergrond';

export const TALEN = ['nl', 'fr', 'en', 'de'];
export const TAALNAAM = { nl: 'Nederlands', fr: 'Frans', en: 'Engels', de: 'Duits' };

export const PALETTEN = {
  levendig: { naam: 'Levendig', kleuren: { land: '#e4e7ec', zee: '#5fb4e2', kust: '#a5d5ee', nat: '#e6cf9f', strand: '#f4e3c3', groen: '#b5dfbe', piste: '#e6d0ab', water: '#7cc2e8', weg: '#ffffff', wegrand: '#cdd2da', gebouw: '#f5f6f8', herkenning: '#e9dcc4', boom: '#48b867', spoor: '#6d7276', tekst: '#211e2e', straat: '#5a5a58', halo: '#ffffff' }, parcours: '#da3649', accent: '#124c8c', diepte: 1 },
  strak: { naam: 'Strak', kleuren: { land: '#f1f1ef', zee: '#d4e6ee', kust: '#e4eff3', nat: '#f3eede', strand: '#f9f6ee', groen: '#e4eedb', piste: '#f0dfd6', water: '#cfe2ec', weg: '#ffffff', wegrand: '#d0d0cd', gebouw: '#dededb', herkenning: '#b4b4b1', boom: '#a9c79a', spoor: '#8d9194', tekst: '#231f20', straat: '#5a5a58', halo: '#ffffff' }, parcours: '#104d8c', accent: '#104d8c', diepte: 0 },
  illustratief: { naam: 'Illustratief', kleuren: { land: '#e6e3dc', zee: '#8fcfe0', kust: '#b9e0e6', nat: '#efdcb9', strand: '#f9e8cb', groen: '#b4dfb4', piste: '#e3cbad', water: '#8fcfe0', weg: '#ffffff', wegrand: '#d2cdc3', gebouw: '#f3f1ec', herkenning: '#eadfcd', boom: '#4f9d74', spoor: '#6d7276', tekst: '#231f20', straat: '#5a5a58', halo: '#ffffff' }, parcours: '#d3164a', accent: '#141414', diepte: 1 },
  donker: { naam: 'Donker', kleuren: { land: '#1f2a3a', zee: '#12324e', kust: '#1b4464', nat: '#4a4a44', strand: '#5a5548', groen: '#2c4a3c', piste: '#5d5140', water: '#1b4d73', weg: '#3a4759', wegrand: '#2b3646', gebouw: '#2a3647', herkenning: '#4a5568', boom: '#3f7a58', spoor: '#8795a8', tekst: '#ffffff', straat: '#c3cddb', halo: '#1f2a3a' }, parcours: '#ff5a5f', accent: '#2b8fd6', diepte: 0.6 },
  grijs: { naam: 'Grijswaarden', kleuren: { land: '#ededed', zee: '#cfcfcf', kust: '#dcdcdc', nat: '#e6e6e6', strand: '#f4f4f4', groen: '#dedede', piste: '#d2d2d2', water: '#c6c6c6', weg: '#ffffff', wegrand: '#bdbdbd', gebouw: '#d6d6d6', herkenning: '#b0b0b0', boom: '#9a9a9a', spoor: '#7a7a7a', tekst: '#111111', straat: '#4a4a4a', halo: '#ffffff' }, parcours: '#111111', accent: '#333333', diepte: 0 },
};
export const KLEURNAMEN = { land: 'Land', zee: 'Zee', kust: 'Kustlijn', nat: 'Nat strand', strand: 'Strand', groen: 'Groen', piste: 'Piste', water: 'Water', weg: 'Wegen', wegrand: 'Wegrand', gebouw: 'Gebouwen', herkenning: 'Herkenningspunten', boom: 'Bomen', spoor: 'Tram en spoor', tekst: 'Tekst', straat: 'Straatnamen', halo: 'Rand rond tekst' };

export const STANDAARD = {
  versie: 1, taal: 'nl',
  papier: { formaat: 'A3', liggend: false, b: 297, h: 420, afloop: 3 },
  uitsnede: null, // { centrum: [lng, lat], schaal, hoek }
  palet: 'levendig', kleuren: {}, diepte: null, golven: true, golvenKracht: 0.16,
  ondergrond: { ...ONDERGROND_STANDAARD },
  toon: { zee: true, strand: true, groen: true, piste: true, water: true, wegen: true, spoor: true, haltes: false, gebouwen: true, bomen: true, straten: true },
  bomen: { zones: [], los: [], weg: [], grootte: 1 }, // zones: { id, ring: [[lng, lat]], wijze: 'gemeten' | 'vullen', afstand, grootte }
  herkenning: [], // { id, ll, kleur, hoogte, naam, naamGrootte, inKleur }
  straten: { auto: 6, grootte: 2.8, keuze: {}, familie: 'montserrat', gewicht: 400 }, // keuze: naam → { aan, dx, dy, f }
  parcours: { aan: true, items: null, kleur: null, dikte: 2.1, rand: 0.62, randKleur: '#ffffff', glad: 2.2, uiteen: 7.6, sluit: 'auto', pijlen: true, pijlAfstand: 62, pijlGrootte: 1, pijlKleur: '#ffffff', omkeren: false },
  iconen: { maat: 8, ring: 0.55, ringKleur: '#ffffff', vorm: 'rond', lijn: 0.32, lijnKleur: null, afstand: 13, uiteen: 1.8, label: 3.5, labelGewicht: 700 },
  regels: [], // zie nieuweRegel
  zones: [], // aangeduide zones, zie nieuweZone
  tekening: [], // vrij getekende lijnen en vlakken, zie tekening.js
  wandel: { opDruk: false, stijl: 'stippen', kleur: '#124c8c', dikte: 1.1, legende: true, vast: true, vastDikte: 1.4 }, // de getekende wandelwegen op de drukkaart
  expo: { aan: true, weergave: 'icoon', icoon: 'basis-expo', kleur: '#124c8c', teken: '#ffffff', naam: false, legende: true, samen: 60, vlakken: true, nummers: true, maat: 5.5, hoogte: 3, lijst: true, titel: {}, kolommen: 2, tekst: 3.2, x: null, y: null }, // de standhouders op de drukkaart. weergave: 'icoon' (één icoon voor de zone) of 'nummers'
  los: [], // losse iconen en teksten: { id, soort: 'icoon' | 'tekst', ll, wijst, vast, ... }. vast = met de hand gezet: het icoon schuift niet meer opzij
  wijs: {}, // sleutel → [dx, dy] in meter: waar het lijntje van een icoon naartoe wijst, tegenover het item zelf
  wijsMeer: {}, // sleutel → [[lon, lat], ...]: extra bolletjes waar hetzelfde icoon ook naartoe wijst
  schuif: {}, // sleutel → [dx, dy] in mm (iconen), 'l:' + sleutel voor het label
  naamplek: {}, // sleutel → { kant, breek }: de naam bij een icoon, zie naamstijl.js
  legende: { aan: true, x: null, y: null, b: 51, kolommen: 1, regel: 7.65, icoon: 5.7, tekst: 3.7, titel: '', vlak: '#ffffff', dekking: 1, hoek: 0, rand: 0, randKleur: '#124c8c', volgorde: [], parcours: false },
  groepen: [], groepDruk: 'apart', // plekken die samen één icoon krijgen; zie groepen.js
  schermDraai: {}, // item → graden: het scherm op de kaart anders gedraaid dan in het plan
  doorsteek: {}, // per brug de eigen doorsteken, in meter vanaf het midden; leeg = uit de stelling
  titel: { aan: false, x: 14, y: 14, b: 112, boven: '', tekst: '', onder: '', vlak: '#ffffff', kleur: null, familie: 'barlowcondensed', grootte: 12, rand: 0, randKleur: '#124c8c' },
  noord: { aan: true, x: null, y: null, maat: 1 }, schaalbalk: { aan: true, x: null, y: null, meter: 100 }, bron: { aan: true, x: null, y: null, tekst: '' },
  druk: { kleur: 'rgb', snijtekens: false, cmyk: {} }, // cmyk: '#hex' → [c, m, y, k]
};
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
export function samen(a, b) { if (!isObj(a) || !isObj(b)) return b === undefined ? a : b; const uit = { ...a }; for (const k of Object.keys(b)) uit[k] = isObj(a[k]) && isObj(b[k]) ? samen(a[k], b[k]) : b[k] === undefined ? a[k] : b[k]; return uit; }
export const metStandaard = (inst) => samen(STANDAARD, inst || {});
export const paletVan = (inst) => PALETTEN[inst.palet] || PALETTEN.levendig;
export const kleurenVan = (inst) => ({ ...paletVan(inst).kleuren, ...(inst.kleuren || {}) });

let teller = 0; export const nieuwId = () => `${Date.now().toString(36)}${(teller++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
// Een regel zegt wat uit het plan op de kaart komt en hoe.
export const nieuweRegel = (o) => ({ id: nieuwId(), aan: true, naam: { nl: '' }, bron: { soort: 'items', ids: [] }, zonder: [], vorm: 'icoon', icoon: 'basis-punt', kleur: '#124c8c', teken: '#ffffff', plaatsing: 'op', samen: 0, wijsAlle: false, plaatje: false, tekstkleur: null, labels: false, labelKleur: null, namen: {}, legende: true, vlakKleur: '#ffffff', dekking: 1, lijnKleur: '#124c8c', lijnDikte: 0.8, streep: false, lijnStijl: null, vlakStijl: 'effen', arceerKleur: '#da3649', plank: 0.9, plankDwars: false, hoogte: 5, tentvorm: true, tenthoogte: 1.6, doekkleur: false, ...o });
// Zones: een naam, een tekenstijl, en naar keuze alle structuren uit het plan die erin staan.
export const ZONESOORTEN = {
  technisch: { naam: 'Technische zone', naamVelden: { nl: 'Technische zone', fr: 'Zone technique', en: 'Technical area', de: 'Technischer Bereich' }, vlakStijl: 'effen', vul: '#c3cfe4', lijn: '#124c8c', dikte: 0.5, dekking: 1, structuren: true, digitaal: false },
  publiek: { naam: 'Publiekszone', naamVelden: { nl: 'Publiekszone', fr: 'Zone public', en: 'Spectator area', de: 'Zuschauerbereich' }, vlakStijl: 'effen', vul: '#cfeafa', lijn: '#28adee' },
  vip: { naam: 'VIP en hospitality', naamVelden: { nl: 'VIP', fr: 'VIP', en: 'VIP', de: 'VIP' }, vlakStijl: 'effen', vul: '#f1e3b8', lijn: '#a88a2c' },
  verboden: { naam: 'Verboden voor publiek', naamVelden: { nl: 'Verboden voor publiek', fr: 'Interdit au public', en: 'No public access', de: 'Kein Zutritt' }, vlakStijl: 'gearceerd', vul: '#ffffff', arceerKleur: '#da3649', lijn: '#da3649' },
  eten: { naam: 'Eet- en drankplein', naamVelden: { nl: 'Eten en drinken', fr: 'Restauration', en: 'Food and drinks', de: 'Essen und Trinken' }, vlakStijl: 'effen', vul: '#fbd9b8', lijn: '#e87500' },
  fanzone: { naam: 'Fanzone', naamVelden: { nl: 'Fanzone', fr: 'Fanzone', en: 'Fan zone', de: 'Fanzone' }, vlakStijl: 'rand', vul: '#fbeea0', lijn: '#e0bf12', structuren: true },
  tribune: { naam: 'Tribune', naamVelden: { nl: 'Tribune', fr: 'Tribune', en: 'Grandstand', de: 'Tribüne' }, vlakStijl: 'rijen', vul: '#ffffff', arceerKleur: '#211e2e', lijn: '#211e2e' },
  staantribune: { naam: 'Staantribune', naamVelden: { nl: 'Staantribune', fr: 'Tribune debout', en: 'Standing area', de: 'Stehtribüne' }, vlakStijl: 'staan', vul: '#ffffff', arceerKleur: '#211e2e', lijn: '#211e2e' },
  parking: { naam: 'Parking', naamVelden: { nl: 'Parking', fr: 'Parking', en: 'Parking', de: 'Parkplatz' }, vlakStijl: 'effen', vul: '#dbe8f6', lijn: '#1385c7' },
  terrein: { naam: 'Rand van het terrein', naamVelden: { nl: 'Eventterrein', fr: 'Site de l’événement', en: 'Event site', de: 'Eventgelände' }, vlakStijl: 'rand', lijn: '#124c8c', lijnStijl: 'streeppunt', dikte: 0.8, label: false },
};
export const nieuweZone = (soort, ring) => { const { naam, naamVelden, ...z } = ZONESOORTEN[soort] || ZONESOORTEN.technisch; void naam; return { id: nieuwId(), aan: true, soort, naam: { ...naamVelden }, ring, vul: '#ffffff', arceerKleur: '#da3649', lijn: '#5b6675', lijnStijl: 'vol', dikte: 0.4, dekking: 0.85, label: true, legende: true, digitaal: true, structuren: false, structuurKleur: '#ffffff', structuurNamen: false, structuurMin: 5, structuurHoogte: 3, zonder: [], ...z }; };
export const tekstIn = (t, taal) => (t == null ? '' : typeof t === 'string' ? t : t[taal] || t.nl || Object.values(t).find(Boolean) || '');
