import { describe, it, expect } from 'vitest';
import { plaatser, ringOm, hoekVan, binnen } from '../components/maps/containerplaats';

// Een unit van 6 × 2,44 m met zijn midden op mid, op verdieping v.
const unit = (id, mid, v = 0, extra = {}) => ({ g: { it: { id, velden: {} }, el: { eigenschappen: { stapelbaar: 3 } }, v, ...extra.g }, ring: ringOm(mid, 6, 2.44, 0), mid, L: 6, B: 2.44, trap: false, auto: false, ...extra });

describe('containerplaats', () => {
  it('ringOm en hoekVan horen bij elkaar', () => {
    const r = ringOm([0, 0], 6, 2.44, Math.PI / 6);
    expect(hoekVan(r)).toBeCloseTo(Math.PI / 6, 6);
    expect(binnen([0, 0], r)).toBe(true); expect(binnen([10, 0], r)).toBe(false);
  });
  it('botst: overlap op dezelfde verdieping, niet op een andere en niet met zichzelf', () => {
    const P = plaatser([unit('a', [0, 0], 0)]);
    expect(P.botst(ringOm([1, 0], 6, 2.44, 0), 0, null)).toBe(true);
    expect(P.botst(ringOm([1, 0], 6, 2.44, 0), 1, null)).toBe(false);
    expect(P.botst(ringOm([1, 0], 6, 2.44, 0), 0, 'a')).toBe(false);
    expect(P.botst(ringOm([20, 0], 6, 2.44, 0), 0, null)).toBe(false);
  });
  it('kleef: een hoek dicht bij een hoek van een andere unit springt erop', () => {
    const P = plaatser([unit('a', [0, 0], 0)]);
    // Tweede unit rechts ernaast, 10 cm te ver en 5 cm te hoog.
    const [dx, dy] = P.kleef(ringOm([6.1, 0.05], 6, 2.44, 0), 0, null, 0.3);
    expect(dx).toBeCloseTo(-0.1, 6); expect(dy).toBeCloseTo(-0.05, 6);
    expect(P.kleef(ringOm([20, 0], 6, 2.44, 0), 0, null, 0.3)).toEqual([0, 0]);
  });
  it('magOp: op de grond altijd, hoger enkel op een unit eronder', () => {
    const P = plaatser([unit('a', [0, 0], 0)]);
    expect(P.magOp([50, 50], 0, null)).toBe(true);
    expect(P.magOp([50, 50], 1, null, ringOm([50, 50], 6, 2.44, 0))).toBe(false);
    expect(P.magOp([0, 0], 1, null, ringOm([0, 0], 6, 2.44, 0))).toBe(true);
    expect(P.draagt({ trap: false, auto: false, g: { v: 0, el: { eigenschappen: { stapelbaar: 1 } } } }, 1)).toBe(false);
  });
});
