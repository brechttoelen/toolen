import { test, expect } from 'vitest';
import { naarGeojson } from '../components/maps/stijl';

const el = { id: 'mast', naam: 'Vlaggenmast op mobiele voet', tekenwijze: 'schaal', categorie: 'Vlaggen', breedte_m: 1.2, diepte_m: 1.2, eigenschappen: { vlag: { breedte_m: 1.5 } } };
const item = (aantal) => ({ id: 'i', laag_id: 'l', element_id: 'mast', soort: 'element', velden: {}, stijl: {},
  geometrie: { type: 'Polygon', coordinates: [[[2.9, 51.2], [2.9005, 51.2], [2.9005, 51.2001], [2.9, 51.2001], [2.9, 51.2]]] },
  parameters: { midden: [2.90025, 51.20005], breedte: aantal > 1 ? 43.6 : 1.2, diepte: 1.2, rot: 105, ...(aantal > 1 ? { aantal, tussen: 20 } : {}) } });
// Gelijke vormen worden samengevoegd tot een Multi-geometrie: tel de losse lijnen.
const vlaggen = (aantal) => {
  const r = naarGeojson([item(aantal)], new Map([['l', { id: 'l', naam: 'Vlaggen', zichtbaar: true }]]), new Map([['mast', el]]));
  return r.vormen.features.filter((f) => f.properties?.doekband && f.properties.kleur === '#ffffff').flatMap((f) => (f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : [f.geometry.coordinates]));
};

test('één mast: één vlag', () => { expect(vlaggen(1).length).toBe(1); });
test('drie masten naast elkaar: elke mast zijn vlag, op zijn eigen plaats', () => {
  const v = vlaggen(3); expect(v.length).toBe(3);
  expect(new Set(v.map((l) => l[0].map((x) => x.toFixed(6)).join(','))).size).toBe(3);
});
