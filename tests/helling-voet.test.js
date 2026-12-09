import { describe, it, expect } from 'vitest';
import { brugMaat, brugVakken, hellingenVanzelf, stellingAfgeleid, afwijking, hellingLengte } from '../components/maps/stellingbouw';

// Zoals op de plannen van Gigant: de laatste staanderrij van een helling staat tot 0,5 m boven de grond,
// het hellingdek loopt in dezelfde hellingsgraad door tot op de grond.
describe('voet van een helling', () => {
  it('rennersbrug: 6 + 3 + 6 vakken bij een dek op 3,5 m, met doorlopende aanloop', () => {
    const m = brugMaat({ doorgang: 3, hoogte: 2.81, ligger: 'ipe' });
    expect([m.H, m.nOp, m.nAf]).toEqual([3.5, 6, 6]);
    const b = brugVakken({ breed: 2, doorgang: 3, hoogte: 2.81, ligger: 'ipe' });
    expect(b.vakken['0,0']).toMatchObject({ soort: 'helling', laag: 0.5, h: 1 });
    const af = stellingAfgeleid(b);
    expect(af.aanloop).toHaveLength(4);
    expect(af.aanloop[0].L).toBeCloseTo(2.072, 2);
  });
  it('voet op 0,4 m: de aanloop volgt de helling (1,66 m)', () => {
    const af = stellingAfgeleid({ vakken: { '0,0': { soort: 'helling', laag: 0.4, h: 0.9, r: 0 }, '1,0': { soort: 'vloer', h: 0.9 } } });
    expect(af.aanloop[0].L).toBeCloseTo(1.66, 1);
  });
  it('voet op de grond: de gewone aanloopplaat', () => {
    const af = stellingAfgeleid({ vakken: { '0,0': { soort: 'helling', laag: 0, h: 0.5, r: 0 }, '1,0': { soort: 'vloer', h: 0.5 } } });
    expect(af.aanloop[0].L).toBe(1);
  });
  it('hellingen vanzelf stoppen bij een voet van 0,5 m', () => {
    const v = {}; for (let i = 0; i < 20; i++) v[`${i},0`] = i >= 9 && i <= 11 ? { soort: 'vloer', h: 3.5, vast: true, doorgang: true } : { soort: 'vloer', h: 0 };
    const r = hellingenVanzelf({ vakken: v });
    expect(Object.keys(r.st.vakken)).toHaveLength(15);
    expect(r.st.vakken['3,0']).toMatchObject({ laag: 0.5, h: 1 });
  });
  it('een half hellingvak stijgt evenredig minder en is geen afwijking', () => {
    const st = { vakken: { '0,0': { soort: 'helling', laag: 0.75, h: 1, r: 0 } }, maten: { x: { 0: 1.036 } } };
    expect(afwijking(st.vakken['0,0'], hellingLengte(st, '0,0', st.vakken['0,0']))).toBeNull();
    expect(afwijking({ soort: 'helling', laag: 0, h: 0.25, r: 0 })).not.toBeNull();
  });
});
