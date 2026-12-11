import { describe, it, expect } from 'vitest';
import { materiaalRegels } from '../components/fiche/materiaal';
import { alleMomenten, momentSleutel, regelsVoor } from '../components/fiche/itemPlanning';

const punt = (id) => ({ id, laag_id: 'l', geometrie: { type: 'Point', coordinates: [3, 51] }, element_id: 'rp', velden: { herkomst: 'D-plates' } });
const items = [punt('a'), punt('b'), punt('c')];
const elementenMap = new Map([['rp', { id: 'rp', naam: 'Rijplaat' }]]);
const herkomst = (i) => i.velden.herkomst;
const plan = { wedstrijd_van: '2027-01-30', wedstrijd_tot: '2027-01-31', instellingen: { leverpunten: [] } };

describe('bestellijst zonder leverpunt maar ingepland', () => {
  it('per levermoment een regel met de dag uit de planning', () => {
    const leveringen = [
      { id: 'L1', soort: 'levering', anker: 'start', dag: -3, uur_van: '08:00:00', naam: 'Rijplaten zone A', item_ids: ['a', 'b'] },
      { id: 'O1', soort: 'ophaling', anker: 'einde', dag: 2, uur_van: null, naam: 'Rijplaten zone A', item_ids: ['a', 'b'] },
    ];
    const r = materiaalRegels({ plan, leverancier: 'D-plates', items, elementenMap, herkomst, leveringen });
    const gepland = r.find((x) => x.gepland);
    expect(gepland).toMatchObject({ aantal: 2, moment: 'Rijplaten zone A' });
    expect(gepland.dag).toMatch(/^2027-01-2/); expect(gepland.ophaal).toMatch(/^2027-02-0/);
    expect(r.filter((x) => !x.gepland && !x.lp).map((x) => x.aantal)).toEqual([1]);
  });
});

describe('planning overnemen', () => {
  const d = {
    plan, taken: [{ id: 't1', titel: 'Plaatsen tribune', relatie: null }], dagen: [{ id: 'd1', taak_id: 't1', anker: 'start', dag: -1, uur_van: '07:00' }],
    koppelingen: [{ taak_id: 't1', item_id: 'a' }], leveringen: [{ id: 'L1', soort: 'levering', anker: 'start', dag: -3, site_leverancier_id: 's', item_ids: ['a'] }],
    levNaam: new Map([['s', 'D-plates']]),
  };
  it('alle momenten met een sleutel, en de momenten van een item passen erop', () => {
    const m = alleMomenten(d);
    expect(m.map((x) => x.sleutel)).toEqual(['lev:L1', 'taak:t1:d1']);
    expect(m[0].titel).toBe('Levering D-plates');
    expect(regelsVoor(d, [items[0]]).map(momentSleutel).sort()).toEqual(['lev:L1', 'taak:t1:d1']);
  });
});
