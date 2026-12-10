import { describe, it, expect } from 'vitest';
import { materiaalRegels, verplaats, zetRegel, wisRegel, nieuweRegel, doelLevering } from '../components/fiche/materiaal';

const lijn = (id) => ({ id, laag_id: 'l', geometrie: { type: 'Point', coordinates: [3, 51] }, element_id: 'nadar', velden: { herkomst: 'Stad' } });
const items = [lijn('a'), lijn('b'), lijn('c')];
const elementenMap = new Map([['nadar', { id: 'nadar', naam: 'Nadar' }]]);
const herkomst = (i) => i.velden.herkomst;
const basis = () => ({
  leverpunten: [
    { id: 'p1', nr: 1, plek: 'p1', punt: [3, 51], naam: 'Hypodroom', leverancier: 'Stad', dag: '2027-01-05', ophaal_dag: '2027-02-08', items: ['a'], extra: [{ id: 'x1', naam: 'Klapstoelen', aantal: 200 }], opmerking: 'Na de duik' },
    { id: 'p2', nr: 2, plek: 'p2', punt: [3.1, 51], naam: 'Stuiverstraat', leverancier: 'Stad', dag: '2027-01-18', ophaal_dag: '2027-02-03', items: ['b'] },
  ],
  reserveringen: [{ id: 'r1', leverancier: 'Stad', naam: 'Nadar', aantal: 10, van: '2027-01-18', tot: '2027-02-03' }],
});
const plan = (i = basis()) => ({ instellingen: i });
const regels = (p) => materiaalRegels({ plan: p, leverancier: 'Stad', items, elementenMap, herkomst });
const staat = (p) => ({ lijst: p.instellingen.leverpunten, res: p.instellingen.reserveringen, leverancier: 'Stad' });
const toe = (p, u) => plan({ ...p.instellingen, leverpunten: u.lijst, reserveringen: u.res });

describe('materiaal als één lijst regels', () => {
  it('kaart, meegeleverd en de reservering; getekend zonder leverpunt telt als geplaatst, niet als regel', () => {
    const r = regels(plan());
    expect(r.map((x) => [x.wat, x.aantal, x.lp?.id || null, !!x.res])).toEqual([
      ['Nadar', 1, 'p1', false], ['Klapstoelen', 200, 'p1', false], ['Nadar', 1, 'p2', false], ['Nadar', 8, null, true],
    ]);
    expect(r.geplaatst.nadar).toBe(3); expect(r.find((x) => x.res)).toMatchObject({ gereserveerd: 10, verdeeld: 2 });
  });
  it('zonder reservering blijft wat getekend is zonder leverpunt een eigen regel', () => {
    const r = regels(plan({ ...basis(), reserveringen: [] }));
    expect(r.filter((x) => !x.lp).map((x) => [x.wat, x.aantal, x.kaart])).toEqual([['Nadar', 1, true]]);
  });
  it('een deel van de reservering naar een leverpunt splitsen', () => {
    const p = plan(); const res = regels(p).find((x) => x.res);
    const u = verplaats(staat(p), res, { plek: 'p2', dag: '2027-01-18', ophaal: '2027-02-03', n: 3 });
    const r = regels(toe(p, u));
    expect(r.find((x) => x.res).aantal).toBe(5);
    expect(r.filter((x) => x.lp?.id === 'p2' && x.los).map((x) => [x.wat, x.aantal])).toEqual([['Nadar', 3]]);
    expect(u.geraakt).toEqual(['p2']);
  });
  it('naar een ander moment op dezelfde plek maakt een nieuwe levering daar', () => {
    const p = plan(); const st = regels(p).find((x) => x.wat === 'Klapstoelen');
    const u = zetRegel(staat(p), st, { dag: '2027-01-25' });
    const nieuw = u.lijst.find((l) => l.dag === '2027-01-25');
    expect(nieuw.plek).toBe('p1'); expect(nieuw.extra[0].aantal).toBe(200); expect(nieuw.opmerking || '').toBe('');
    expect(u.lijst.find((l) => l.id === 'p1').extra).toEqual([]);
  });
  it('een regel alleen in haar levering: de levering zelf krijgt het nieuwe moment', () => {
    const p = plan(); const n = regels(p).find((x) => x.lp?.id === 'p2');
    const u = zetRegel(staat(p), n, { ophaal: '2027-02-05' });
    expect(u.lijst.find((l) => l.id === 'p2').ophaal_dag).toBe('2027-02-05'); expect(u.lijst).toHaveLength(2);
  });
  it('een element naar nog niet vast: de lege levering verdwijnt', () => {
    const p = plan(); const n = regels(p).find((x) => x.lp?.id === 'p2');
    const u = verplaats(staat(p), n, { plek: null });
    expect(u.lijst.map((l) => l.id)).toEqual(['p1']); expect(u.weg.map((l) => l.id)).toEqual(['p2']);
  });
  it('opmerking per regel en aantal van de reservering', () => {
    const p = plan(); let r = regels(p);
    let u = zetRegel(staat(p), r.find((x) => x.lp?.id === 'p1' && x.kaart), { opmerking: 'Langs de piste' });
    const p2 = toe(p, u); r = regels(p2);
    expect(r.find((x) => x.lp?.id === 'p1' && x.kaart).opmerking).toBe('Langs de piste');
    u = zetRegel(staat(p2), r.find((x) => x.res), { aantal: 20 });
    expect(u.res[0].aantal).toBe(22); expect(regels(toe(p2, u)).find((x) => x.res).aantal).toBe(20);
  });
  it('nieuwe regel zonder leverpunt is een reservering, met leverpunt meegeleverd', () => {
    const p = plan();
    expect(nieuweRegel(staat(p), { wat: 'Tafels', aantal: 5 }).res.at(-1)).toMatchObject({ naam: 'Tafels', aantal: 5 });
    const u = nieuweRegel(staat(p), { wat: 'Tafels', aantal: 5, plek: 'p1' });
    expect(u.lijst.find((l) => l.id === 'p1').extra.at(-1)).toMatchObject({ naam: 'Tafels', aantal: 5 });
  });
  it('meegeleverd weghalen; de lege levering verdwijnt', () => {
    const p = plan({ ...basis(), leverpunten: [{ ...basis().leverpunten[0], items: [] }] });
    const u = wisRegel(staat(p), regels(p).find((x) => x.los));
    expect(u.lijst).toEqual([]); expect(u.weg).toHaveLength(1);
  });
  it('doelLevering zonder dag kiest de eerste levering van de leverancier op die plek', () => {
    expect(doelLevering(basis().leverpunten, 'p1', 'Stad').lp.id).toBe('p1');
  });
});

import { lijstRijen } from '../components/fiche/lijstPdf';
describe('tabel van de leverfiche', () => {
  it('op leverdag, opmerking van de levering één keer, reservering met wat geplaatst en verdeeld is', () => {
    const rijen = lijstRijen(regels(plan()));
    expect(rijen.map((r) => [r.wat, r.aantal, r.punt, r.locatie])).toEqual([
      ['Klapstoelen', '200', 'L1', 'Hypodroom'], ['Nadar', '1', 'L1', 'Hypodroom'], ['Nadar', '1', 'L2', 'Stuiverstraat'], ['Nadar', '8', '', ''],
    ]);
    expect(rijen[0].opmerking).toBe('Na de duik'); expect(rijen[1].opmerking).toBe('');
    expect(rijen[3].opmerking).toBe('2 al over leverpunten verdeeld');
  });
});

describe('losse bestelregels in de lijst', () => {
  it('een vrije bestelregel staat erin, met moment; een kopie van iets meegeleverd en een kaartregel niet', () => {
    const p = plan({ ...basis(), leverpunten: basis().leverpunten.map((l) => (l.id === 'p1' ? { ...l, extra: [{ id: 'x1', naam: 'Klapstoelen', aantal: 200, regel_id: 'b2' }] } : l)) });
    p.wedstrijd_van = '2027-01-30'; p.wedstrijd_tot = '2027-02-01';
    const r = materiaalRegels({ plan: p, leverancier: 'Stad', items, elementenMap, herkomst,
      bestelregels: [{ id: 'b1', wat: 'Toiletrollen', aantal: 200, eenheid: 'st', levering_id: 'lv', opmerking: 'In de kast' }, { id: 'b2', wat: 'Klapstoelen', aantal: 200 }, { id: 'b3', wat: 'Nadar', kaart_sleutel: 'el:nadar' }],
      leveringen: [{ id: 'lv', anker: 'start', dag: -2, uur_van: '08:00:00' }] });
    const b = r.filter((x) => x.bestel);
    expect(b.map((x) => [x.wat, x.aantal, x.dag, x.opmerking])).toEqual([['Toiletrollen', 200, '2027-01-28', 'In de kast']]);
  });
});
