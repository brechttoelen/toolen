import { describe, it, expect } from 'vitest';
import { samenvoegen } from '../components/maps/mobiliteit';

describe('doelgroepen samenvoegen', () => {
  const rijen = [{ naam: 'Publiek', plaatsen: 5866, n: 27, verwacht: 5000 }, { naam: 'VIP', plaatsen: 1738, n: 6 }, { naam: 'Press', plaatsen: 147, n: 1 }];
  it('telt de leden op en zet ze in de groep', () => {
    const u = samenvoegen(rijen, [{ id: 'g', naam: 'Bezoekers', leden: ['publiek', 'VIP'] }]);
    expect(u.map((x) => x.naam)).toEqual(['Bezoekers', 'Press']);
    expect(u[0]).toMatchObject({ plaatsen: 7604, n: 33, verwacht: 5000 });
    expect(u[0].leden.map((x) => x.naam)).toEqual(['Publiek', 'VIP']);
  });
  it('zonder samenvoeging of met onbekende leden: lijst blijft', () => {
    expect(samenvoegen(rijen).map((x) => x.naam)).toEqual(['Publiek', 'VIP', 'Press']);
    expect(samenvoegen(rijen, [{ naam: 'X', leden: ['Niemand'] }]).length).toBe(3);
  });
});
