import { describe, it, expect } from 'vitest';
import { vakStukken, VAK_STANDAARD, vakRichtmaat, parkeerStukken } from '../components/maps/parkeren';

// Rechthoek van b × d meter bij Oostende, rijen langs de lange zijde.
const mLat = 110574; const mLng = 111320 * Math.cos((51.22 * Math.PI) / 180);
const vlak = (b, d) => ({ type: 'Polygon', coordinates: [[[2.9, 51.22], [2.9 + b / mLng, 51.22], [2.9 + b / mLng, 51.22 + d / mLat], [2.9, 51.22 + d / mLat], [2.9, 51.22]]] });
const el = { breedte_m: 4.3, diepte_m: 1.9 };
const item = (b, d, p = {}) => ({ soort: 'element', geometrie: vlak(b, d), parameters: { ...VAK_STANDAARD, ...p } });

describe('parkeervak', () => {
  it('haaks: rij, rijbaan, dubbele rij, rijbaan, rij in 32,5 m diepte', () => {
    // 0,5 + 4,5 + 6 + 10 + 6 + 4,5 + 0,5 = 32 m; 40 m lang = 15 plaatsen van 2,5 m per rij (rijen langs de langste zijde)
    const r = vakStukken(item(40, 32.5), el);
    expect(r.rijen).toBe(4); expect(r.banen).toHaveLength(2); expect(r.wagens).toHaveLength(60);
  });
  it('neus aan neus: de twee rijen van een blok staan tegengesteld', () => {
    const r = vakStukken(item(40, 32.5), el);
    const rots = [...new Set(r.wagens.map((w) => Math.round(w.rot)))].sort((a, b) => a - b);
    expect(rots).toEqual([90, 270]);
  });
  it('schuin 60°: smallere rijbaan, dus een rij meer in dezelfde diepte', () => {
    const r = vakStukken(item(40, 32.5, { hoek: 60, ...vakRichtmaat(60) }), el);
    expect(r.banen).toHaveLength(2); expect(r.rijen).toBe(5); expect(r.wagens.length).toBeGreaterThan(60);
  });
  it('een uitsparing houdt plaatsen vrij', () => {
    const vol = vakStukken(item(40, 32.5), el).wagens.length;
    const gat = [[2.9 + 8 / mLng, 51.22 + 10 / mLat], [2.9 + 16 / mLng, 51.22 + 10 / mLat], [2.9 + 16 / mLng, 51.22 + 22 / mLat], [2.9 + 8 / mLng, 51.22 + 22 / mLat]];
    const met = vakStukken(item(40, 32.5, { gaten: [gat] }), el).wagens.length;
    expect(met).toBeLessThan(vol); expect(met).toBeGreaterThan(vol - 12);
  });
  it('smalle vakken vragen haaks een rijbaan van 7 m', () => { expect(vakRichtmaat(90, 2.25).baan).toBe(7); expect(vakRichtmaat(90, 2.5).baan).toBe(6); });
  it('parkeerStukken geeft de wagens van een vak', () => { expect(parkeerStukken(item(40, 32.5), el)).toHaveLength(60); });
});
