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

// Deur in een rechte lijn: de hekken voor en na de deur houden hun maat, het laatste vangt de rest op.
test('deur krimpt de hekken niet: volle hekken voor en na de deur', () => {
  const a = [2.9, 51.2]; const b = turf.destination(a, 20, 90, { units: 'meters' }).geometry.coordinates;
  const g = { type: 'LineString', coordinates: [a, b] }; const el = { eenheid_m: 3.5 }; const e1 = 20 / 6;
  const m = nadenVan(g, el, null, [{ id: 'd', k: 0, d: 2 * e1, b: 1 }]);
  const na = m.filter((n) => n.run === 1).map((n) => n.d);
  expect(na[0]).toBeCloseTo(e1, 2); expect(na[1]).toBeCloseTo(2 * e1, 2); expect(na[2]).toBeCloseTo(3 * e1, 2);
  expect(na[3]).toBeCloseTo(20 - 2 * e1 - 1, 2);
  expect(m.length - 1).toBe(6);
});

// Heras en bouwhek: altijd volle maat; het laatste hek overlapt, een klein gat blijft open tenzij je het dicht.
test('volle maat: laatste hek overlapt, klein gat enkel dicht op vraag', () => {
  const M = { units: 'meters' }; const a = [2.9, 51.2]; const el = { eenheid_m: 3.5, eigenschappen: { volle_maat: true } };
  const lijn = (L) => ({ type: 'LineString', coordinates: [a, turf.destination(a, L, 90, M).geometry.coordinates] });
  const ver = (p) => turf.distance(a, p, M);
  const m = nadenVan(lijn(20), el);
  expect(m.length - 1).toBe(6);
  expect(ver(m[5].p)).toBeCloseTo(17.5, 1); expect(ver(m[5].q)).toBeCloseTo(16.5, 1); expect(ver(m[6].p)).toBeCloseTo(20, 1);
  const open = nadenVan(lijn(21.3), el);
  expect(open.length - 1).toBe(6); expect(ver(open[6].p)).toBeCloseTo(21, 1);
  const dicht = nadenVan(lijn(21.3), el, null, null, true);
  expect(dicht.length - 1).toBe(7); expect(ver(dicht[6].q)).toBeCloseTo(17.8, 1); expect(ver(dicht[7].p)).toBeCloseTo(21.3, 1);
});

test('losse naden: één schoor op één naad, naast gekozen hekken', async () => {
  const { naadPlekken } = await import('../components/maps/stijl.js');
  const naden = Array.from({ length: 7 }, (_, i) => ({ p: [i, 0] }));
  expect(naadPlekken({ waar: 'gekozen', plekken: [], naden: [3], nzijden: { 3: 'links' } }, naden)).toEqual([[3, 'links']]);
  expect(naadPlekken({ waar: 'gekozen', plekken: [0], naden: [4] }, naden).map((x) => x[0])).toEqual([0, 1, 4]);
});
