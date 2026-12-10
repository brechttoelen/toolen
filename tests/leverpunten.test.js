import { describe, it, expect } from 'vitest';
import { leverLijst, maakLeverpunt, koppel, ontkoppel, leverpuntVan, leverInhoud, inhoudTekst, perLeverancier, leverSamenvatting, leverGeojson, leverKader, wanneerTekst, leverancierVoorstel, zonderLev, ophaalTekst, plekkenVan, voegPlekkenSamen, nieuweLevering, wijzigLeverpunt } from '../components/maps/leverpunten';

const hek = { id: 'el-hek', naam: 'Dranghek 2,5 m', tekenwijze: 'lijn', eenheid_m: 2.5, leverancier: 'Stad Oostende', eigenschappen: {} };
const tent = { id: 'el-tent', naam: 'Tent 3 × 3', tekenwijze: 'vlak', leverancier: 'Tentenbouwer', eigenschappen: {} };
const elementen = new Map([[hek.id, hek], [tent.id, tent]]);
// 25 m hek langs een breedtegraad (ongeveer): 10 stuks van 2,5 m.
const lijn = (id, lng0) => ({ id, element_id: hek.id, laag_id: 'l1', geometrie: { type: 'LineString', coordinates: [[lng0, 51.2], [lng0 + 25 / 69800, 51.2]] } });
const vlak = (id) => ({ id, element_id: tent.id, laag_id: 'l2', parameters: { breedte: 3, diepte: 3 }, geometrie: { type: 'Polygon', coordinates: [[[2.9, 51.2], [2.90004, 51.2], [2.90004, 51.20003], [2.9, 51.20003], [2.9, 51.2]]] } });
const items = [lijn('a', 2.91), lijn('b', 2.92), vlak('c')];
const im = new Map(items.map((i) => [i.id, i]));
const lagen = new Map([['l1', { naam: 'Hekken' }], ['l2', { naam: 'Tenten' }]]);

describe('leverpunten', () => {
  it('leest enkel geldige punten uit het plan', () => {
    expect(leverLijst(null)).toEqual([]);
    expect(leverLijst({ instellingen: { leverpunten: [{ id: 'x', punt: [1, 2] }, { id: 'y' }, null] } })).toHaveLength(1);
  });

  it('nummert door en houdt nummers vast na het weghalen van een punt', () => {
    let { lijst } = maakLeverpunt([], [2.9, 51.2], ['a']);
    ({ lijst } = maakLeverpunt(lijst, [2.91, 51.2], ['b']));
    expect(lijst.map((l) => l.nr)).toEqual([1, 2]);
    const rest = lijst.filter((l) => l.nr !== 1);
    expect(maakLeverpunt(rest, [2.92, 51.2]).lp.nr).toBe(3);
  });

  it('een item hoort bij één leverpunt', () => {
    let { lijst, lp: p1 } = maakLeverpunt([], [2.9, 51.2], ['a', 'b']);
    const r = maakLeverpunt(lijst, [2.91, 51.2], ['b']); lijst = r.lijst;
    expect(leverpuntVan(lijst, 'b').id).toBe(r.lp.id);
    expect(lijst.find((l) => l.id === p1.id).items).toEqual(['a']);
    lijst = koppel(lijst, p1.id, ['b', 'c']);
    expect(lijst.find((l) => l.id === p1.id).items).toEqual(['a', 'b', 'c']);
    expect(lijst.find((l) => l.id === r.lp.id).items).toEqual([]);
    expect(leverpuntVan(ontkoppel(lijst, ['a', 'b', 'c']), 'a')).toBeNull();
  });

  it('telt wat er geleverd wordt per soort', () => {
    const { lp } = maakLeverpunt([], [2.9, 51.2], ['a', 'b', 'c', 'weg']);
    const rijen = leverInhoud(lp, im, elementen, lagen);
    expect(rijen.map((r) => [r.naam, r.aantal])).toEqual([['Dranghek 2,5 m', 20], ['Tent 3 × 3', 1]]);
    expect(rijen[0].lagen).toEqual(['Hekken']);
    expect(inhoudTekst(rijen)).toBe('20 Dranghek 2,5 m, 1 Tent 3 × 3');
    const met = leverInhoud({ ...lp, extra: [{ id: 'x1', naam: 'Verstraler', aantal: 4 }, { id: 'x2', naam: ' ' }] }, im, elementen, lagen);
    expect(met.map((r) => [r.naam, r.aantal, r.los || null])).toEqual([['Dranghek 2,5 m', 20, null], ['Tent 3 × 3', 1, null], ['Verstraler', 4, 'x1']]);
  });

  it('een tent per travee telt als één tent', () => {
    const kt = { id: 'el-kt', naam: 'Kadertent 6 m breed (per travee 5 m)', categorie: 'Tenten', tekenwijze: 'schaal', breedte_m: 6, diepte_m: 5, eigenschappen: { module: { b: 6, d: 5 } } };
    const m = new Map([[kt.id, kt]]);
    const t = (id) => ({ id, element_id: kt.id, parameters: { midden: [2.9, 51.2], breedte: 6, diepte: 15, rot: 0 }, geometrie: { type: 'Polygon', coordinates: [[[2.9, 51.2], [2.90009, 51.2], [2.90009, 51.20013], [2.9, 51.20013], [2.9, 51.2]]] } });
    const its = new Map([['t1', t('t1')], ['t2', t('t2')]]);
    const { lp } = maakLeverpunt([], [2.9, 51.2], ['t1', 't2']);
    const r = leverInhoud(lp, its, m)[0];
    expect(r.aantal).toBe(2);
    expect(r.naam).toBe('Kadertent 6 × 15 m');
  });

  it('varianten met telt_als staan samen op één regel', () => {
    const a1 = { id: 'n2', naam: 'Fietsnadar 2,5 m (6 fietsen)', tekenwijze: 'lijn', eenheid_m: 2.5, eigenschappen: { telt_als: 'Fietsnadar 2,5 m' } };
    const a2 = { id: 'n1', naam: 'Fietsnadar 2,5 m, één kant (3 fietsen)', tekenwijze: 'lijn', eenheid_m: 2.5, eigenschappen: { telt_als: 'Fietsnadar 2,5 m' } };
    const l = (id, el) => ({ id, element_id: el, geometrie: { type: 'LineString', coordinates: [[2.9, 51.2], [2.9 + 25 / 69800, 51.2]] } });
    const its = new Map([['p', l('p', 'n2')], ['q', l('q', 'n1')]]);
    const { lp } = maakLeverpunt([], [2.9, 51.2], ['p', 'q']);
    expect(leverInhoud(lp, its, new Map([['n2', a1], ['n1', a2]])).map((r) => [r.naam, r.aantal])).toEqual([['Fietsnadar 2,5 m', 20]]);
  });

  it('één plek met meerdere leveringen: zelfde nummer, gedeelde gegevens van de plek', () => {
    let { lijst, lp } = maakLeverpunt([], [2.9, 51.2], ['a'], { naam: 'Hippodroom', leverancier: 'Stad Oostende', dag: '2027-01-05', contact: 'Brecht' });
    const r = nieuweLevering(lijst.map((l) => ({ ...l, plek: l.id })), { ...lp, plek: lp.id }, [], { dag: '2027-01-06', extra: [{ id: 'x', naam: 'Klapstoelen', aantal: 200 }] }); lijst = r.lijst;
    expect(r.lp.nr).toBe(1); expect(r.lp.plek).toBe(lp.id); expect(r.lp.contact).toBe('Brecht');
    const p = plekkenVan(lijst);
    expect(p).toHaveLength(1); expect(p[0].leveringen.map((l) => l.dag)).toEqual(['2027-01-05', '2027-01-06']);
    expect(leverSamenvatting(lijst)).toBe('1 punt · 1 leverancier');
    // De omschrijving wijzigen geldt voor de hele plek, het moment enkel voor die levering.
    const w = wijzigLeverpunt(lijst, r.lp.id, { naam: 'Hippodroom, graspiste', dag: '2027-01-07' });
    expect(w.map((l) => [l.naam, l.dag])).toEqual([['Hippodroom, graspiste', '2027-01-05'], ['Hippodroom, graspiste', '2027-01-07']]);
    expect(leverGeojson(w, im).punten.features).toHaveLength(1);
    // Een nieuw punt krijgt het volgende nummer, niet nummer 3.
    expect(maakLeverpunt(w, [3, 51]).lp.nr).toBe(2);
  });

  it('voegt leveringen op dezelfde plek automatisch samen', () => {
    const rij = (id, nr, punt, naam, extra = {}) => ({ id, nr, punt, naam, plek: id, items: [], ...extra });
    const lijst = [rij('a', 2, [2.9, 51.2], 'Productie Hippodroom', { foto: 'f.jpg' }), rij('b', 5, [2.90006, 51.2], 'productie hippodroom ', { contact: 'Brecht' }), rij('c', 6, [2.95, 51.2], 'Productie Hippodroom'), rij('d', 7, [2.9, 51.2], '')];
    const uit = voegPlekkenSamen(lijst);
    expect(uit.map((l) => [l.id, l.plek, l.nr])).toEqual([['a', 'a', 2], ['b', 'a', 2], ['c', 'c', 6], ['d', 'd', 7]]);
    expect(uit[1].punt).toEqual([2.9, 51.2]); expect(uit[1].foto).toBe('f.jpg'); expect(uit[0].contact).toBe('Brecht');
    expect(voegPlekkenSamen(uit)).toBe(uit);
  });

  it('stelt de leverancier van de elementen voor', () => {
    expect(leverancierVoorstel(['a', 'b', 'c'], im, elementen)).toBe('Stad Oostende');
    expect(leverancierVoorstel([], im, elementen)).toBe('');
  });

  it('groepeert per leverancier, zonder leverancier achteraan', () => {
    const lijst = [{ id: '1', nr: 1, punt: [0, 0], leverancier: '' }, { id: '2', nr: 2, punt: [0, 0], leverancier: 'Stad Oostende' }, { id: '3', nr: 3, punt: [0, 0], leverancier: 'Bevers' }, { id: '4', nr: 4, punt: [0, 0], leverancier: 'Stad Oostende' }];
    const g = perLeverancier(lijst);
    expect(g.map((x) => [x.naam, x.punten.map((p) => p.nr)])).toEqual([['Bevers', [3]], ['Stad Oostende', [2, 4]], [zonderLev, [1]]]);
    expect(leverSamenvatting(lijst)).toBe('4 punten · 2 leveranciers');
    expect(leverSamenvatting([lijst[0]])).toBe('1 punt');
  });

  it('geeft punten voor de kaart, met lijnen en randen enkel voor het gekozen punt', () => {
    let { lijst, lp: p1 } = maakLeverpunt([], [2.9, 51.21], ['a', 'c']);
    const r = maakLeverpunt(lijst, [2.93, 51.21], ['b']); lijst = r.lijst;
    const alles = leverGeojson(lijst, im, { gekozen: p1.id });
    expect(alles.punten.features.map((f) => f.properties.label)).toEqual(['L1', 'L2']);
    expect(alles.lijnen.features).toHaveLength(2);
    expect(alles.randen.features.map((f) => f.properties.item)).toEqual(['a', 'c']);
    const enkel = leverGeojson(lijst, im, { toon: new Set([r.lp.id]), lijnenVoor: new Set([r.lp.id]) });
    expect(enkel.punten.features).toHaveLength(1);
    expect(enkel.lijnen.features).toHaveLength(1);
    expect(leverGeojson(lijst, im, { toon: new Set() }).punten.features).toHaveLength(0);
  });

  it('kader rond punt en elementen, en de tekst van het moment', () => {
    const { lp } = maakLeverpunt([], [2.95, 51.25], ['a']);
    const k = leverKader(lp, im);
    expect(k[0]).toBeCloseTo(2.91); expect(k[3]).toBeCloseTo(51.25); expect(k[2]).toBeCloseTo(2.95);
    expect(wanneerTekst({ dag: '2027-01-19', uur: '08:00' })).toBe('Di 19 jan, 08:00');
    expect(wanneerTekst({ uur: '08:00' })).toBe('08:00');
    expect(wanneerTekst({})).toBe('');
    expect(ophaalTekst({ ophaal_dag: '2027-02-01', ophaal_uur: '14:00' })).toBe('Ma 1 feb, 14:00');
    expect(ophaalTekst({ dag: '2027-01-19' })).toBe('');
    expect(wanneerTekst({ dag: '2027-01-18', uur: '08:00', uur_tot: '10:00' })).toBe('Ma 18 jan, 08:00–10:00');
    expect(wanneerTekst({ dag: '2027-01-18', dag_tot: '2027-01-20' })).toBe('Ma 18 jan t/m wo 20 jan');
  });
});
