import { describe, it, expect } from 'vitest';
import { mobBerekening, groepenUitLagen } from '../components/maps/mobiliteit';

const auto = { id: 'auto', naam: 'Wagen SUV', categorie: 'Vervoer', tekenwijze: 'schaal', eigenschappen: { tags: ['voertuig'] } };
const rek = { id: 'rek', naam: 'Fietsenrek 3 m', categorie: 'Fietsenstalling', tekenwijze: 'schaal', eigenschappen: { fietsen_per_stuk: 20 } };
const vak = [[[3, 51], [3.001, 51], [3.001, 51.0005], [3, 51.0005], [3, 51]]]; // ± 70 × 55 m

describe('mobiliteit', () => {
  it('parking: schatting uit de oppervlakte, daarna de getelde wagens', () => {
    const plan = { instellingen: { mobiliteit: { groepen: [{ id: 'vip', naam: 'VIP', kleur: '#000', nodig: 5, laag_ids: [] }] } } };
    const pk = { id: 'p', soort: 'rechthoek', geometrie: { type: 'Polygon', coordinates: vak }, velden: { mob: { soort: 'parking', groep: 'vip' } } };
    let r = mobBerekening({ plan, items: [pk], lagenMap: new Map(), elementenMap: new Map([['auto', auto]]) });
    expect(r.parkings[0].bron).toBe('geschat');
    expect(r.parkings[0].geschat).toBeGreaterThan(100);
    const wagens = [1, 2, 3].map((n) => ({ id: `w${n}`, element_id: 'auto', soort: 'element', geometrie: { type: 'Point', coordinates: [3.0001 * 1 + n * 0.0001, 51.0002] }, parameters: {} }));
    r = mobBerekening({ plan, items: [pk, ...wagens], lagenMap: new Map(), elementenMap: new Map([['auto', auto]]) });
    expect(r.parkings[0].plaatsen).toBe(3);
    expect(r.groepen[0].tekort).toBe(2);
  });
  it('shuttle: personen per uur', () => {
    const sh = { id: 's', soort: 'lijn', geometrie: { type: 'LineString', coordinates: [[3, 51], [3.01, 51]] }, velden: { mob: { soort: 'shuttle', rittijd: 10, bussen: 3, zitplaatsen: 80, wachttijd: 5 } } };
    const r = mobBerekening({ plan: {}, items: [sh], lagenMap: new Map(), elementenMap: new Map() });
    expect(r.shuttles[0].omloop).toBe(30);
    expect(r.perUur).toBe(480); // 3 × 80 × 2 ritten per uur
  });
  it('fiets en groepen uit lagen', () => {
    const r = mobBerekening({ plan: {}, items: [{ id: 'r', element_id: 'rek', soort: 'element', geometrie: { type: 'Point', coordinates: [3, 51] }, parameters: {} }], lagenMap: new Map(), elementenMap: new Map([['rek', rek]]) });
    expect(r.fietsen).toBe(20);
    const g = groepenUitLagen([{ id: 'l1', naam: 'MOB Parkings geel' }, { id: 'l2', naam: 'MOB Bussen' }]);
    expect(g.length).toBe(1);
    expect(g[0].kleur).toBe('#EAB308');
  });
});

describe('parkeerrij langs een lijn', () => {
  it('telt per wagen, ook als de lijn half buiten de parking loopt', () => {
    const pk = { id: 'p', soort: 'rechthoek', geometrie: { type: 'Polygon', coordinates: vak }, velden: { mob: { soort: 'parking' } } };
    // Lijn van 100 m langs de onderkant, van binnen de parking tot ver erbuiten: ± de helft van de wagens staat erin.
    const rij = { id: 'r', element_id: 'auto', soort: 'element', laag_id: 'L', geometrie: { type: 'LineString', coordinates: [[3.0002, 51.0002], [3.0016, 51.0002]] }, parameters: { parkeerlijn: true, parkeren: 'haaks', tussen: 0.5, kant: 'links', afstand: 0.3, stuk_l: 4.5, stuk_w: 2 } };
    const plan = { instellingen: { mobiliteit: { groepen: [{ id: 'g', naam: 'G', kleur: '#000', nodig: null, laag_ids: ['L'] }] } } };
    const r = mobBerekening({ plan, items: [pk, rij], lagenMap: new Map(), elementenMap: new Map([['auto', auto]]) });
    const totaal = r.parkings[0].geteld + r.groepen[0].los;
    expect(totaal).toBeGreaterThan(30);
    expect(r.parkings[0].geteld).toBeGreaterThan(15);
    expect(r.groepen[0].los).toBeGreaterThan(10);
  });
});
