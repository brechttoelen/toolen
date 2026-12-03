import { test, expect } from 'vitest';
import { rijMaat, rijStukken, stukRing, isVoertuig } from '../components/maps/parkeren';

const L = 4.5; const W = 1.9;
const overlapt = (a, b) => {
  // Twee gedraaide rechthoeken: scheidende-as-test.
  const ra = stukRing(a).slice(0, 4); const rb = stukRing(b).slice(0, 4);
  for (const r of [ra, rb]) for (let i = 0; i < 4; i += 1) {
    const [x1, y1] = r[i]; const [x2, y2] = r[(i + 1) % 4]; const nx = y2 - y1; const ny = x1 - x2;
    const pa = ra.map(([x, y]) => x * nx + y * ny); const pb = rb.map(([x, y]) => x * nx + y * ny);
    if (Math.max(...pa) <= Math.min(...pb) + 1e-6 || Math.max(...pb) <= Math.min(...pa) + 1e-6) return false;
  }
  return true;
};
const binnen = (st, B, D) => stukRing(st).every(([x, y]) => Math.abs(x) <= B / 2 + 1e-6 && Math.abs(y) <= D / 2 + 1e-6);

test('achter elkaar: zoals vroeger', () => {
  expect(rijMaat({ n: 3, t: 1, L, W })).toEqual({ B: 3 * L + 2, D: W });
  const s = rijStukken({ aantal: 3, tussen: 1, breedte: 3 * L + 2, diepte: W });
  expect(s.map((x) => x.rot)).toEqual([0, 0, 0]);
  expect(s[1].x - s[0].x).toBeCloseTo(L + 1);
});

test('haaks en schuin: wagens raken elkaar niet en passen in de rechthoek', () => {
  for (const [parkeren, hoek] of [['haaks', 0], ['schuin', 30], ['schuin', 45], ['schuin', 60], ['schuin', 75]]) {
    for (const spiegel of [false, true]) {
      const { B, D } = rijMaat({ n: 5, t: 0.3, L, W, parkeren, hoek });
      const s = rijStukken({ aantal: 5, tussen: 0.3, stuk_l: L, stuk_w: W, parkeren, hoek, spiegel, breedte: B, diepte: D });
      expect(s).toHaveLength(5);
      for (const x of s) expect(binnen(x, B, D)).toBe(true);
      for (let i = 1; i < s.length; i += 1) expect(overlapt(s[i - 1], s[i])).toBe(false);
    }
  }
  expect(rijMaat({ n: 4, t: 0, L, W, parkeren: 'haaks' })).toEqual({ B: 4 * W, D: L });
});

test('voertuigen herkennen', () => {
  expect(isVoertuig({ tekenwijze: 'schaal', eigenschappen: { tags: ['voertuig'] } })).toBe(true);
  expect(isVoertuig({ tekenwijze: 'schaal', categorie: 'Toiletten', eigenschappen: { tags: ['wc'] } })).toBe(false);
});
