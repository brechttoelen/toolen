import { it, expect } from 'vitest';
import { kleefTent } from '../components/maps/TentVloerPlan';
import { tentGroep, tentAssen } from '../components/maps/tentbouw';

const E20 = { id: 'e20', naam: 'Kadertent 20', breedte_m: '5.0', diepte_m: '20', categorie: 'Tenten en vloeren', eigenschappen: { module: true, familie: 'Kadertent (travee 5 m)', tags: ['kadertent', 'tent'] } };
const E10 = { ...E20, id: 'e10', naam: 'Kadertent 10', diepte_m: '10' };
const elM = new Map([[E20.id, E20], [E10.id, E10]]);
const hoofd = { id: 'h', element_id: 'e20', parameters: { midden: [2.89907, 51.22448], breedte: 50, diepte: 20, rot: 324.7 }, velden: {} };
const zet = (blok, id) => { const A = tentAssen(hoofd, E20); return { id, element_id: 'e10', parameters: { midden: A.naarGeo([blok.x, blok.y]), breedte: blok.b, diepte: blok.d, rot: 324.7 }, velden: {} }; };

it('een nieuwe tent komt altijd tegen een bestaande tent', () => {
  const b = kleefTent({ x: 57.3, y: 4.2, b: 10, d: 10 }, [[0, 0, 50, 20]]);
  expect(b).toMatchObject({ x: 55, y: 5 });
  // Ver van alles: toch tegen de dichtste zijde.
  const ver = kleefTent({ x: 70, y: 30, b: 10, d: 10 }, [[0, 0, 50, 20], [50, 0, 60, 10]]);
  const raakt = (q) => (Math.abs(ver.x - 5 - q[2]) < 1e-6 || Math.abs(ver.x + 5 - q[0]) < 1e-6 || Math.abs(ver.y - 5 - q[3]) < 1e-6 || Math.abs(ver.y + 5 - q[1]) < 1e-6);
  expect(raakt([0, 0, 50, 20]) || raakt([50, 0, 60, 10])).toBe(true);
});

it('drie tenten na elkaar vormen één geheel', () => {
  const boxes = [[0, 0, 50, 20]];
  const b = kleefTent({ x: 58, y: 6, b: 10, d: 10 }, boxes); boxes.push([b.x - 5, b.y - 5, b.x + 5, b.y + 5]);
  const c = kleefTent({ x: 68.4, y: 4.1, b: 10, d: 10 }, boxes);
  expect(c).toMatchObject({ x: 65, y: 5 });
  const c2 = kleefTent({ x: 72, y: 1, b: 10, d: 10 }, boxes);
  expect(c2.x).toBe(65);
  const items = [hoofd, zet(b, 'b'), zet(c, 'c')];
  expect(tentGroep(hoofd, E20, items, elM).map((g) => g.it.id)).toEqual(['h', 'b', 'c']);
});

it('nooit over een bestaande tent', () => {
  const r = kleefTent({ x: 25, y: 10, b: 10, d: 10 }, [[0, 0, 50, 20]]);
  expect(r.y === -5 || r.y === 25).toBe(true);
});

it('de spits van de hogere tent blijft dicht als er een smallere tent tegen de gevel staat', () => {
  const E15 = { ...E20, id: 'e15', diepte_m: '15' }; const el = new Map([...elM, [E15.id, E15]]);
  const A = tentAssen(hoofd, E20);
  const n15 = { id: 'n', element_id: 'e15', parameters: { midden: A.naarGeo([55, 12.5]), breedte: 10, diepte: 15, rot: 324.7 }, velden: {} };
  const g = tentGroep(hoofd, E20, [hoofd, n15], el);
  expect([...g[0].spits].sort()).toEqual(['A-1', 'A-2', 'A-3']);
  expect(g[1].spits.size).toBe(0);
});
