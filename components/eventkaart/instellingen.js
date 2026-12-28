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
  herkenning: [], // { id, ll, kleur, hoogte }
  straten: { auto: 6, grootte: 2.8, keuze: {}, familie: 'montserrat', gewicht: 400 }, // keuze: naam → { aan, dx, dy, f }
  parcours: { aan: true, items: null, kleur: null, dikte: 2.1, rand: 0.62, randKleur: '#ffffff', glad: 2.2, uiteen: 7.6, sluit: 'auto', pijlen: true, pijlAfstand: 62, pijlGrootte: 1, pijlKleur: '#ffffff', omkeren: false },
  iconen: { maat: 8, ring: 0.55, ringKleur: '#ffffff', vorm: 'rond', lijn: 0.32, lijnKleur: null, afstand: 13, uiteen: 1.8, label: 3.5, labelGewicht: 700 },
  regels: [], // zie nieuweRegel
  los: [], // losse iconen en teksten: { id, soort: 'icoon' | 'tekst', ll, ... }
  schuif: {}, // sleutel → [dx, dy] in mm (iconen), 'l:' + sleutel voor het label
  legende: { aan: true, x: null, y: null, b: 51, kolommen: 1, regel: 7.65, icoon: 5.7, tekst: 3.7, titel: '', vlak: '#ffffff', dekking: 1, hoek: 0, rand: 0, randKleur: '#124c8c', volgorde: [], parcours: false },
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
export const nieuweRegel = (o) => ({ id: nieuwId(), aan: true, naam: { nl: '' }, bron: { soort: 'items', ids: [] }, zonder: [], vorm: 'icoon', icoon: 'basis-punt', kleur: '#124c8c', teken: '#ffffff', plaatsing: 'op', samen: 0, labels: false, labelKleur: null, namen: {}, legende: true, vlakKleur: '#ffffff', dekking: 1, lijnKleur: '#124c8c', lijnDikte: 0.8, streep: false, hoogte: 5, ...o });
export const tekstIn = (t, taal) => (t == null ? '' : typeof t === 'string' ? t : t[taal] || t.nl || Object.values(t).find(Boolean) || '');
