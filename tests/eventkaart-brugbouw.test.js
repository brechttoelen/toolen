import { describe, it, expect } from 'vitest';
import { brugAs, overBrug, brugBouw, raakBrug, steekErbij, steekNaar, steekWeg, stellingHoogte, stellingVlak, teken3d, vrijeSteek, zonderBrug, zonderIcoon } from '@/components/eventkaart/brugbouw';
import { haalUitBruggen } from '@/components/eventkaart/brug';
import { pasKeuzeToe } from '@/components/eventkaart/plansoorten';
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
  it('gelijkmatig op en af, en aan de voet precies op de grond', () => { const b = maak(); const h = b.dek.map((p) => 49 - p[1]); expect(Math.abs(h[0])).toBeLessThan(0.001); expect(Math.abs(h.at(-1))).toBeLessThan(0.001); const d = h.slice(1).map((x, i) => x - h[i]); const op = d.filter((x) => x > 0.0001); const af = d.filter((x) => x < -0.0001); for (const l of [op, af]) expect(Math.max(...l) - Math.min(...l)).toBeLessThan(0.02); });
  it('het gewone parcours stopt aan de brug', () => { const b = maak(); const u = zonderBrug(lijn, false, [b]); expect(u).toHaveLength(2); expect(u[0].l.at(-1)[0]).toBeCloseTo(b.lijn[0][0] + 0.2, 1); expect(zonderBrug([...lijn, [90, 90], [20, 90], [20, 49]], true, [])).toMatchObject([{ dicht: true }]); const dicht = [...lijn, [90, 90], [20, 90], [20, 49]]; const c = brugBouw(brug, mm, [dicht], { k }); expect(zonderBrug(dicht, true, [c])).toHaveLength(1); });
  it('doorsteken verslepen, weghalen en bijzetten', () => { const b = maak(); const p = b.lijn[b.lijn.length - 12]; const v = steekNaar({}, b, 0, p).doorsteek.b1; expect(v[0]).toBeGreaterThan(4); const c = maak({ pads: v }); expect(Math.abs(c.steken[0].p[0] - p[0])).toBeLessThan(0.4); expect(maak({ pads: steekWeg({}, b, 0).doorsteek.b1 }).steken).toHaveLength(0); expect(steekErbij({ doorsteek: { x: [1] } }, b, p).doorsteek).toMatchObject({ x: [1], b1: [expect.any(Number), expect.any(Number)] }); });
  it('een nieuwe doorsteek ligt nooit op een andere', () => { let pads = [0]; for (let i = 0; i < 3; i++) { const b = maak({ pads }); pads = steekErbij({}, b, vrijeSteek(b)).doorsteek.b1; } const l = pads.slice().sort((a, b) => a - b); expect(Math.min(...l.slice(1).map((x, i) => x - l[i]))).toBeGreaterThan(1.9); });
  it('blijft op zijn plaats als het parcours omgekeerd loopt', () => { const b = brugBouw(brug, mm, [lijn.slice().reverse()], { k, pads: [6] }); expect(Math.abs(b.steken[0].p[0] - maak({ pads: [6] }).steken[0].p[0])).toBeLessThan(0.4); });
  it('raakt een doorsteek of de brug zelf', () => { const b = maak(); const s = b.steken[0]; expect(raakBrug([b], [s.tot[0], s.tot[1]]).steek).toBe(s); expect(raakBrug([b], b.dek[b.dek.length >> 2]).steek).toBeNull(); expect(raakBrug([b], [10, 10])).toBeNull(); });
  it('een trap voor het publiek volgt haar eigen as en heeft geen doorsteek', () => { const b = brugBouw(brug, mm, [[[56, 30], [56, 70]]], { k, publiek: true }); expect(maak({ publiek: true })).toBeNull(); expect(b.steken).toHaveLength(0); expect(b.lijn[0][0]).toBeLessThan(51); expect(b.lijn.at(-1)[0]).toBeGreaterThan(61); });
  it('geen stelling of geen parcours in de buurt: geen brug', () => { expect(brugBouw({ ...brug, velden: {} }, mm, [lijn])).toBeNull(); expect(brugBouw(brug, mm, [[[20, 90], [90, 90]]], { k })).toBeNull(); });
});
describe('echte hoeken', () => {
  const L = {}; for (let j = 0; j < 8; j++) for (const i of [0, 1]) L[`${i},${j}`] = j < 5 ? { soort: 'vloer', h: 3 } : { soort: 'trap', r: 3, h: 3 - (j - 5), laag: 2 - (j - 5) }; for (let i = 2; i < 8; i++) for (const j of [0, 1]) L[`${i},${j}`] = { soort: 'helling', r: 2, h: 3 - (i - 2) * 0.5, laag: 2.5 - (i - 2) * 0.5 };
  const hoek = { ...brug, id: 'h', velden: { stelling: { vakken: L } } }; const as = brugAs(hoek, mm); const cos = ([a, b, c]) => { const u = [b[0] - a[0], b[1] - a[1]]; const v = [c[0] - b[0], c[1] - b[1]]; return (u[0] * v[0] + u[1] * v[1]) / Math.hypot(...u) / Math.hypot(...v); };
  it('haakse hellingen geven een hoek van 90°, een rechte brug geeft een rechte', () => { expect(as).toHaveLength(3); expect(Math.abs(cos(as))).toBeLessThan(0.001); expect(brugAs(brug, mm)).toHaveLength(2); });
  it('het parcours neemt de hoek over, in beide richtingen en ook gesloten', () => { const [a, b, c] = as; const ver = (p, q, d) => { const l = Math.hypot(p[0] - q[0], p[1] - q[1]); return [p[0] + ((p[0] - q[0]) / l) * d, p[1] + ((p[1] - q[1]) / l) * d]; }; const rond = (P) => P.slice(1).flatMap((q, i) => Array.from({ length: 10 }, (_, k2) => [0, 1].map((x) => P[i][x] + ((q[x] - P[i][x]) * k2) / 10))); const l = rond([ver(a, b, 40), a, [b[0] + (a[0] + c[0] - 2 * b[0]) * 0.15, b[1] + (a[1] + c[1] - 2 * b[1]) * 0.15], c, ver(c, b, 40)]); const bij = (P) => Math.min(...P.map((p) => Math.hypot(p[0] - b[0], p[1] - b[1]))); expect(bij(l)).toBeGreaterThan(0.5); for (const [P, d] of [[l, false], [l.slice().reverse(), false], [[...l, ver(c, a, 60)], true], [[...l.slice(22), ver(c, a, 60), ...l.slice(0, 22)], true]]) { const uit = overBrug(P, d, as); expect(bij(uit)).toBeLessThan(0.001); expect(Math.max(...uit.slice(1).map((p, i) => Math.hypot(p[0] - uit[i][0], p[1] - uit[i][1])))).toBeLessThan(130); } expect(overBrug([[500, 500], [600, 500], [700, 500]], false, as)).toHaveLength(3); });
  it('treden waar de stelling een trap heeft', () => { const t = (it) => brugBouw(it, mm, [brugAs(it, mm)], { k, randKleur: '#fffffe' }).v.some((x) => x.dikte === 0.2 && x.lijn === '#ffffff'); expect(t(hoek)).toBe(true); expect(t(brug)).toBe(false); });
});
describe('een podium is geen brug', () => {
  const podium = { ...brug, id: 'pod', naam: 'Podium Gigant', element_id: 's', velden: { stelling: { vakken: Object.fromEntries([0, 1, 2, 3].flatMap((i) => [0, 1, 2].map((j) => [`${i},${j}`, { soort: 'vloer', h: 1, portaal: 3 }]))), dak: { pijl: 0.8 } } } }; const trap = { ...brug, id: 't', naam: 'Brug 7 voetgangers', element_id: 's' }; const R = nieuweRegel({ id: 'r', brug: 'publiek', bron: { soort: 'items', ids: ['t'] } });
  it('komt niet bij de bruggen terecht', () => { const u = pasKeuzeToe({ regels: [R], items: [podium, trap], op: new Map([['t', 1]]), soort: { naam: 'Stelling', items: [podium, trap], elementen: ['s'], soorten: [], al: 1 }, gekozen: new Set(['t', 'pod']), volg: false, maak: (n, bron) => nieuweRegel({ id: 'n', naam: { nl: n }, bron }) }); expect(u.regels.map((r) => r.bron.ids)).toEqual([['t'], ['pod']]); });
  it('wat er al bij stond, krijgt een eigen regel', () => { const l = haalUitBruggen({ regels: [{ ...R, bron: { soort: 'items', ids: ['t', 'pod'] } }] }, [podium, trap], (it) => ({ id: it.id })); expect(l[0].bron.ids).toEqual(['t']); expect(l[1].id).toBe('pod'); expect(haalUitBruggen({ regels: [R] }, [podium, trap], () => 0)).toBeNull(); });
  it('heeft een echte omtrek en hoogte', () => { const v = stellingVlak(podium); expect(v.geometrie.coordinates).toHaveLength(1); expect(stellingHoogte(podium)).toBe(4.8); });
});
describe('bruggen op de kaart', () => {
  const parc = { id: 'p', geometrie: { type: 'LineString', coordinates: [ll([-60, 2]), ll([90, 2])] }, velden: {}, parameters: {} }; const zonder = { ...brug, id: 'b2', velden: {}, geometrie: { type: 'LineString', coordinates: [ll([-40, 0]), ll([-40, 4])] } };
  const scene = (o = {}, voor = 'druk') => { const r = nieuweRegel({ id: 'r', brug: 'renners', naam: { nl: 'Onder de brug' }, bron: { soort: 'items', ids: ['b1', 'b2'] }, ...o }); const inst = metStandaard({ toon: { straten: false }, uitsnede: { centrum: [2.9, 51.22], schaal: 1000, hoek: 0 }, parcours: { items: ['p'], sluit: 'open' }, regels: [r] }); return maakScene(inst, { proj: bladProjectie(bladVan(inst)), items: [parc, brug, zonder], elementen: new Map(), iconen: iconenKaart([]), voor }); };
  it('tekent de brug in de plaats van het icoon; zonder stelling blijft het icoon', () => { const S = scene(); expect(S.bruggen.map((b) => b.item)).toEqual(['b1']); expect(S.plekken.map((p) => p.item.id)).toEqual(['b2']); expect(S.lagen.some((l) => l.id === 'bruggen')).toBe(true); });
  it('icoon erbij, of enkel het icoon', () => { expect(scene({ brugIcoon: true }).plekken).toHaveLength(2); const S = scene({ teken3d: false }); expect(S.bruggen).toHaveLength(0); expect(S.plekken).toHaveLength(2); expect(teken3d({ brug: 'renners', vorm: 'icoon' })).toBe(true); expect(zonderIcoon({ brug: 'renners', vorm: 'icoon', brugIcoon: true })).toBe(false); });
  it('op de gsm blijft de plek vindbaar', () => { expect(scene({}, 'gsm').plekken.find((p) => p.item.id === 'b1').brug3d).toBe(true); });
});

describe('doorgang onder de brug in de legende', () => {
  it('is standaard doorzichtig en kan ook vol', async () => {
    const { brugTeken } = await import('@/components/eventkaart/brugbouw'); const licht = brugTeken(0, 0, 6, { kleur: '#124c8c' }); const vol = brugTeken(0, 0, 6, { kleur: '#124c8c', doorzicht: 0 });
    expect(licht[0].dekking).toBe(0.4); expect(vol[0].dekking).toBe(1); expect(licht.at(-1).lijn).not.toBe('#ffffff'); expect(vol.at(-1).lijn).toBe('#ffffff');
  });
});
