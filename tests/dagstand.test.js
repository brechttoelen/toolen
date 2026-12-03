import { describe, it, expect } from 'vitest';
import { dagInhoud, levensVan, staatOp, maakDagNr, dagOpties, standaardDag } from '../components/fiche/dagStand';

const plan = { id: 'p', wedstrijd_van: '2026-12-19', wedstrijd_tot: '2026-12-19' };
const f = {
  plan,
  items: [
    { id: 'g1', element_id: 'gen', laag_id: 'stroom' }, { id: 'g2', element_id: 'gen', laag_id: 'stroom' }, { id: 'k1', element_id: 'kast', laag_id: 'stroom' },
    { id: 'wc', element_id: 'toilet', laag_id: 'sanitair' }, { id: 'binnen', element_id: 'gen', laag_id: 'stroom', velden: { binnen: { host: 'x' } } },
  ],
  lagen: [{ id: 'stroom', naam: 'Elektriciteit' }, { id: 'sanitair', naam: 'Toiletten' }],
  elementen: [{ id: 'gen', naam: 'Generator 45 kVA' }, { id: 'kast', naam: 'Verdeelkast' }, { id: 'toilet', naam: 'Toiletcabine' }],
  d: {
    personen: [{ id: 'lucas', naam: 'Lucas' }], leveranciers: [{ id: 'inter', naam: 'Intermetal' }], site_leveranciers: [{ id: 'sl1', leverancier_id: 'inter' }],
    taken: [
      { id: 't1', titel: 'Uitrijden generatoren', soort: 'Opbouw' },
      { id: 't2', titel: 'Afspuiten Portix', wie_persoon_id: 'lucas' },
      { id: 't3', titel: 'Plaatsen VIP tent', waar_tekst: 'VIP', wie_tekst: 'Panama' },
      { id: 't4', titel: 'Voorbereiding', voorbereiding: true },
    ],
    taak_dagen: [
      { id: 'd1', taak_id: 't1', anker: 'start', dag: -5, status: 'open', uur_van: '08:00:00' },
      { id: 'd2', taak_id: 't2', anker: 'start', dag: -5, status: 'klaar' },
      { id: 'd3', taak_id: 't3', anker: 'start', dag: -5, status: 'open' },
      { id: 'd4', taak_id: 't1', anker: 'start', dag: -4, status: 'open' },
    ],
    taak_koppelingen: [{ taak_id: 't1', laag_id: 'stroom' }],
    leveringen: [{ id: 'l1', site_leverancier_id: 'sl1', soort: 'levering', anker: 'start', dag: -5, item_ids: ['wc'] }],
  },
};

describe('dagstand', () => {
  it('taken en leveringen van één dag, per plaats, met aantallen', () => {
    const { regels, plaatsen } = dagInhoud(f, 'start:-5');
    expect(regels).toHaveLength(4);
    const gen = regels.find((r) => r.titel === 'Uitrijden generatoren');
    expect(gen.niveau).toBe('items');
    expect(gen.plaats).toBe('Elektriciteit');
    expect(gen.wat).toEqual([{ naam: 'Generator 45 kVA', n: 2 }, { naam: 'Verdeelkast', n: 1 }]);
    expect(gen.uur_van).toBe('08:00');
    expect(regels.find((r) => r.titel === 'Plaatsen VIP tent')).toMatchObject({ niveau: 'plaats', plaats: 'VIP', wie: ['Panama'] });
    expect(regels.find((r) => r.titel === 'Afspuiten Portix')).toMatchObject({ niveau: 'niets', plaats: null, wie: ['Lucas'], status: 'klaar' });
    expect(regels.find((r) => r.soort === 'levering')).toMatchObject({ titel: 'Levering Intermetal', plaats: 'Toiletten', niveau: 'items' });
    expect(plaatsen.map((p) => p.naam)).toEqual(['Elektriciteit', 'Toiletten', 'VIP', 'Algemeen']);
  });
  it('een levering bij een taak van dezelfde dag staat bij die taak', () => {
    const g = { ...f, d: { ...f.d, leveringen: [{ ...f.d.leveringen[0], taak_id: 't1' }] } };
    const { regels } = dagInhoud(g, 'start:-5');
    expect(regels).toHaveLength(3);
    expect(regels.find((r) => r.taak?.id === 't1').met).toEqual(['levering Intermetal']);
  });
  it('wat er staat en wanneer', () => {
    const nr = maakDagNr(plan);
    const planning = { taken: f.d.taken, dagen: f.d.taak_dagen, koppelingen: f.d.taak_koppelingen, leveringen: f.d.leveringen };
    const lv = levensVan(planning, f.items, nr);
    expect(staatOp(lv.get('wc'), nr('start', -6))).toBe(false);
    expect(staatOp(lv.get('wc'), nr('start', -5))).toBe(true);
    expect(lv.get('g1').bouw.has(nr('start', -4))).toBe(true);
    const opties = dagOpties(planning, plan, lv, nr);
    expect(opties[0]).toMatchObject({ k: 'start:-5', fase: 'opbouw' });
    expect(standaardDag(opties, new Date('2026-12-15T09:00:00'))).toBe('start:-4');
    expect(standaardDag(opties, new Date('2026-12-01T09:00:00'))).toBe('start:-5');
    expect(standaardDag(opties, new Date('2027-01-10T09:00:00'))).toBe(opties[opties.length - 1].k);
  });
});
