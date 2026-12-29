import { describe, it, expect } from 'vitest';
import { brugBouw, raakBrug, steekErbij, steekNaar, steekWeg, teken3d, zonderIcoon } from '@/components/eventkaart/brugbouw';
import { maakScene } from '@/components/eventkaart/scene';
import { bladProjectie } from '@/components/eventkaart/projectie';
import { bladVan, iconenKaart } from '@/components/eventkaart/motor';
import { metStandaard, nieuweRegel } from '@/components/eventkaart/instellingen';

const M = [111320 * Math.cos((51.22 * Math.PI) / 180), 111320]; const ll = ([x, y]) => [2.9 + x / M[0], 51.22 + y / M[1]]; const k = 0.5; const mm = ([a, b]) => [(a - 2.9) * M[0] * k + 50, 50 - (b - 51.22) * M[1] * k];
const rij = (f) => { const v = {}; for (let i = 0; i < 12; i++) for (const j of [0, 1]) v[`${i},${j}`] = f(i); return v; };
const renners = rij((i) => (i < 4 ? { soort: 'helling', r: 0, laag: i * 0.85, h: (i + 1) * 0.85 } : i > 7 ? { soort: 'helling', r: 2, laag: (11 - i) * 0.85, h: (12 - i) * 0.85 } : { soort: 'vloer', h: 3.4, ...(i === 5 || i === 6 ? { doorgang: true, vrijF: 'voetgangers' } : {}) }));
const brug = { id: 'b1', naam: 'Rennersbrug', geometrie: { type: 'LineString', coordinates: [ll([0, 0]), ll([4, 0])] }, velden: { stelling: { vakken: renners } }, parameters: {} };
const lijn = [[20, 49], [90, 49]]; const maak = (o) => brugBouw(brug, mm, [lijn], { k, ...o });

describe('bruggen uit de stelling', () => {
  it('volgt het parcours, met de doorsteek waar de doorgang zit', () => { const b = maak(); expect(b.steken).toHaveLength(1); expect(Math.abs(b.steken[0].m)).toBeLessThan(0.6); expect(Math.abs(b.steken[0].p[0] - (50 + 6 * 2.072 * k))).toBeLessThan(0.6); const op = Math.min(...b.dek.map((p) => p[1])); expect(op).toBeLessThan(47); expect(b.dek[0][1]).toBeGreaterThan(48.4); });
  it('meer overdrijven tilt de brug hoger, nooit meer dan 4 mm', () => { const h = (groot) => 49 - Math.min(...maak({ groot }).dek.map((p) => p[1])); expect(h(1)).toBeLessThan(h(1.6)); expect(h(3)).toBeLessThanOrEqual(4.01); });
  it('doorsteken verslepen, weghalen en bijzetten', () => { const b = maak(); const p = b.lijn[b.lijn.length - 12]; const v = steekNaar({}, b, 0, p).doorsteek.b1; expect(v[0]).toBeGreaterThan(4); const c = maak({ pads: v }); expect(Math.abs(c.steken[0].p[0] - p[0])).toBeLessThan(0.4); expect(maak({ pads: steekWeg({}, b, 0).doorsteek.b1 }).steken).toHaveLength(0); expect(steekErbij({ doorsteek: { x: [1] } }, b, p).doorsteek).toMatchObject({ x: [1], b1: [expect.any(Number), expect.any(Number)] }); });
  it('blijft op zijn plaats als het parcours omgekeerd loopt', () => { const b = brugBouw(brug, mm, [lijn.slice().reverse()], { k, pads: [6] }); expect(Math.abs(b.steken[0].p[0] - maak({ pads: [6] }).steken[0].p[0])).toBeLessThan(0.4); });
  it('raakt een doorsteek of de brug zelf', () => { const b = maak(); const s = b.steken[0]; expect(raakBrug([b], [s.tot[0], s.tot[1]]).steek).toBe(s); expect(raakBrug([b], b.dek[b.dek.length >> 2]).steek).toBeNull(); expect(raakBrug([b], [10, 10])).toBeNull(); });
  it('een trap voor het publiek volgt haar eigen as en heeft geen doorsteek', () => { const b = maak({ publiek: true }); expect(b.steken).toHaveLength(0); expect(b.lijn[0][0]).toBeLessThan(51); expect(b.lijn.at(-1)[0]).toBeGreaterThan(61); });
  it('geen stelling of geen parcours in de buurt: geen brug', () => { expect(brugBouw({ ...brug, velden: {} }, mm, [lijn])).toBeNull(); expect(brugBouw(brug, mm, [[[20, 90], [90, 90]]], { k })).toBeNull(); });
});
describe('bruggen op de kaart', () => {
  const parc = { id: 'p', geometrie: { type: 'LineString', coordinates: [ll([-60, 2]), ll([90, 2])] }, velden: {}, parameters: {} }; const zonder = { ...brug, id: 'b2', velden: {}, geometrie: { type: 'LineString', coordinates: [ll([-40, 0]), ll([-40, 4])] } };
  const scene = (o = {}, voor = 'druk') => { const r = nieuweRegel({ id: 'r', brug: 'renners', naam: { nl: 'Onder de brug' }, bron: { soort: 'items', ids: ['b1', 'b2'] }, ...o }); const inst = metStandaard({ toon: { straten: false }, uitsnede: { centrum: [2.9, 51.22], schaal: 1000, hoek: 0 }, parcours: { items: ['p'], sluit: 'open' }, regels: [r] }); return maakScene(inst, { proj: bladProjectie(bladVan(inst)), items: [parc, brug, zonder], elementen: new Map(), iconen: iconenKaart([]), voor }); };
  it('tekent de brug in de plaats van het icoon; zonder stelling blijft het icoon', () => { const S = scene(); expect(S.bruggen.map((b) => b.item)).toEqual(['b1']); expect(S.plekken.map((p) => p.item.id)).toEqual(['b2']); expect(S.lagen.some((l) => l.id === 'bruggen')).toBe(true); });
  it('icoon erbij, of enkel het icoon', () => { expect(scene({ brugIcoon: true }).plekken).toHaveLength(2); const S = scene({ teken3d: false }); expect(S.bruggen).toHaveLength(0); expect(S.plekken).toHaveLength(2); expect(teken3d({ brug: 'renners', vorm: 'icoon' })).toBe(true); expect(zonderIcoon({ brug: 'renners', vorm: 'icoon', brugIcoon: true })).toBe(false); });
  it('op de gsm blijft de plek vindbaar', () => { expect(scene({}, 'gsm').plekken.find((p) => p.item.id === 'b1').brug3d).toBe(true); });
});
