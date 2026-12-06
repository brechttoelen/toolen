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
