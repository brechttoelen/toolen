import { describe, it, expect } from 'vitest';
import { tribuneVormen } from '@/components/eventkaart/tribune';
import { isTribune, vlakVormen } from '@/components/eventkaart/lijnstijl';
const blok = (r, h, vul) => [{ d: 'M0 0L1 1Z', vul: '#000000' }, { d: `M${r[0][0][0]} ${r[0][0][1]}Z`, vul }];
const ring = [[0, 0], [30, 0], [30, 8], [0, 8]]; const teken = (staan) => tribuneVormen(ring, { staan, blok, stoel: '#123456', hoog: 2, kijk: [15, 20] });
describe('staantribune', () => {
  it('heeft leunbeugels op minder treden dan er rijen stoeltjes zijn', () => { const z = teken(false).filter((x) => x.lijn === '#123456'); const s = teken(true).filter((x) => x.lijn === '#123456'); expect(s.length).toBeGreaterThan(1); expect(s.length).toBeLessThan(z.length); });
  it('de beugels verspringen en blijven binnen de tribune', () => { const s = teken(true).filter((x) => x.lijn === '#123456').map((x) => [...x.d.matchAll(/[ML](-?[\d.]+) /g)].map((m) => +m[1])); expect(new Set(s.map((l) => l[0])).size).toBe(2); s.flat().forEach((x) => { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(30); }); });
  it('telt overal als tribune, ook in de legende', () => { expect([isTribune('rijen'), isTribune('staan'), isTribune('plat')]).toEqual([true, true, false]); expect(vlakVormen([ring], { stijl: 'staan' }).some((x) => x.klip)).toBe(true); });
});
