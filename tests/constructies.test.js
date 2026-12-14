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

import { constructiesVan as cv2 } from '../components/maps/constructies';
import { describe as d2, it as t2, expect as e2 } from 'vitest';
d2('containeropstelling als één constructie', () => {
  t2('drie units in één groep geven één rij', () => {
    const el = { id: 'e', naam: 'Zeecontainer 40 ft', categorie: 'Units en containers', tekenwijze: 'schaal', breedte_m: 12.19, diepte_m: 2.44 };
    const em = new Map([['e', el]]);
    const items = ['a', 'b', 'c'].map((id, k) => ({ id, element_id: 'e', groep_id: 'g', parameters: { midden: [3, 51] }, velden: { verdieping: k ? 1 : 0 }, created_at: `2026-01-0${k + 1}` }));
    e2(cv2(items, em).length).toBe(1);
  });
});
