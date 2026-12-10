import { describe, it, expect } from 'vitest';
import { mobSoort, mobKeuzeItems, heeftMobKeuze, mobBerekening } from '../components/maps/mobiliteit';

const vlak = (id, lng, mob) => ({ id, laag_id: 'l', geometrie: { type: 'Polygon', coordinates: [[[lng, 51.2], [lng + 0.001, 51.2], [lng + 0.001, 51.2006], [lng, 51.2006], [lng, 51.2]]] }, velden: { mob } });
const lijn = (id, lng, velden) => ({ id, laag_id: 'l', geometrie: { type: 'LineString', coordinates: [[lng, 51.2], [lng + 0.002, 51.201]] }, velden });
const items = [
  vlak('pA', 2.90, { soort: 'parking', naam: 'Cearena', groep: 'roze', plaatsen: 420 }),
  vlak('pB', 2.95, { soort: 'parking', naam: 'Nieuwe Koers', groep: 'geel', plaatsen: 1000 }),
  lijn('rA', 2.90, { mob: { soort: 'aanrijroute', groep: 'roze' } }),
  lijn('rB', 2.95, { mob: { soort: 'aanrijroute', groep: 'geel' } }),
  lijn('rVrij', 2.97, { mob: { soort: 'aanrijroute' } }),
  lijn('sA', 2.90, { mob: { soort: 'shuttle', groep: 'roze' } }),
  lijn('om', 2.93, { verkeer: { soort: 'omleiding' } }),
  { id: 'hek', laag_id: 'l', geometrie: { type: 'LineString', coordinates: [[2.99, 51.3], [2.991, 51.3]] }, velden: {} },
];
const plan = { instellingen: { mobiliteit: { groepen: [{ id: 'roze', naam: 'Roze', kleur: '#DB2777' }, { id: 'geel', naam: 'Geel', kleur: '#EAB308' }] } } };
const r = mobBerekening({ plan, items, lagenMap: new Map([['l', { id: 'l', naam: 'Laag' }]]), elementenMap: new Map() });

describe('keuze van zones en parkings in de deellink Mobiliteit', () => {
  it('kent de soort van een item', () => {
    expect(mobSoort(items[0])).toBe('parking'); expect(mobSoort(items[2])).toBe('route'); expect(mobSoort(items[5])).toBe('shuttle'); expect(mobSoort(items[6])).toBe('verkeer'); expect(mobSoort(items[7])).toBeNull();
    expect(mobSoort(lijn('x', 1, { mob: { soort: 'looproute', wijze: 'fiets' } }))).toBe('fiets');
    expect(mobSoort({ id: 'i', velden: { mob: { soort: 'ingang' } } })).toBe('ingang');
  });
  it('zonder keuze wordt alles meegestuurd', () => {
    expect(heeftMobKeuze(null)).toBe(false); expect(heeftMobKeuze({ zones: [] })).toBe(false);
    expect(mobKeuzeItems(r, { zones: [], parkings: [] })).toBeNull();
  });
  it('een zone: haar parking, route en shuttle, routes zonder zone en omleidingen; niets van een andere zone', () => {
    const ids = new Set(mobKeuzeItems(r, { zones: ['roze'] }));
    for (const id of ['pA', 'rA', 'sA', 'rVrij', 'om']) expect(ids.has(id), id).toBe(true);
    for (const id of ['pB', 'rB', 'hek']) expect(ids.has(id), id).toBe(false);
  });
  it('soorten die uit staan vallen weg, parkings blijven', () => {
    const ids = new Set(mobKeuzeItems(r, { zones: ['roze'], soorten: { route: false, verkeer: false } }));
    expect(ids.has('pA')).toBe(true); expect(ids.has('sA')).toBe(true);
    for (const id of ['rA', 'rVrij', 'om']) expect(ids.has(id), id).toBe(false);
  });
  it('één parking uit een andere zone', () => {
    const ids = new Set(mobKeuzeItems(r, { parkings: ['pB'] }));
    expect(ids.has('pB')).toBe(true); expect(ids.has('pA')).toBe(false);
  });
});
