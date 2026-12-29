import { describe, it, expect } from 'vitest';
import { houtVormen, richting, vloeren } from '@/components/eventkaart/hout';
import { vlakVormen } from '@/components/eventkaart/lijnstijl';
import { opp } from '@/components/eventkaart/meetkunde';

const plaat = (x, y, b = 2.5, h = 1) => [[x, y], [x + b, y], [x + b, y + h], [x, y + h]];
describe('houtlook', () => {
  it('losse platen worden één vloer, met een los stuk apart', () => { const l = []; for (let i = 0; i < 10; i++) for (let j = 0; j < 5; j++) l.push(plaat(i * 2.55, j * 1.05)); const v = vloeren([...l, plaat(60, 60)]); expect(v).toHaveLength(2); expect(v.map((q) => q.length)).toEqual([1, 1]); expect(Math.abs(opp(v.find((q) => q[0][0][0] < 50)[0]))).toBeCloseTo(25.45 * 5.2, 0); });
  it('planken lopen in de lengte, ook als de vloer schuin ligt of uit stukjes rand bestaat', () => { const c = Math.cos(0.6); const s = Math.sin(0.6); const r = [[0, 0], [10, 0], [20, 0], [30, 0], [30, 12], [0, 12]].map(([x, y]) => [x * c - y * s, x * s + y * c]); expect(richting(r)).toBeCloseTo(0.6, 5); });
  it('tekent vectoren binnen de vloer, telkens hetzelfde, en smaller geeft meer planken', () => { const a = houtVormen([plaat(0, 0, 40, 10)], { vul: '#c89b62' }); expect(a[1].klip).toBe(a[0].d); expect(a[1].vormen.length).toBe(3); expect(houtVormen([plaat(0, 0, 40, 10)], { vul: '#c89b62' })).toEqual(a); const n = (q) => q[1].vormen.at(-1).d.split('M').length; expect(n(houtVormen([plaat(0, 0, 40, 10)], { breed: 0.5 }))).toBeGreaterThan(n(a)); expect(JSON.stringify(a)).not.toMatch(/NaN|Infinity/); });
  it('werkt ook als vulling van een zone', () => { const v = vlakVormen([plaat(0, 0, 20, 8)], { stijl: 'hout', vul: '#c89b62', lijn: '#755b15', dikte: 0.3 }); expect(v[0].vul).toBe('#c89b62'); expect(v.length).toBeGreaterThan(2); });
});
