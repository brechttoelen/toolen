import { describe, it, expect } from 'vitest';
import * as M from '../components/fiche/stroomOverzicht';

const { stroomOverzicht, voorPartij } = M as any;

const punt = (id: string, c: number[]) => ({ id, plan_id: 'p', soort: 'punt', naam: null as any, element_id: null as any, geometrie: { type: 'Point', coordinates: c }, velden: {} as any });
describe('stroomOverzicht', () => {
  const plan = { id: 'p', naam: 'Test', wedstrijd_van: '2027-01-29', wedstrijd_tot: '2027-01-31', instellingen: {} };
  const gen = { ...punt('gen', [2.9, 51.2]), naam: 'Generator A', velden: { stroom: { rol: 'bron', kva: 60 } } };
  const v1 = { ...punt('v1', [2.9001, 51.2]), naam: 'Scherm', velden: { stroom: { rol: 'verbruiker', ampere: 32, fase: '3F', voeding: 'gen', partij: 'lev2' } } };
  const v2 = { ...punt('v2', [2.9002, 51.2]), naam: 'Kraam', velden: { stroom: { rol: 'verbruiker', stroompunt: 'sp1', partij: 'eigen' } } };
  const los = { ...punt('v3', [2.9003, 51.2]), naam: 'Los', velden: { stroom: { rol: 'verbruiker' } } };
  const ov = stroomOverzicht({
    plan, items: [gen, v1, v2, los], elementenMap: new Map(), vast: [],
    stroompunten: [{ id: 'sp1', code: 'A', naam: 'PP', soort: 'opwekking', item_id: 'gen', vast_id: null, volgorde: 1, leverancier_id: 'lev1', draaitijd: [{ id: 'a', anker: 'start', dag: 0, van: '08:00', tot: '18:00' }], verbruikers: [], materiaal: [{ id: 'm', naam: 'Kabel', aantal: 2, waarvoor: 'reserve' }] }],
    leveranciers: [{ id: 'lev1', naam: 'Motor' }, { id: 'lev2', naam: 'Schermen' }],
  });
  it('hangt verbruikers aan het stroompunt van hun bron of hun eigen keuze', () => {
    expect(ov.kaartV.filter((v: any) => v.punt === 'sp1').map((v: any) => v.id).sort()).toEqual(['v1', 'v2']);
    expect(ov.kaartV.find((v: any) => v.id === 'v3').punt).toBeNull();
  });
  it('bouwt het blad van een stroompunt', () => {
    const [p] = ov.volledig();
    expect(p.code).toBe('A');
    expect(p.verbruikers.map((v: any) => [v.nr, v.naam, v.wie])).toEqual([[1, 'Kraam', 'Organisator'], [2, 'Scherm', 'Schermen']]);
    expect(p.materiaal).toEqual([{ naam: 'Kabel (reserve)', kaal: 'Kabel', waar: 'reserve', functie: '', aantal: '2' }]);
    expect(p.rijen.find(([l]: any) => l === 'Leverancier')[1]).toBe('Motor');
    expect(p.itemIds).toContain('gen');
  });
  it('geeft een partij enkel wat zij aansluit', () => {
    const [p] = ov.volledig();
    expect(voorPartij(p, 'lev1')).toBe(p);
    expect(voorPartij(p, 'lev2').verbruikers.map((v: any) => v.naam)).toEqual(['Scherm']);
    expect(voorPartij(p, 'lev9')).toBeNull();
  });
});
