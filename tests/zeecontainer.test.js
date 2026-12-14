import { describe, it, expect } from 'vitest';
import { unitStijl, isZeeEl } from '../components/maps/containerbouw';

describe('zeecontainer', () => {
  it('herkent een zeecontainer en geeft hem gegolfde wanden in blauw of zwart', () => {
    expect(isZeeEl({ naam: 'Zeecontainer 20 ft (Warsco ZC-06-01)' })).toBe(true);
    expect(isZeeEl({ naam: 'Bureelcontainer 6 m' })).toBe(false);
    expect(unitStijl({ naam: 'Zeecontainer 40 ft' })).toMatchObject({ zee: true, paneel: '#2457A6', naadAf: 0.28 });
    expect(unitStijl({ naam: 'Zeecontainer 20 ft zwart' }).paneel).toBe('#25282C');
    expect(unitStijl({ naam: 'Zeecontainer 4 m', eigenschappen: { kleur: '#B91C1C' } }).paneel).toBe('#B91C1C');
  });
});

import { containerPrims } from '../components/maps/containerbouw';
describe('zeecontainer in 3D', () => {
  it('tekent ribben, hoekstukken en vier sluitstangen', () => {
    const T = (q) => q; const hk = [[0, 0], [6.06, 0], [6.06, 2.44], [0, 2.44]];
    const g = { it: { id: 'z', parameters: {} }, el: { naam: 'Zeecontainer 20 ft (Warsco ZC-06-01)' }, T, Lu: 6.06, Bu: 2.44, hk, x0: 0, x1: 6.06, y0: 0, y1: 2.44, v: 0, rot: 0, H: 2.59, z0: 0 };
    const p = containerPrims([g]);
    expect(p.filter((x) => x.k === 'doos' && x.kl === '#2B2F33').length).toBe(8);
    expect(p.filter((x) => x.kl === '#C9CDD2').length).toBe(8);
    expect(p.filter((x) => x.kl === '#2457A6').length).toBeGreaterThan(40);
  });
});
