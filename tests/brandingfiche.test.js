import { test, expect } from 'vitest';
import { ficheRijen } from '../components/maps/brandingfiche';

test('fiche: truss-doeken per kant, lege achterkant niet', () => {
  const m = new Map([['a', { id: 'a', naam: 'Ontwerp A', eigenschappen: { afmeting: '250 × 450 cm' } }]]);
  const it = { velden: { truss: { doeken: [{ voor: 'a', achter: null, s0: 0, s1: 2.58, z0: 0, z1: 4.79 }, { voor: null, achter: 'a' }] } } };
  const r = ficheRijen(it, { naam: 'Truss', eigenschappen: {} }, m);
  expect(r.map((x) => `${x.plek}|${x.kant}|${x.naam}|${x.maat}`)).toEqual(['Doek 1|voorkant|Ontwerp A|2,58 × 4,79 m', 'Doek 2|achterkant|Ontwerp A|250 × 450 cm']);
});
