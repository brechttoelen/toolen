import { describe, it, expect } from 'vitest';
import { stroomVan } from '../components/maps/stroom';
describe('eigen aansluitingen', () => {
  it('een studio met 4 × 32 A zonder bibliotheek', () => {
    const it0 = { id: 'x', velden: { stroom: { rol: 'verbruiker', aansluitingen: [1, 2, 3, 4].map(() => ({ ampere: 32, fase: '3F' })) } } };
    const s = stroomVan(it0, null);
    expect(s.aansluitingen.length).toBe(4);
    expect(s.eigenLijst).toBe(true);
    expect(s.aansluitingen[2].ampere).toBe(32);
  });
});
