import { describe, it, expect } from 'vitest';
import { vanAchterNaarVoor, metSchaduwOnder } from '../components/eventkaart/diepte';

const vorm = (id, ring) => ({ id, ring, o: Math.max(...ring.map((p) => p[1])), v: [{ d: `S${id}`, vul: '#000000', dekking: 0.13 }, { d: id, vul: '#ffffff' }] });
const ids = (l) => l.map((q) => q.id);
describe('wie staat vooraan op de kaart', () => {
  // Een lange schuine tent waar links onderaan een container tegen staat. De tent komt rechts lager uit.
  const tent = vorm('tent', [[4, 4], [10, 10], [16, 4], [10, -2]]); const bak = vorm('bak', [[4, 4], [7, 7], [4, 9.5], [1, 6.5]]);
  it('schuine buren: de container ervoor komt boven de tent, ook als de tent lager uitkomt', () => { expect(tent.o).toBeGreaterThan(bak.o); expect(ids(vanAchterNaarVoor([bak, tent]))).toEqual(['tent', 'bak']); expect(ids(vanAchterNaarVoor([tent, bak]))).toEqual(['tent', 'bak']); });
  it('een rij van achter naar voor, en vormen zonder voet blijven bovenaan', () => { const v = (i) => vorm(`v${i}`, [[0, i * 5], [4, i * 5], [4, i * 5 + 4], [0, i * 5 + 4]]); expect(ids(vanAchterNaarVoor([{ id: 'los', o: 1e6, v: [] }, v(2), v(0), v(1)]))).toEqual(['v0', 'v1', 'v2', 'los']); });
  it('vormen die door elkaar liggen, verdwijnen nooit', () => { const l = Array.from({ length: 30 }, (_, i) => vorm(`x${i}`, [[Math.sin(i) * 9, Math.cos(i) * 9], [Math.sin(i + 1) * 9, 3], [Math.cos(i) * 5, Math.sin(i * 2) * 8]])); expect(new Set(ids(vanAchterNaarVoor(l))).size).toBe(30); });
  it('schaduwen liggen samen onder alles', () => { const s = metSchaduwOnder([tent, bak]); expect(s.map((x) => x.d)).toEqual(['StentSbak', 'tent', 'bak']); expect(metSchaduwOnder([{ v: [{ d: 'a', vul: '#fff' }] }])).toHaveLength(1); });
});
