import { test, expect } from 'vitest';
import * as turf from '@turf/turf';
import { deurPlek, deurPlaats, schuifOpening } from '../components/maps/deur.js';
import { nadenVan } from '../components/maps/stijl.js';
test('schuifpoort in een bocht', () => {
  const a = [2.9, 51.22]; const b = turf.destination(a, 40, 70, { units: 'meters' }).geometry.coordinates;
  const el = { tekenwijze: 'lijn', eenheid_m: 2.5, categorie: 'Hekken en afsluitingen', naam: 'Schuin dranghek' };
  const lijn = { id: 'L', geometrie: { type: 'LineString', coordinates: [a, b] }, parameters: { bogen: { 0: -2.69 } } };
  const n0 = nadenVan(lijn.geometrie, el, lijn.parameters.bogen, null);
  const klik = n0[7].p;
  const pl = deurPlek(lijn, el, klik, 2.5);
  expect(pl.fout).toBeUndefined();
  lijn.parameters.openingen = [{ id: 'D', k: pl.k, d: pl.d, b: 2.5 }];
  const n1 = nadenVan(lijn.geometrie, el, lijn.parameters.bogen, lijn.parameters.openingen);
  expect(n1.length).toBe(n0.length - 1);
  const dp = deurPlaats(lijn, lijn.parameters.openingen[0], 0.9);
  // de deur ligt op de kromme: dicht bij het midden van de naden rond de opening
  const open = n1.find((x) => x.open);
  const ver = turf.distance(dp.midden, turf.midpoint(open.p, open.q).geometry.coordinates, { units: 'meters' });
  expect(ver).toBeLessThan(0.05);
  const deur = { id: 'D', parameters: { midden: n0[12].p, inLijn: { lijn: 'L' } } };
  const s = schuifOpening(lijn, deur);
  expect(s.opening.d).toBeGreaterThan(pl.d);
});
