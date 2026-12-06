import { describe, it, expect } from 'vitest';
import { wisselVoertuig } from '../components/maps/voertuigWissel';
import * as geo from '../components/maps/geo';

describe('wisselVoertuig', () => {
  const suv = { id: 'suv', naam: 'Wagen SUV', breedte_m: 4.8, diepte_m: 2 };
  it('een rij houdt haar aantal en krijgt de maat van het nieuwe voertuig', () => {
    const mid = [3, 51];
    const rij = { id: 'r', element_id: 'leap', geometrie: geo.elementVeelhoek(mid, 3 * 4.2, 1.8, 0), parameters: { midden: mid, breedte: 3 * 4.2, diepte: 1.8, rot: 0, aantal: 3 } };
    const p = wisselVoertuig(rij, suv);
    expect(p.element_id).toBe('suv');
    expect(p.parameters.aantal).toBe(3);
    expect(p.parameters.breedte).toBeCloseTo(14.4, 5);
    expect(p.parameters.diepte).toBe(2);
    expect(p.geometrie.type).toBe('Polygon');
  });
  it('wagens langs een lijn: alleen het element wisselt', () => {
    const lijn = { id: 'l', element_id: 'leap', geometrie: { type: 'LineString', coordinates: [[3, 51], [3.001, 51]] }, parameters: {} };
    expect(wisselVoertuig(lijn, suv)).toEqual({ element_id: 'suv' });
  });
});
