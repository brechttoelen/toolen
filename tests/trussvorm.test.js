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
