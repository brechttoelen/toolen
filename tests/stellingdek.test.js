import { describe, it, expect } from 'vitest';
import { dekVan, dekOp, dekControles, dekLast, dekPrims, dekStelsel } from '../components/maps/stellingdek';

const podium = () => {
  const vakken = {};
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) vakken[`${i},${j}`] = { soort: 'vloer', h: 1, portaal: 3 };
  return { vakken, dak: { vorm: 'boog', as: 'x', pijl: 0.8 }, trappen: [{ id: 't', rand: '0,2,1', breed: 1.04, pos: 'begin' }] };
};
const host = { id: 'h', geometrie: { type: 'LineString', coordinates: [[2.8996, 51.2236], [2.8997, 51.2237]] }, velden: { stelling: podium() } };
const blok = (id, ring, hoogte = 1, kg = 0) => ({ id, element_id: `e${id}`, velden: { binnen: { host: 'h', verd: 'g', lokaal: { geometrie: { type: 'Polygon', coordinates: [[...ring, ring[0]]] } } } } });
const els = (extra = {}) => new Map(Object.entries(extra).map(([k, v]) => [k, { id: k, naam: k, eigenschappen: v }]));

describe('dek van een stelling', () => {
  it('omtrek is één rechthoek van 4 × 3 vakken', () => {
    const d = dekVan(host.velden.stelling);
    expect(d.ringen.length).toBe(1);
    expect(d.ringen[0].length).toBe(5);
    expect(d.m2).toBeCloseTo(4 * 3 * 2.072 * 2.072, 2);
    expect(d.trappen.length).toBe(1);
    expect(d.staanders.length).toBe(8);
  });
  it('hoogte en dak: onder de boog hoger in het midden', () => {
    const d = dekVan(host.velden.stelling);
    const rand = dekOp(d, [0.2, 3]); const mid = dekOp(d, [4.14, 3]);
    expect(rand.h).toBe(1);
    expect(mid.dak).toBeGreaterThan(rand.dak + 0.5);
    expect(dekOp(d, [-1, 1])).toBe(null);
  });
  it('stelsel: midden is het eerste punt, rot volgt de lijn', () => {
    const s = dekStelsel(host);
    expect(s.midden).toEqual([2.8996, 51.2236]);
    expect(Math.abs(s.rot)).toBeGreaterThan(1);
  });
  it('controles: te hoog, over de rand, voor de trap, te zwaar', () => {
    const items = [
      blok('hoog', [[3.5, 2], [4.5, 2], [4.5, 3], [3.5, 3]]),
      blok('rand', [[7.5, 1], [9, 1], [9, 2], [7.5, 2]]),
      blok('trap', [[0.3, 5.8], [0.8, 5.8], [0.8, 6.1], [0.3, 6.1]]),
      blok('zwaar', [[5, 4.5], [5.5, 4.5], [5.5, 5], [5, 5]]),
    ];
    const em = els({ ehoog: { hoogte_m: 5 }, erand: {}, etrap: {}, ezwaar: { gewicht_kg: 3000 } });
    const c = dekControles(host, items, em);
    expect(c.some((x) => x.id === 'hoog' && x.soort === 'dak')).toBe(true);
    expect(c.some((x) => x.id === 'rand' && x.soort === 'rand')).toBe(true);
    expect(c.some((x) => x.id === 'trap' && x.soort === 'trap')).toBe(true);
    expect(c.some((x) => x.soort === 'last')).toBe(true);
    expect(dekLast(host, items, em).kg).toBe(3000);
  });
  it('3D: een blok staat op het dek', () => {
    const P = dekPrims(host, [blok('b', [[3, 2], [4, 2], [4, 3], [3, 3]])], els({ eb: { hoogte_m: 1 } }));
    expect(P.length).toBeGreaterThan(0);
    expect(Math.min(...P.flatMap((p) => p.w.map((q) => q[2])))).toBeCloseTo(1, 3);
  });
});

describe('dek: randgevallen', () => {
  it('wand van 2,98 m past onder het Gigant-dak (3,0 m op de rand), wand op de rand staat op het dek', () => {
    const vrij = []; for (let k = 0; k < 2; k++) { vrij.push({ id: `p${k}`, b: 0.992, h: 0.992, p: [k * 0.992, 0], r: 0, z: 0 }); vrij.push({ id: `f${k}`, b: 0.992, h: 1.984, p: [k * 0.992, 0], r: 0, z: 0.992 }); }
    const w = { id: 'w', element_id: 'wand', velden: { wand: { vrij }, binnen: { host: 'h', verd: 'g', lokaal: { geometrie: { type: 'LineString', coordinates: [[6.304, 1], [8.288, 1]] } } } } };
    const em = new Map([['wand', { id: 'wand', naam: 'Wand', eigenschappen: { wand: {} } }]]);
    expect(dekControles(host, [w], em)).toEqual([]);
  });
});

import { stellingAfgeleid as afg } from '../components/maps/stellingbouw';
describe('afgeschuind vak', () => {
  it('driehoek: twee randen weg, schuine rand erbij, schuine rand erbij', () => {
    const st = { vakken: { '0,0': { soort: 'vloer', h: 0.8, schuin: 2 }, '1,0': { soort: 'vloer', h: 0.8 } } };
    const af = afg(st);
    const r = af.randen.filter((x) => x.i === 0 && x.j === 0).map((x) => x.k).sort();
    expect(r).toEqual([2, 3, 6]);
    // De buur rechts ziet links geen buur meer (de rand 0 van het driehoekje valt weg).
    const rb = af.randen.find((x) => x.i === 1 && x.j === 0 && x.k === 2);
    expect(rb.buiten).toBe(true);
  });
});
