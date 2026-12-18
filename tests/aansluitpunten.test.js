import { describe, it, expect } from 'vitest';
import { aansluitPunten, kabelEinde, kabelOpPunten } from '../components/maps/aansluitpunten';

const kast = { id: 'k', geometrie: { type: 'Polygon', coordinates: [[[0, 0], [0, 0], [0, 0], [0, 0]]] }, parameters: { midden: [3, 51], breedte: 1, diepte: 0.6, rot: 0 } };
const sKast = { rol: 'kast', ingang: 'CEE 125A', uitgangen: [{ type: 'CEE 63A', aantal: 2 }, { type: 'CEE 16A mono', aantal: 12 }, { type: 'CEE 32A 3F', aantal: 4 }] };

describe('aansluitpunten', () => {
  it('ingang boven, uitgangen onder, één punt per soort van mono naar zwaar', () => {
    const p = aansluitPunten(kast, null, sKast);
    const uit = p.filter((x) => x.soort === 'uit');
    expect(uit.map((x) => x.type)).toEqual(['CEE 16A mono', 'CEE 32A 3F', 'CEE 63A']);
    expect(uit[0].aantal).toBe(12);
    const inn = p.find((x) => x.soort === 'in');
    expect(inn.pos[1]).toBeGreaterThan(51);
    expect(uit[0].pos[1]).toBeLessThan(51);
    expect(uit[0].pos[0]).toBeLessThan(uit[2].pos[0]);
  });
  it('draait mee', () => {
    const p = aansluitPunten({ ...kast, parameters: { ...kast.parameters, rot: 180 } }, null, sKast);
    expect(p.find((x) => x.soort === 'in').pos[1]).toBeLessThan(51);
  });
  it('een kabel vertrekt aan de uitgang van zijn type en komt toe aan de ingang', () => {
    const k32 = { velden: { stroom: { rol: 'kabel', kabeltype: '5G6 (32A)' } } };
    const p = aansluitPunten(kast, null, sKast);
    expect(kabelEinde(kast, null, sKast, k32, 'van', [3, 50.9])).toEqual(p.find((x) => x.type === 'CEE 32A 3F').pos);
    expect(kabelEinde(kast, null, sKast, k32, 'naar', [3, 50.9])).toEqual(p.find((x) => x.soort === 'in').pos);
  });
  it('kabelOpPunten zet beide uiteinden; een verbruiker krijgt een punt op de rand', () => {
    const tent = { id: 't', geometrie: { type: 'Polygon', coordinates: [[[3.001, 51.001], [3.002, 51.001], [3.002, 51.002], [3.001, 51.002], [3.001, 51.001]]] } };
    const kabel = { velden: { stroom: { rol: 'kabel', van: 'k', naar: 't#0', kabeltype: '5G16 (63A)' } }, geometrie: { type: 'LineString', coordinates: [[3, 51], [3.0005, 51.0015], [3.0015, 51.0015]] } };
    const zoek = (id) => (id === 'k' ? { item: kast, el: null, s: sKast } : id === 't' ? { item: tent, el: null, s: { rol: 'verbruiker' } } : null);
    const g = kabelOpPunten(kabel, zoek);
    expect(g.coordinates[0]).toEqual(aansluitPunten(kast, null, sKast).find((x) => x.type === 'CEE 63A').pos);
    expect(g.coordinates[2][0]).toBeCloseTo(3.001, 6);
    expect(g.coordinates[1]).toEqual([3.0005, 51.0015]);
  });
});
