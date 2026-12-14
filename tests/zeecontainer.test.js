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

describe('kleur, trap en wagen', () => {
  const T = (q) => q;
  const mk = (id, el, x0, y0, x1, y1, v, z0, H, extra = {}, velden = {}) => ({ it: { id, parameters: {}, velden }, el, T, Lu: x1 - x0, Bu: y1 - y0, hk: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], x0, y0, x1, y1, v, rot: 0, H, z0, ...extra });
  it('een eigen kleur kleurt de hele container, ook kader en dak', () => {
    const p = containerPrims([mk('z', { naam: 'Zeecontainer 20 ft' }, 0, 0, 6.06, 2.44, 0, 0, 2.59, {}, { branding: { kleur: '#ECEDEE' } })]);
    expect(p.some((x) => x.kl === '#2457A6')).toBe(false);
    expect(p.some((x) => x.k === 'vlak' && x.vul === '#ECEDEE')).toBe(true);
  });
  it('het bordes krijgt bovenaan een leuning aan de kop, behalve als daar een unit tegen staat', () => {
    const trap = (extra) => containerPrims([mk('t', { naam: 'Buitentrap' }, 0, -1.4, 5.6, 0, 0, 0, 2.59, { trap: true }), ...extra]).filter((x) => x.k === 'balk' && Math.abs(x.a[0] - x.b[0]) < 1e-6 && Math.abs(x.a[0] - 5.57) < 1e-6 && Math.abs(x.a[1] - x.b[1]) > 1).length;
    expect(trap([])).toBeGreaterThan(0);
    expect(trap([mk('u', { naam: 'Unit' }, 5.6, -2, 11.6, 0.44, 0, 0, 2.59)])).toBe(0);
  });
  it('een wagen neemt de gekozen lak over', () => {
    const el = { naam: 'Leapmotor C10', categorie: 'Units en containers', tekenwijze: 'schaal', eigenschappen: { voertuig: true, variant: 'C10' } };
    const p = containerPrims([mk('w', el, 0, 0, 4.739, 1.9, 0, 0, 1.68, { auto: true }, { branding: { kleur: '#B91C1C' } })]);
    expect(p.some((x) => x.k === 'net' && x.soort === 'lak' && x.kl === '#B91C1C')).toBe(true);
  });
});
