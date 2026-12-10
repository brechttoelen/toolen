import { describe, it, expect } from 'vitest';
import { waterBerekening, darmStuks } from '../components/maps/water';

const LAT = 51.22; const mx = 1 / (111320 * Math.cos((LAT * Math.PI) / 180)); const my = 1 / 110574;
const P = (x, y) => [2.9 + x * mx, LAT + y * my];
const hydrant = { id: 'h1', soort: 'hydrant', naam: 'Hydrant A', geometrie: { type: 'Point', coordinates: P(0, 0) } };
const unit = (id, x, y, velden = {}) => ({ id, element_id: 'e', naam: id, velden, geometrie: { type: 'Polygon', coordinates: [[P(x, y), P(x + 6, y), P(x + 6, y + 3), P(x, y + 3), P(x, y)]] } });
const darm = (id, ...pts) => ({ id, naam: 'Waterdarm', velden: { water: { darm: true } }, geometrie: { type: 'LineString', coordinates: pts.map((q) => P(...q)) } });
const verdeler = { id: 'v', naam: 'Verdeler', velden: { water: { verdeler: 3 } }, geometrie: { type: 'Point', coordinates: P(0, 40) } };
const m = new Map([['e', { id: 'e', naam: 'Toiletwagen' }]]);

describe('water', () => {
  it('telt darmen per 20 m met 10 % speling', () => { expect(darmStuks(92)).toBe(6); expect(darmStuks(18)).toBe(1); expect(darmStuks(0)).toBe(0); });
  it('koppelt een darm aan het waterpunt en de verbruiker waar hij tegen ligt', () => {
    const r = waterBerekening({ items: [unit('wc', 30, 0, { water: { verbruik: 3.6 } }), darm('d', [1, 0], [30, 1])], vast: [hydrant], elementenMap: m });
    expect(r.punten).toHaveLength(1); expect(r.punten[0].verbruikers[0].it.id).toBe('wc');
    expect(r.punten[0].gevraagd).toBeCloseTo(3.6); expect(Math.round(r.totaal)).toBe(29);
    expect(r.meldingen.filter((x) => x.soort === 'fout')).toHaveLength(0);
    expect(r.stuklijst.find((x) => /Standpijp/.test(x.naam)).aantal).toBe(1);
  });
  it('volgt een verdeler naar meerdere verbruikers en telt de hele weg', () => {
    const items = [verdeler, unit('a', 50, 40), unit('b', -60, 40), darm('d0', [0, 1], [0, 39]), darm('d1', [1, 40], [50, 41]), darm('d2', [-1, 40], [-54, 41])];
    const r = waterBerekening({ items, vast: [hydrant], elementenMap: m });
    expect(r.punten[0].verbruikers.map((x) => x.it.id).sort()).toEqual(['a', 'b']);
    const a = r.punten[0].verbruikers.find((x) => x.it.id === 'a'); expect(Math.round(a.lengte)).toBe(87);
    expect(r.meldingen.some((x) => /drukverlies/.test(x.tekst) && x.ids[0] === 'a')).toBe(true);
    expect(r.perItem.get('b').bron.id).toBe('h1');
  });
  it('meldt een darm die nergens aan hangt', () => {
    const r = waterBerekening({ items: [unit('wc', 30, 0), darm('d', [100, 100], [30, 1])], vast: [hydrant], elementenMap: m });
    expect(r.meldingen.some((x) => x.soort === 'fout' && x.ids[0] === 'd')).toBe(true); expect(r.punten).toHaveLength(0);
  });
  it('zonder darmen is er niets te rekenen', () => { expect(waterBerekening({ items: [unit('wc', 0, 0)], vast: [hydrant] }).darmen).toHaveLength(0); });
});
