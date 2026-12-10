import { describe, it, expect } from 'vitest';
import { verdeel, reserveringenVan, soortenOverzicht } from '../components/fiche/reserveringen';

const L1 = { id: 'l1', nr: 1 }; const L4 = { id: 'l4', nr: 4 };
describe('reserveringen', () => {
  it('leest enkel de reserveringen van die leverancier', () => {
    const plan = { instellingen: { reserveringen: [{ id: 'a', leverancier: 'Stad Oostende', naam: 'Dranghek', aantal: '800' }, { id: 'b', leverancier: 'Bevers', naam: 'Container', aantal: 2 }, { id: 'c', leverancier: 'stad oostende', naam: ' ' }] } };
    expect(reserveringenVan(plan, 'stad oostende').map((r) => [r.id, r.aantal])).toEqual([['a', 800]]);
  });
  it('één reservering: alles telt mee, met en zonder leverpunt', () => {
    const [x] = verdeel([{ id: 'r', aantal: 800, van: '2027-01-05', tot: '2027-02-08' }], [{ lp: L1, dag: '2027-01-18', n: 200 }, { lp: L4, dag: '2027-01-20', n: 285 }, { lp: null, dag: '', n: 120 }]);
    expect(x.toegewezen).toBe(605);
    expect(x.delen.map((d) => [d.lp?.id || null, d.n])).toEqual([['l1', 200], ['l4', 285], [null, 120]]);
  });
  it('twee reserveringen: de dag kiest, zonder dag vult de vroegste en schuift door', () => {
    const rs = [{ id: 'laat', aantal: 300, van: '2027-01-18', tot: '2027-02-02' }, { id: 'vroeg', aantal: 500, van: '2027-01-05', tot: '2027-02-08' }];
    const v = verdeel(rs, [{ lp: L1, dag: '2027-01-18', n: 200 }, { lp: L4, dag: '2027-01-20', n: 285 }, { lp: null, dag: '', n: 120 }]);
    expect(v.map((x) => [x.r.id, x.toegewezen])).toEqual([['vroeg', 500], ['laat', 105]]);
    expect(v[0].delen.find((d) => !d.lp).n).toBe(15);
    expect(v[1].delen).toEqual([{ lp: null, dag: '', n: 105, buiten: false }]);
  });
  it('te veel komt bij de laatste, een dag buiten elke periode is gemarkeerd', () => {
    const v = verdeel([{ id: 'r', aantal: 40, van: '2027-01-18', tot: '2027-02-05' }], [{ lp: L1, dag: '2027-03-01', n: 50 }]);
    expect(v[0].toegewezen).toBe(50);
    expect(v[0].delen[0].buiten).toBe(true);
    expect(verdeel([], [{ lp: null, dag: '', n: 5 }])).toEqual([]);
  });
  it('overzicht per soort van een leverancier', () => {
    const hek = { id: 'el', naam: 'Dranghek 2,5 m', tekenwijze: 'lijn', eenheid_m: 2.5, leverancier: 'Stad Oostende', eigenschappen: {} };
    const lijn = (id, lng0) => ({ id, element_id: 'el', geometrie: { type: 'LineString', coordinates: [[lng0, 51.2], [lng0 + 25 / 69800, 51.2]] } });
    const items = [lijn('a', 2.91), lijn('b', 2.92), lijn('c', 2.93)];
    const plan = { instellingen: { leverpunten: [{ id: 'l1', nr: 1, punt: [2.9, 51.2], leverancier: 'Stad Oostende', dag: '2027-01-18', items: ['a'], extra: [{ id: 'x', naam: 'Kar met stoelen', aantal: 2 }] }], reserveringen: [{ id: 'r', leverancier: 'Stad Oostende', naam: 'Dranghek 2,5 m', aantal: 25, van: '2027-01-05', tot: '2027-02-08' }, { id: 'w', leverancier: 'Stad Oostende', naam: 'Werfhek', aantal: 200 }] } };
    const o = soortenOverzicht({ plan, leverancier: 'Stad Oostende', items, elementenMap: new Map([['el', hek]]), lagenMap: new Map(), herkomst: () => 'Stad Oostende' });
    expect(o.map((s) => s.naam)).toEqual(['Dranghek 2,5 m', 'Werfhek', 'Kar met stoelen']);
    expect(o[0].getekend).toBe(30);
    expect(o[0].reserveringen[0].toegewezen).toBe(30); expect(o[0].reserveringen[0].vrij).toBe(-5);
    expect(o[1].reserveringen[0].vrij).toBe(200);
    expect(o[2].reserveringen).toEqual([]); expect(o[2].getekend).toBe(2);
  });
});
