// Bezoekers sturen over de wandelwegen: voorkeur, eenrichting, dicht, druk, namen en vaste routes.
import { describe, it, expect } from 'vitest';
import { maakNet, zoekRoute, maakStappen } from '@/components/eventkaart/route';
import { standVan, slimmeRoute, vasteRoute, opVaste, urenOk } from '@/components/eventkaart/weg';

// Rechtdoor 100 m (r), of een omweg van 140 m (o).
const W = (r = {}, o = {}) => maakNet([{ id: 'r', l: [[0, 0], [100, 0]], ...r }, { id: 'o', l: [[0, 0], [0, 20], [100, 20], [100, 0]], ...o }]); const ga = (n, opt) => zoekRoute(n, [0, 0], [{ p: [100, 0] }], opt); const terug = (n, opt) => zoekRoute(n, [100, 0], [{ p: [0, 0] }], opt);
const om = (u, dag = '2027-01-30') => new Date(`${dag}T${u}:00+01:00`);

describe('voorkeur', () => {
  it('kiest een hoofdweg, ook als die wat langer is, maar niet eender hoe lang', () => { expect(ga(W()).meter).toBeCloseTo(100, 0); expect(ga(W({}, { v: 'hoofd' })).meter).toBeCloseTo(140, 0); const lang = maakNet([{ l: [[0, 0], [100, 0]] }, { l: [[0, 0], [0, 100], [100, 100], [100, 0]], v: 'hoofd' }]); expect(ga(lang).meter).toBeCloseTo(100, 0); });
  it('mijdt "liever niet" en toont de echte afstand', () => { expect(ga(W({ v: 'liever' })).meter).toBeCloseTo(140, 0); expect(ga(maakNet([{ l: [[0, 0], [100, 0]], v: 'liever' }])).meter).toBeCloseTo(100, 0); });
});
describe('eenrichting', () => {
  it('volgt de tekenrichting', () => { const n = W({ een: 1 }); expect(ga(n).meter).toBeCloseTo(100, 0); expect(terug(n).meter).toBeCloseTo(140, 0); const m = W({ een: -1 }); expect(ga(m).meter).toBeCloseTo(140, 0); expect(terug(m).meter).toBeCloseTo(100, 0); });
  it('stuurt je halverwege niet terug, tenzij het om enkele meters gaat', () => { const n = W({ een: 1 }); expect(zoekRoute(n, [60, 0], [{ p: [0, 0] }]).meter).toBeCloseTo(180, 0); expect(zoekRoute(n, [8, 0], [{ p: [0, 0] }]).meter).toBeCloseTo(8, 0); });
  it('geen weg terug is geen route', () => { expect(terug(maakNet([{ l: [[0, 0], [100, 0]], een: 1 }]))).toBeNull(); });
});
describe('dicht en druk', () => {
  const w = { id: 'r', dicht: [{ dag: '2027-01-30', van: '13:00', tot: '13:50' }, { dag: '2027-01-30', van: '13:50', tot: '15:10' }, { van: '22:00', tot: '02:00' }] };
  it('leest de uren in plaatselijke tijd en plakt aansluitende periodes aan elkaar', () => { expect(standVan(w, null, om('12:59')).s).toBe(0); expect(standVan(w, null, om('13:20'))).toEqual({ s: 2, tot: '15:10' }); expect(standVan(w, null, om('15:10')).s).toBe(0); expect(standVan(w, null, om('13:20', '2027-01-31')).s).toBe(0); expect(standVan(w, null, om('23:00', '2027-01-31')).s).toBe(2); expect(standVan(w, null, om('01:30', '2027-02-02')).s).toBe(2); expect(standVan({ dicht: [{ van: '20:00' }] }, null, om('23:59'))).toEqual({ s: 2, tot: null }); });
  it('wat je live zet gaat voor, tot het uur dat je kiest', () => { const nu = om('13:20'); expect(standVan(w, { r: { s: 'open' } }, nu).s).toBe(0); expect(standVan({ id: 'r' }, { r: { s: 'dicht', tot: om('14:00').toISOString() } }, nu)).toMatchObject({ s: 2, tot: '14:00' }); expect(standVan({ id: 'r' }, { r: { s: 'dicht', tot: om('13:00').toISOString() } }, nu).s).toBe(0); });
  it('gaat om en zegt welke weg dicht is', () => { const n = W(w); const x = slimmeRoute(n, [0, 0], [{ p: [100, 0] }], { nu: om('13:20') }); expect(x.route.meter).toBeCloseTo(140, 0); expect(x.mijdt.map((q) => q.id)).toEqual(['r']); expect(slimmeRoute(n, [0, 0], [{ p: [100, 0] }], { nu: om('12:00') })).toMatchObject({ mijdt: [], door: [] }); });
  it('houdt rekening met hoe laat je er bent', () => { const n = maakNet([{ l: [[0, 0], [600, 0]] }, { id: 'x', l: [[600, 0], [700, 0]], dicht: [{ van: '13:00', tot: '14:00' }] }, { l: [[600, 0], [600, 90], [700, 90], [700, 0]] }]); expect(slimmeRoute(n, [0, 0], [{ p: [700, 0] }], { nu: om('12:55') }).route.meter).toBeCloseTo(880, 0); expect(slimmeRoute(n, [0, 0], [{ p: [700, 0] }], { nu: om('12:40') }).route.meter).toBeCloseTo(700, 0); });
  it('zonder andere weg is er geen route, en staat erbij waarom', () => { const n = maakNet([{ l: [[0, 0], [50, 0]] }, { id: 'x', l: [[50, 0], [60, 0]] }, { l: [[60, 0], [100, 0]] }]); const x = slimmeRoute(n, [0, 0], [{ p: [100, 0] }], { standen: { x: { s: 'dicht' } } }); expect(x.route).toBeNull(); expect(x.mijdt.map((q) => q.id)).toEqual(['x']); });
  it('een plek die enkel langs een dichte weg ligt, wordt niet langs de overkant bereikt', () => { const n = maakNet([{ l: [[0, 0], [100, 0]] }, { id: 'x', l: [[100, 0], [200, 0]] }]); expect(slimmeRoute(n, [0, 0], [{ p: [190, 0] }], { standen: { x: { s: 'dicht' } } }).route).toBeNull(); });
  it('wie op een dichte weg staat, mag er nog af', () => { const n = maakNet([{ l: [[0, 0], [100, 0]] }, { id: 'x', l: [[100, 0], [150, 0], [200, 0]] }]); expect(slimmeRoute(n, [170, 0], [{ p: [0, 0] }], { standen: { x: { s: 'dicht' } } }).route.meter).toBeCloseTo(170, 0); });
  it('druk: om als het kan, erdoor als het moet', () => { const st = { standen: { r: { s: 'druk' } } }; const a = slimmeRoute(W(), [0, 0], [{ p: [100, 0] }], st); expect(a.route.meter).toBeCloseTo(140, 0); expect(a.mijdt).toHaveLength(1); const b = slimmeRoute(maakNet([{ id: 'r', l: [[0, 0], [100, 0]] }]), [0, 0], [{ p: [100, 0] }], st); expect(b.route.meter).toBeCloseTo(100, 0); expect(b.door).toHaveLength(1); expect(b.mijdt).toHaveLength(0); });
  it('rolstoel en dicht samen: kan het enkel over de dichte weg waar je op staat, dan staat dat erbij', () => { expect(slimmeRoute(W({}, { t: 2 }), [0, 0], [{ p: [100, 0] }], { zonderTrap: true, standen: { r: { s: 'dicht' } } }).door.map((q) => q.id)).toEqual(['r']); });
  it('neemt enkel geldige uren over', () => { expect(urenOk([{ van: '', tot: '10:00' }, { van: '09:00', tot: '09:00' }, { dag: 'x', van: '09:00' }, { dag: '', van: '09:00', tot: '' }])).toEqual([{ van: '09:00' }]); });
});
describe('aanwijzingen', () => {
  it('noemt de weg na een bocht en waarschuwt voor zand', () => { const n = maakNet([{ l: [[0, 0], [100, 0]] }, { l: [[100, 0], [100, 100]], n: { nl: 'Zeedijk' } }, { l: [[100, 100], [100, 200]], g: 'zand' }]); const r = zoekRoute(n, [0, 0], [{ p: [100, 200] }]); const s = maakStappen(r, { wegen: n.W }); expect(s.map((x) => x.soort)).toEqual(['rechts', 'zand', 'er']); expect(s[0].op).toEqual({ nl: 'Zeedijk' }); });
  it('meldt een nieuwe naam ook zonder bocht', () => { const n = maakNet([{ l: [[0, 0], [100, 0]], n: { nl: 'A' } }, { l: [[100, 0], [200, 0]], n: { nl: 'B' } }]); expect(maakStappen(zoekRoute(n, [0, 0], [{ p: [200, 0] }]), { wegen: n.W }).map((s) => [s.soort, s.op?.nl])).toEqual([['rechtdoor', 'B'], ['er', undefined]]); });
});
describe('vaste routes', () => {
  const n = W(); it('loopt over de wegen langs de gekozen punten', () => { expect(vasteRoute(n, [[0, 0], [50, 21], [100, 0]]).meter).toBeCloseTo(140, 0); expect(vasteRoute(n, [[0, 0], [50, 90]])).toBeNull(); expect(vasteRoute(n, [[0, 0]])).toBeNull(); });
  it('pikt in waar je bent en gaat tot het einde', () => { const v = vasteRoute(n, [[0, 0], [50, 21], [100, 0]]); const r = opVaste(n, v, [50, 24], 70); expect(r.meter).toBeCloseTo(74, 0); expect(r.punten).toHaveLength(r.trap.length + 1); expect(r.weg).toHaveLength(r.trap.length); });
});
describe('wat er online gaat', () => {
  it('neemt enkel wegen mee die voor deze kaart zijn, met leesbare eigenschappen', async () => { const { magOp, wegGsm } = await import('@/components/eventkaart/publicatie'); expect([magOp({}, 'a'), magOp({ wie: ['a'] }, 'a'), magOp({ wie: ['b'] }, 'a'), magOp({ wie: [] }, 'a')]).toEqual([true, true, false, false]); expect(wegGsm({ id: 'x', ll: [[0, 0], [1, 1]], richting: 'terug', voorkeur: 'hoofd', grond: 'zand', naam: { nl: ' Zeedijk ' }, dicht: [{ id: 'q', van: '10:00', tot: '11:00' }], wie: ['geheim'], toegang: 'niet' }, (p) => p, ['nl', 'fr'])).toEqual({ id: 'x', l: [[0, 0], [1, 1]], t: 2, trap: true, v: 'hoofd', een: -1, n: { nl: 'Zeedijk' }, g: 'zand', dicht: [{ van: '10:00', tot: '11:00' }] }); });
});
