import { describe, it, expect } from 'vitest';
import { BANEN, verbodsteken, vlakVormen } from '@/components/eventkaart/lijnstijl';
const r = [[0, 0], [60, 0], [60, 40], [0, 40]];
describe('niet toegankelijk', () => {
  it('tekent een waas met banen erin, binnen de zone', () => { const v = vlakVormen([r], { stijl: 'banen', vul: '#eef0f3', arceer: '#9aa3af', dekking: 0.55, lijn: '#124c8c', dikte: 0 }); expect(v).toHaveLength(2); expect(v[1].klip).toBe(v[0].d); expect(v[1].vormen[0].dekking).toBe(BANEN.baanDekking / 100); expect(v[1].vormen[0].dikte).toBeCloseTo(1.5); expect(JSON.stringify(v)).not.toMatch(/NaN|Infinity/); });
  it('smallere banen geven meer lijnen', () => { const n = (baan) => vlakVormen([r], { stijl: 'banen', baan })[1].vormen[0].d.split('M').length; expect(n(2)).toBeGreaterThan(n(4)); });
  it('verbodsteken is een cirkel met een balk', () => { const v = verbodsteken(10, 10, 3); expect(v).toHaveLength(3); expect(v[2].d).toMatch(/^M8.5 9.58/); });
});
