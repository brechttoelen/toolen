import { describe, it, expect } from 'vitest';
import { aantalEigen, eigenPlaats, naSlepen, zonderPlaats } from '@/components/eventkaart/plaats';
const q = () => ({ id: 'a', x: 100, y: 100, ix: 110, iy: 90 }); const k = 0.5;
describe('eigen plaats op de digitale kaart', () => {
  it('zonder eigen plaats blijft het zoals de drukkaart, of komt het op de plek zelf', () => { expect(eigenPlaats(q(), {}, k)).toEqual(q()); expect(eigenPlaats(q(), { iconenPlek: 'plek' }, k)).toEqual({ id: 'a', x: 100, y: 100 }); });
  it('een versleept icoon blijft staan waar het losgelaten is', () => { const bi = naSlepen({}, { id: 'a', punt: [100, 100], oud: [100, 100], icoon: [103, 120] }, k); expect(bi.wijs).toEqual({}); expect(eigenPlaats(q(), bi, k)).toMatchObject({ x: 100, ix: 103, iy: 120 }); });
  it('een versleept bolletje laat het icoon staan, ook een tweede keer', () => { let bi = naSlepen({}, { id: 'a', punt: [98, 104], oud: [100, 100], icoon: [110, 90] }, k); expect(eigenPlaats(q(), bi, k)).toMatchObject({ x: 98, y: 104, ix: 110, iy: 90 }); bi = naSlepen(bi, { id: 'a', punt: [99, 104], oud: [98, 104], icoon: [110, 90] }, k); expect(eigenPlaats(q(), bi, k)).toMatchObject({ x: 99, y: 104, ix: 110, iy: 90 }); });
  it('op het bolletje losgelaten: icoon op de plek, zonder lijntje', () => { const bi = naSlepen({}, { id: 'a', punt: [100, 100], oud: [100, 100], icoon: null }, k); expect(eigenPlaats(q(), bi, k)).toEqual({ id: 'a', x: 100, y: 100 }); });
  it('terugzetten', () => { const bi = naSlepen({}, { id: 'a', punt: [98, 104], oud: [100, 100], icoon: [110, 90] }, k); expect(aantalEigen(bi)).toBe(1); expect(aantalEigen(zonderPlaats(bi, 'a'))).toBe(0); });
});
