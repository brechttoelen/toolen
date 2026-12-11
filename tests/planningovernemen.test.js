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

import { rittenUitPlanning } from '../components/fiche/materiaal';
describe('dossier: ritten op de plek uit de planning', () => {
  it('een rit per levering zonder leverpunt, met de ophaling van dezelfde plekken', () => {
    const p = { ...plan, instellingen: { leverpunten: [{ id: 'x', nr: 3, punt: [0, 0], levering_id: 'BEZET' }] } };
    const leveringen = [
      { id: 'L1', soort: 'levering', anker: 'start', dag: -3, uur_van: '08:00:00', naam: 'Zone A', item_ids: ['a', 'b'] },
      { id: 'O1', soort: 'ophaling', anker: 'einde', dag: 2, uur_van: '07:00:00', item_ids: ['a', 'b'] },
      { id: 'BEZET', soort: 'levering', anker: 'start', dag: -1, item_ids: ['c'] },
    ];
    const r = rittenUitPlanning({ plan: p, leveringen, items, leverancier: 'D-plates' });
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ nr: 4, naam: 'Zone A', opPlek: true, uur: '08:00', ophaal_uur: '07:00', items: ['a', 'b'], levering_id: 'L1', ophaling_id: 'O1' });
    expect(r[0].dag).toMatch(/^2027-01-2/);
    expect(r[0].punt).toEqual([3, 51]);
  });
});
