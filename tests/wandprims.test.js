import { describe, it, expect } from 'vitest';
import { wandPrims } from '../components/maps/ConceptStudio';

const doek = new Map([['d1', { eigenschappen: { beeld: 'x/y.png', verhouding: 2 } }]]);
const frame = (x, extra = {}) => ({ i: x, a: [x, 0], e: [x + 1, 0], r: 0, b: 1, h: 2, z0: 0, voor: 'd1', ...extra });

describe('wandPrims', () => {
  it('geeft per frame en kant eigen klikdata', () => {
    const uit = []; wandPrims(uit, { fr: [frame(0), frame(1)], o: [0, 0] }, doek, (f, k) => ({ frame: f.i, kant: k }));
    const vlakken = uit.filter((p) => p.k === 'vlak');
    expect(vlakken.map((p) => `${p.data.frame}${p.data.kant}`)).toEqual(['0voor', '0achter', '1voor', '1achter']);
  });
  it('één doek over twee frames: elk frame toont zijn eigen helft', () => {
    const uit = []; wandPrims(uit, { fr: [frame(0, { voorOver: { g: 'a', u0: 0, u1: 0.5, v0: 0, v1: 1 } }), frame(1, { voorOver: { g: 'a', u0: 0.5, u1: 1, v0: 0, v1: 1 } })], o: [0, 0] }, doek, {});
    const [b0, b1] = uit.filter((p) => p.k === 'beeld');
    expect(b0.plaats.W).toBeCloseTo(2); expect(b0.plaats.raam).toEqual([0, 0, 1, 2]); expect(b1.plaats.raam).toEqual([1, 0, 2, 2]);
    // het hele doek begint voor beide frames op dezelfde plek
    expect(b0.A[0]).toBeCloseTo(b1.A[0]); expect(b0.B[0]).toBeCloseTo(b1.B[0]); expect(Math.abs(b0.B[0] - b0.A[0])).toBeCloseTo(2);
  });
  it('zonder doorlopend doek is het raam het hele frame', () => {
    const uit = []; wandPrims(uit, { fr: [frame(0)], o: [0, 0] }, doek, {});
    const b = uit.find((p) => p.k === 'beeld'); expect(b.plaats.raam).toEqual([0, 0, 1, 2]); expect(b.plaats.wijze).toBe('vullen');
  });
});

describe('omkadering', () => {
  it('een wand die niet op de oorsprong staat wordt strak omkaderd (balken tellen op hun eigen plek mee)', async () => {
    const T = await import('three'); const { primsGroep } = await import('../components/maps/TentDrieGL');
    const uit = []; wandPrims(uit, { fr: [frame(5), frame(6)], o: [0, 0] }, doek, {});
    const { groep } = primsGroep(T, uit, () => {}); const box = new T.Box3().setFromObject(groep);
    expect(box.min.x).toBeGreaterThan(4.9); expect(box.max.x).toBeLessThan(7.1); expect(box.min.y).toBeGreaterThanOrEqual(0);
  });
});
