// Vlonders op echte breedte: rijen tellen mee, aansluitende stukken worden één geheel.
import { describe, it, expect } from 'vitest';
import { padVan, padDelen, vlonders } from '@/components/eventkaart/hout';
import { opp, kaderVan } from '@/components/eventkaart/meetkunde';
const el = { breedte_m: 5, diepte_m: 0.5, eigenschappen: { module: true } }; const it_ = (p) => ({ soort: 'element', parameters: p });
const vloer = (V) => V.map((v) => v.reduce((t, r) => t + opp(r), 0)).reduce((a, b) => a + Math.abs(b), 0);
describe('vlonders', () => {
  it('breedte uit het plan', () => { expect(padVan(it_({ leg: 'dwars', rijen: 3 }), el)).toEqual({ breed: 15, sporen: 0, dwars: true }); expect(padVan(it_({}), el).breed).toBe(5); expect(padVan(it_({ leg: 'lang', rijen: 2 }), el)).toMatchObject({ breed: 1, dwars: false }); expect(padVan(it_({}), { eigenschappen: {} })).toBeNull(); });
  it('een recht pad heeft rechte uiteinden en de juiste oppervlakte', () => { const p = padDelen([[0, 0], [20, 0]], { breed: 5, sporen: 0, dwars: true }); expect(Math.abs(opp(p.ringen[0]))).toBeCloseTo(100, 0); expect(kaderVan(p.ringen)[2]).toBeCloseTo(20, 1); expect(p.delen).toHaveLength(1); });
  it('sluit aan tot één vlonder, ook met een kleine kier', () => { const a = padDelen([[0, 0], [20, 0]], { breed: 5, sporen: 0, dwars: true }); const b = padDelen([[22.7, -2.5], [22.7, 20]], { breed: 5, sporen: 0, dwars: true }); const v = vlonders([...a.ringen, ...b.ringen], [...a.delen, ...b.delen]); expect(v.vloeren).toHaveLength(1); expect(vloer(v.vloeren)).toBeGreaterThan(205); expect(v.vormen.filter((x) => x.klip)).toHaveLength(3); expect(v.vormen.at(-1).lijn).toBeTruthy(); });
  it('sporen zijn twee stroken', () => { expect(padDelen([[0, 0], [10, 0]], { breed: 3, sporen: 1, dwars: false }).ringen).toHaveLength(2); });
  it('maakt één vloer van twee soorten en toont zachte planken, of geen', () => { const r = (x) => [[x, 0], [x + 10, 0], [x + 10, 6], [x, 6]]; const d = [{ ring: r(0), hoek: 0 }, { ring: r(11.2), hoek: Math.PI / 2 }]; const v = vlonders([r(0), r(11.2)], d); expect(v.vloeren).toHaveLength(1); expect(v.vormen.filter((x) => x.lijn)).toHaveLength(1); expect(vlonders([r(0), r(11.2)], d, { nerf: 0 }).vormen).toHaveLength(1); });
});
