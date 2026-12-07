import { describe, it, expect } from 'vitest';
import { driehoekPlekken } from '../components/maps/stijl';

// Rechthoek van hekken: zijde 1 heeft 3 hekken, de kop (zijde 2) één hek. De hoeknaad hoort bij het vorige stuk.
const p = (x) => [x * 0.00005, 0];
const naden = [
  { p: p(0), run: 0 }, { p: p(1), run: 0 }, { p: p(2), run: 0 }, { p: p(3), run: 0 },
  { p: [p(3)[0], 0.00003], run: 1 },
];

describe('driehoekPlekken', () => {
  it('laat een gekozen hek na een hoek toe, ook een kop van één hek', () => {
    expect(driehoekPlekken(naden, 5, [3])).toEqual([3]);
    expect(driehoekPlekken(naden, 5, [0, 3, 3])).toEqual([0, 3]);
  });
  it('slaat een hek zonder lengte over', () => {
    const nul = [{ p: [0, 0], run: 0 }, { p: [0, 0], run: 1 }];
    expect(driehoekPlekken(nul, 1, [0])).toEqual([]);
  });
});
