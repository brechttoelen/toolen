import { describe, it, expect } from 'vitest';
import { stroomVan } from '../components/maps/stroom';
describe('eigen aansluitingen', () => {
  it('een studio met 4 × 32 A zonder bibliotheek', () => {
    const it0 = { id: 'x', velden: { stroom: { rol: 'verbruiker', aansluitingen: [1, 2, 3, 4].map(() => ({ ampere: 32, fase: '3F' })) } } };
    const s = stroomVan(it0, null);
    expect(s.aansluitingen.length).toBe(4);
    expect(s.eigenLijst).toBe(true);
    expect(s.aansluitingen[2].ampere).toBe(32);
  });
});

import { berekenStroom, doorlusGroepen } from '../components/maps/stroom';
describe('doorlussen', () => {
  it('12 units naast elkaar: 2 aansluitingen (10 + 2)', () => {
    const el = { id: 'wnc', naam: 'WNC', eigenschappen: { doorlus: { max: 10, afstand: 4 }, aansluitingen: [{ ampere: 16, fase: '1F', kw: 0.2 }] } };
    const items = Array.from({ length: 12 }, (_, n) => ({ id: `u${n}`, element_id: 'wnc', geometrie: { type: 'Point', coordinates: [2.9 + n * 0.000035, 51.2] }, velden: {} }));
    const g = doorlusGroepen(items, new Map([['wnc', el]]));
    expect(new Set([...g.values()].map((x) => x.kop)).size).toBe(2);
    const st = berekenStroom(items, new Map([['wnc', el]]));
    const v = [...st.knopen.values()].filter((k) => k.s.rol === 'verbruiker');
    expect(v.length).toBe(2);
    expect(Math.round(v.reduce((t, k) => t + k.s.kw, 0) * 10) / 10).toBe(2.4);
  });
});

describe('generatorplek', () => {
  it('stelt kVA voor volgens wat eraan hangt', () => {
    const plek = { id: 'p', naam: 'Plek', eigenschappen: { generatorplek: true } };
    const items = [{ id: 'g', element_id: 'p', geometrie: { type: 'Point', coordinates: [3, 51] }, velden: {} },
      { id: 'v', geometrie: { type: 'Point', coordinates: [3.0001, 51] }, velden: { stroom: { rol: 'verbruiker', kw: 60, fase: '3F', voeding: 'g' } } }];
    const st = berekenStroom(items, new Map([['p', plek]]), { gelijktijdigheid: 1 });
    const b = st.knopen.get('g');
    expect(b.s.rol).toBe('bron');
    expect(b.voorstelKva).toBe(100); // 60 kW / 0,8 × 1,25 = 93,75 → 100 kVA
  });
});

describe('power plant', () => {
  it('generator en batterij binnen de plek tellen samen', () => {
    const els = new Map([['p', { id: 'p', naam: 'Plek', eigenschappen: { generatorplek: true } }], ['g', { id: 'g', naam: 'Gen 60', eigenschappen: { kva: 60 } }], ['b', { id: 'b', naam: 'Bat 90', eigenschappen: { kva: 90 } }]]);
    const vak = [[[3, 51], [3.0002, 51], [3.0002, 51.0001], [3, 51.0001], [3, 51]]];
    const items = [{ id: 'plek', element_id: 'p', naam: 'Power plant aankomst', geometrie: { type: 'Polygon', coordinates: vak }, velden: {} },
      { id: 'gen', element_id: 'g', geometrie: { type: 'Point', coordinates: [3.00005, 51.00005] }, velden: {} },
      { id: 'bat', element_id: 'b', geometrie: { type: 'Point', coordinates: [3.00015, 51.00005] }, velden: {} },
      { id: 'v', geometrie: { type: 'Point', coordinates: [3.001, 51] }, velden: { stroom: { rol: 'verbruiker', kw: 40, voeding: 'gen' } } }];
    const st = berekenStroom(items, els, { gelijktijdigheid: 1 });
    const p = st.knopen.get('plek');
    expect(p.s.kva).toBe(150);
    expect(st.knopen.has('gen')).toBe(false);
    expect(p.kinderen.map((k) => k.id)).toEqual(['v']);
  });
});

describe('eigen generator', () => {
  it('lichtmast is een verbruiker die niet aangesloten moet worden', () => {
    const el = { id: 'l', naam: 'Lichtmast met generator', eigenschappen: { kva: 3.7, eigen_generator: true } };
    const st = berekenStroom([{ id: 'm', element_id: 'l', geometrie: { type: 'Point', coordinates: [3, 51] }, velden: {} }], new Map([['l', el]]));
    const k = st.knopen.get('m');
    expect(k.s.rol).toBe('verbruiker');
    expect(k.autonoom).toBe(true);
    expect(k.los).toBeFalsy();
    expect(st.bronnen.length).toBe(0);
  });
});
