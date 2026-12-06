import { describe, it, expect } from 'vitest';
import { stellingAfgeleid, boogZ } from '../components/maps/stellingbouw';
import { stellingStuklijst } from '../components/maps/stelling/scene';

const podium = (dak) => {
  const vakken = {};
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) vakken[`${i},${j}`] = { soort: 'vloer', h: 1, portaal: 3 };
  return { vakken, dak, doeken: [{ id: 'd', soort: 'dak', randen: [], vakken: Object.keys(vakken) }] };
};

describe('gebogen dak', () => {
  it('boog: uiteinden op de rand, top op rand + pijl', () => {
    expect(boogZ(4, 0.8, 8.29, 0)).toBeCloseTo(4, 3);
    expect(boogZ(4, 0.8, 8.29, 1)).toBeCloseTo(4, 3);
    expect(boogZ(4, 0.8, 8.29, 0.5)).toBeCloseTo(4.8, 3);
  });
  it('staanders enkel aan de uiteinden, bogen en gordingen in de stuklijst', () => {
    const af = stellingAfgeleid(podium({ vorm: 'boog', as: 'x', pijl: 0.8 }));
    expect([...af.portaal.knopen.values()].length).toBe(8);
    const sl = Object.fromEntries(stellingStuklijst(podium({ vorm: 'boog', as: 'x', pijl: 0.8 })).map((r) => [r.naam, r.aantal]));
    expect(sl['Boogligger 8,29 m (gebogen dak, pijl 0,8 m)']).toBe(4);
    expect(sl['Staander 3 m (portaal)']).toBe(8);
    expect(Object.keys(sl).some((k) => k.startsWith('Dakzeil gebogen'))).toBe(true);
  });
  it('plat dak blijft zoals vroeger', () => {
    expect([...stellingAfgeleid(podium(undefined)).portaal.knopen.values()].length).toBe(14);
  });
});

describe('aanbouwtrap', () => {
  it('smalle trap aan een rand: module, opening in de leuning, stuklijst', () => {
    const st = { ...podium(undefined), trappen: [{ id: 't', rand: '0,2,1', breed: 1.04, pos: 'begin' }] };
    const af = stellingAfgeleid(st);
    expect(af.trappen).toHaveLength(1);
    expect(af.trappen[0].module.k).toBe('1.57x1.00');
    expect(af.randen.find((r) => r.s === '0,2,1').trapGat).toBeTruthy();
    const sl = Object.fromEntries(stellingStuklijst(st).map((r) => [r.naam, r.aantal]));
    expect(sl['TRAPB 1,57 × 1 m (metaal, 1,04 m breed)']).toBe(1);
  });
});

describe('zeil tot het dak', () => {
  it('zij- en achterwand in de stuklijst, opening aan de trap', () => {
    const st = { ...podium({ vorm: 'boog', as: 'x', pijl: 0.8 }), trappen: [{ id: 't', rand: '0,2,1', breed: 1.04, pos: 'begin' }] };
    st.doeken = [...st.doeken, { id: 'w', soort: 'wand', openH: 2.5, randen: ['0,0,2', '0,2,1', '1,2,1'] }];
    const namen = stellingStuklijst(st).map((r) => r.naam);
    expect(namen.some((n) => n.startsWith('Zeil zijwand'))).toBe(true);
    expect(namen.some((n) => n.includes('opening 1,04 × 2,5 m'))).toBe(true);
  });
});
