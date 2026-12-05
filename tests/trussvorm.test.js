import { describe, it, expect } from 'vitest';
import { rasterVanVorm, vormBuiten } from '../components/maps/trussvorm';
import { rasterStukken } from '../components/maps/trussraster';
import { TRUSS_B } from '../components/maps/trussbouw';

describe('trussvorm', () => {
  it('boog 3 × 2 m: twee poten en een ligger', () => {
    const st = rasterStukken(rasterVanVorm({ s: 'boog', W: 3, H: 2 }));
    expect(st.filter((s) => s.op).reduce((a, s) => a + s.L, 0)).toBe(4);
    expect(st.filter((s) => !s.op).reduce((a, s) => a + s.L, 0)).toBe(3);
    expect(vormBuiten({ s: 'boog', W: 3, H: 2 }, TRUSS_B)[0]).toBeCloseTo(3 + 2 * TRUSS_B, 2);
  });
  it('kubus en wand', () => {
    expect(rasterStukken(rasterVanVorm({ s: 'kubus', W: 2, D: 2, H: 2 })).reduce((a, s) => a + s.L, 0)).toBe(24);
    expect(rasterVanVorm({ s: 'wand', W: 2, H: 2, n: 3 }).lijnen.length).toBe(7);
  });
});

import { trussVormNaam } from '../components/maps/trussvorm';
describe('trussVormNaam', () => {
  it('één regel per vorm', () => {
    expect(trussVormNaam({ naam: 'Truss H30V (zwart gelakt)' }, { s: 'boog', W: 3, H: 2 }, 'H30V')).toBe('Trussboog H30V 3 × 2 m (zwart gelakt)');
    expect(trussVormNaam({ naam: 'Truss H30V (alu)' }, { s: 'kubus', W: 2, D: 2, H: 2.5 }, 'H30V')).toBe('Truss-kubus H30V 2 × 2 × 2,5 m (alu)');
  });
});

import { trussVrijNaam } from '../components/maps/trussvorm';
describe('trussVrijNaam', () => {
  it('buitenmaat en lengte van een vrije truss', () => {
    const R = rasterVanVorm({ s: 'boog', W: 3, H: 2 });
    const n = trussVrijNaam({ naam: 'Truss H30V (alu)' }, { raster: R }, rasterStukken(R), 'H30V', 0.29);
    expect(n).toMatch(/^Trussconstructie H30V 3,58 × 0,29 × .* m, 7 m truss \(alu\)$/);
  });
});
