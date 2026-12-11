import { describe, it, expect } from 'vitest';
import { openStappen, groepeer } from '../components/maps/PlanningWerkplek';

const plan = { id: 'p', instellingen: {} };
const d = { plan, taken: [], dagen: [], koppelingen: [], fout: false, levNaam: new Map([['s1', 'Stad Oostende']]), slLev: new Map([['s1', 'l1']]),
  leveringen: [{ id: 'L1', soort: 'levering', item_ids: ['a'], anker: 'start', dag: -2, site_leverancier_id: 's1' }] };
const el = new Map([['e1', { id: 'e1', naam: 'Nadarhek', leverancier: 'Stad Oostende' }], ['e2', { id: 'e2', naam: 'Tent' }]]);
const items = [
  { id: 'a', element_id: 'e1' }, { id: 'b', element_id: 'e1' }, { id: 'c', element_id: 'e2' },
  { id: 'v', element_id: 'e1', verborgen: true }, { id: 'vorm', soort: 'vlak' },
];

describe('werkplek Planning', () => {
  it('telt per item welke stappen ontbreken', () => {
    const r = openStappen(d, items, el);
    expect(r.map((x) => x.it.id).sort()).toEqual(['a', 'b', 'c']);
    expect(r.find((x) => x.it.id === 'a').open).toEqual(['plaatsen', 'weghalen', 'ophaling']);
    expect(r.find((x) => x.it.id === 'b').open).toEqual(['levering', 'plaatsen', 'weghalen', 'ophaling']);
    expect(r.find((x) => x.it.id === 'c').lev).toBe('Zonder leverancier');
  });
  it('groepeert per leverancier, Zonder leverancier onderaan, en filtert op stap', () => {
    const r = openStappen(d, items, el);
    const g = groepeer(r, 'alles');
    expect(g.map((x) => x.lev)).toEqual(['Stad Oostende', 'Zonder leverancier']);
    expect(g[0].n).toBe(2);
    expect(groepeer(r, 'levering').find((x) => x.lev === 'Stad Oostende').n).toBe(1);
  });
});
