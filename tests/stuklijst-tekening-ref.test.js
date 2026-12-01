import { test, expect } from 'vitest';
import * as turf from '@turf/turf';
import { berekenStuklijst } from '../components/maps/Stuklijst';
import { metTekening } from '../components/maps/tekeningen';

// Een dranghek met tekening_ref telt per recht stuk, ook als het element rechtstreeks uit de database komt
// (zonder de tekening erbij), zoals in de fiche en de deellink.
test('stuklijst telt gelijk met en zonder de opgezochte tekening', () => {
  const M = { units: 'meters' }; const a = [2.9, 51.2];
  // Zigzag: 12 stukken van 3,2 m (elk 2 hekken per recht stuk; op totale lengte zou het 16 zijn).
  const c = [a]; for (let i = 1; i <= 12; i++) c.push(turf.destination(c[i - 1], 3.2, i % 2 ? 60 : 120, M).geometry.coordinates);
  const el = { id: 'e', naam: 'Dranghek 2,5 m', categorie: 'Hekken', tekenwijze: 'lijn', eenheid_m: 2.5, eigenschappen: { tekening_ref: 'hk-dranghek-2-5' } };
  const item = { id: 'i', soort: 'element', element_id: 'e', laag_id: 'l', geometrie: { type: 'LineString', coordinates: c }, parameters: {}, velden: {}, stijl: {} };
  const tel = (e) => berekenStuklijst([item], new Map([['e', e]]), new Map()).elementen.find((r) => r.naam === 'Dranghek 2,5 m').aantal;
  expect(metTekening(el).eigenschappen.tekening).toBeTruthy();
  expect(tel(el)).toBe(24);
  expect(tel(metTekening(el))).toBe(24);
});
