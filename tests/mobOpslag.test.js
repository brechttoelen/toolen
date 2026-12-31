import { describe, it, expect } from 'vitest';
import { mobSamenvatting } from '../components/maps/mobOpslag';

const vak = [[[3, 51], [3.001, 51], [3.001, 51.0005], [3, 51.0005], [3, 51]]]; // ± 70 × 55 m

describe('mobOpslag', () => {
  it('bewaart per zone en parking de plaatsen per dag, ook geschat', () => {
    const plan = { instellingen: { mobiliteit: { dagen: [{ id: 'za', naam: 'Zaterdag' }, { id: 'zo', naam: 'Zondag' }], groepen: [{ id: 'z_oranje', naam: 'Oranje' }] } } };
    const items = [
      { id: 'h1', soort: 'rechthoek', geometrie: { type: 'Polygon', coordinates: vak }, velden: { mob: { soort: 'parking', groep: 'z_oranje', plaatsen: 75, dagen: { za: { open: false } } } } },
      { id: 's1', soort: 'vlak', geometrie: { type: 'Polygon', coordinates: [[[3.01, 51], [3.011, 51], [3.011, 51.0005], [3.01, 51.0005], [3.01, 51]]] }, velden: { mob: { soort: 'parking', groep: 'z_oranje' } } },
    ];
    const d = mobSamenvatting({ plan, items, lagenMap: new Map(), elementenMap: new Map() });
    const geschat = d.parkings.s1.dag.zo.plaatsen;
    expect(geschat).toBeGreaterThan(100);
    expect(d.parkings.s1.dag.zo.bron).toBe('geschat');
    expect(d.groepen.z_oranje.dag.zo).toBe(75 + geschat);
    expect(d.groepen.z_oranje.dag.za).toBe(geschat);
    expect(d.parkings.h1.dag.za.dicht).toBe(true);
  });
});
