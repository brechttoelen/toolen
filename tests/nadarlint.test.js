import { test, expect } from 'vitest';
import * as turf from '@turf/turf';
import { lintOpeningen, lintMeter, nadenVan, openingenVanItem, maten } from '../components/maps/stijl';

const el = { tekenwijze: 'lijn', eenheid_m: 2.5, categorie: 'Hekken en afsluitingen', eigenschappen: {} };
const lijn = (m) => ({ type: 'LineString', coordinates: [[3.0, 51.0], turf.destination([3.0, 51.0], m, 90, { units: 'meters' }).geometry.coordinates] });

test('nadarlint: 2 hekken, 5 m lint, 2 hekken, … en hekken op het einde', () => {
  const it = { geometrie: lijn(40), parameters: { lint: { hekken: 2, meter: 5 } } };
  const op = lintOpeningen(it, el);
  expect(op.map((o) => Math.round(o.d))).toEqual([5, 15, 25]);
  expect(lintMeter(it, el)).toBe(15);
  const naden = nadenVan(it.geometrie, el, null, openingenVanItem(it, el), false);
  expect(naden.length - 1).toBe(10);
  const m = maten(it, el);
  expect(m.stuks).toBe(10); expect(m.lint_m).toBe(15);
});

test('zonder lint of te kort: geen lint', () => {
  expect(lintOpeningen({ geometrie: lijn(40), parameters: {} }, el)).toEqual([]);
  expect(lintOpeningen({ geometrie: lijn(6), parameters: { lint: { hekken: 2, meter: 5 } } }, el)).toEqual([]);
});

test('geen lint over een deur', () => {
  const it = { geometrie: lijn(40), parameters: { lint: { hekken: 2, meter: 5 }, openingen: [{ id: 'deur', k: 0, d: 16, b: 2 }] } };
  expect(lintOpeningen(it, el).map((o) => Math.round(o.d))).toEqual([5, 25]);
});
