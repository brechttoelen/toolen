import { describe, it, expect } from 'vitest';
import { constructiesVan, constructieSoort, constructieLeverancier } from '../components/maps/constructies';

describe('constructies voor de deellink', () => {
  const truss = { id: 't', element_id: 'tr', naam: 'Truss inkom', geometrie: { type: 'LineString', coordinates: [[4, 51], [4.0001, 51]] }, velden: { truss: { stukken: [{ id: 'a', L: 3, p: [0, 0], z: 0, r: 0, op: true }] } } };
  const leeg = { id: 'x', element_id: 'tr', geometrie: { type: 'LineString', coordinates: [[4, 51], [4.0001, 51]] }, velden: {} };
  const hek = { id: 'h', element_id: 'hek', geometrie: { type: 'LineString', coordinates: [[4, 51], [4.0001, 51]] } };
  const em = new Map([['tr', { id: 'tr', naam: 'Truss H30V (alu)', categorie: 'Truss', leverancier: 'Trussverhuur' }], ['hek', { id: 'hek', naam: 'Nadar', categorie: 'Hekken' }]]);
  it('herkent een gebouwde truss en geeft de leverancier van het element', () => {
    expect(constructieSoort(truss, em.get('tr'))).toBe('truss');
    expect(constructieSoort(leeg, em.get('tr'))).toBe(null);
    expect(constructieSoort(hek, em.get('hek'))).toBe(null);
    const l = constructiesVan([truss, leeg, hek], em);
    expect(l).toHaveLength(1); expect(l[0]).toMatchObject({ soort: 'truss', leverancier: 'Trussverhuur', naam: 'Truss inkom' });
  });
  it('herkomst op het item gaat voor, anders de categorie uit de planinstellingen', () => {
    expect(constructieLeverancier({ velden: { herkomst: 'Ander' } }, em.get('tr'))).toBe('Ander');
    expect(constructieLeverancier({}, { categorie: 'Truss' }, { instellingen: { leveranciers: { Truss: 'Uit plan' } } })).toBe('Uit plan');
  });
});
