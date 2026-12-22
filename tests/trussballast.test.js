import { describe, it, expect } from 'vitest';
import { rasterStukken, rasterMaten, rasterDoeken, blokStandaard, ballastHoogte, vormPortaal } from '../components/maps/trussraster';
import { trussTelling } from '../components/maps/trussbouw';

describe('Betonblokken onder truss', () => {
  it('standaardmaat volgt uit het gewicht', () => {
    expect(blokStandaard(650)).toEqual({ kg: 650, l: 0.65, b: 0.65, h: 0.6 });
    expect(blokStandaard(450).h).toBe(0.5);
  });
  it('tilt de truss op met de hoogte van het blok en hangt het blok aan de poot', () => {
    const R = vormPortaal(2, 3);
    const R2 = { ...R, ballast: { 'z,0,0,0': blokStandaard(650), 'z,1,0,0': blokStandaard(650) } };
    expect(ballastHoogte(R2)).toBe(0.6);
    expect(rasterMaten(R2).Z[0] - rasterMaten(R).Z[0]).toBeCloseTo(0.6);
    const st = rasterStukken(R2);
    const poten = st.filter((s) => s.lijn.startsWith('z,') && s.id.endsWith('_0'));
    expect(poten.every((s) => s.blok?.kg === 650)).toBe(true);
    const t = trussTelling(st.map((s, i) => ({ ...s, i })));
    expect(t.blokken).toEqual({ 650: 2 }); expect(t.ballast).toBe(1300);
  });
  it('een blok op een poot die niet meer bestaat telt niet', () => {
    expect(ballastHoogte({ ...vormPortaal(2, 3), ballast: { 'z,5,0,0': blokStandaard(450) } })).toBe(0);
  });
  it('een doek tot de vloer stopt op de blokken', () => {
    const R = { ...vormPortaal(2, 3), ballast: { 'z,0,0,0': blokStandaard(450), 'z,1,0,0': blokStandaard(450) } };
    const [d] = rasterDoeken(R, [{ id: 'd', wijze: 'in', vak: { as: 'x', vast: 0, i0: 0, i1: 1, k: 1 } }]);
    expect(d.z0).toBeCloseTo(-0.145 + 0.5);
  });
});
