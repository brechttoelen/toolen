import { test, expect } from 'vitest';
import * as turf from '@turf/turf';
import { lijnStukken, PARKEER_STANDAARD } from '../components/maps/parkeren';

const el = { breedte_m: 4.5, diepte_m: 1.9 };
const recht = (m, rich = 90) => ({ type: 'LineString', coordinates: [[3, 51], turf.destination([3, 51], m, rich, { units: 'meters' }).geometry.coordinates] });
const afst = (a, b) => turf.distance(a, b, { units: 'meters' });

test('langs een rechte lijn: aantal, afstand en richting', () => {
  const it = { soort: 'element', geometrie: recht(50), parameters: { ...PARKEER_STANDAARD, tussen: 1 } };
  const s = lijnStukken(it, el);
  expect(s).toHaveLength(9); // (50 - 4,5) / 5,5 + 1
  expect(afst(s[0].midden, s[1].midden)).toBeCloseTo(5.5, 1);
  expect(s[0].rot).toBeCloseTo(0, 3); // lijn naar het oosten, wagen mee
  // rechts van de lijn = ten zuiden: 0,3 m + halve breedte
  const voet = [s[0].midden[0], 51];
  expect(afst(s[0].midden, voet)).toBeCloseTo(0.3 + 0.95, 1);
  expect(s[0].midden[1]).toBeLessThan(51);
});

test('haaks en schuin links: draaiing volgt de lijn', () => {
  const g = recht(30, 0); // naar het noorden: richting = -90
  const h = lijnStukken({ soort: 'element', geometrie: g, parameters: { ...PARKEER_STANDAARD, parkeren: 'haaks', kant: 'links', tussen: 0.4 } }, el);
  expect(h.length).toBe(Math.floor((30 - 1.9) / 2.3) + 1);
  expect(h[0].rot).toBeCloseTo(180, 3); // links van noord = west, neus naar het westen
  const sc = lijnStukken({ soort: 'element', geometrie: g, parameters: { ...PARKEER_STANDAARD, parkeren: 'schuin', hoek: 45, kant: 'rechts' } }, el);
  expect(sc[0].rot).toBeCloseTo(315, 3); // noord (270) + 45 met de klok mee = noordoost
});

test('bocht: wagens draaien mee', () => {
  const a = [3, 51]; const b = turf.destination(a, 30, 90, { units: 'meters' }).geometry.coordinates; const c = turf.destination(b, 30, 0, { units: 'meters' }).geometry.coordinates;
  const s = lijnStukken({ soort: 'element', geometrie: { type: 'LineString', coordinates: [a, b, c] }, parameters: { ...PARKEER_STANDAARD } }, el);
  expect(s[0].rot).toBeCloseTo(0, 1);
  expect(s[s.length - 1].rot).toBeCloseTo(270, 1);
});

test('kaart en telling: één vlak per wagen', async () => {
  const { naarGeojson, maten } = await import('../components/maps/stijl');
  const auto = { id: 'e1', naam: 'Auto', tekenwijze: 'schaal', categorie: 'Vervoer', breedte_m: 4.5, diepte_m: 1.9, eigenschappen: {} };
  const it = { id: 'i1', soort: 'element', element_id: 'e1', laag_id: 'l1', geometrie: recht(50), parameters: { ...PARKEER_STANDAARD, tussen: 1 } };
  const uit = naarGeojson([it], new Map([['l1', { id: 'l1' }]]), new Map([['e1', auto]]));
  const n = uit.vormen.features.filter((f) => f.properties.id === 'i1').reduce((t, f) => t + (f.geometry.type === 'Polygon' ? 1 : f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates.length : 0), 0);
  expect(n).toBe(9);
  expect(maten(it, auto).stuks).toBe(9);
});
