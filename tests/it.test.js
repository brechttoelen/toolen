import { describe, it, expect } from 'vitest';
import { itBerekening, apsOpLijn, itSoort, itCijfers } from '../components/maps/it';
import { TECHNIEK, inTechniek, laatsteTechniek } from '../components/maps/werkruimtes';

const pt = (id, soort, lng, lat, it = {}) => ({ id, naam: id, geometrie: { type: 'Point', coordinates: [lng, lat] }, velden: { it: { soort, ...it } } });
const lijn = (id, soort, coords, it = {}) => ({ id, naam: id, geometrie: { type: 'LineString', coordinates: coords }, velden: { it: { soort, ...it } } });
// ~0,0009 graad lengte ≈ 100 m op 51° NB? Neem een lijn op de evenaar: 0,0009° ≈ 100 m.
describe('IT', () => {
  it('telt AP\'s langs een lijn om de 20 m, begin en einde inbegrepen', () => {
    const l = lijn('l', 'aplijn', [[0, 0], [0.0009, 0]]);
    expect(apsOpLijn(l)).toBe(6);
    expect(apsOpLijn({ ...l, velden: { it: { soort: 'aplijn', om: 50 } } })).toBe(3);
  });
  it('hangt AP\'s en camera\'s aan de dichtstbijzijnde box, tenzij gekozen', () => {
    const items = [
      pt('b1', 'box', 0, 0, { nr: 2 }), pt('b2', 'box', 1, 0, { nr: 1, status: 'optie' }),
      pt('a1', 'ap', 0.0001, 0), pt('c1', 'camera', 0.9999, 0), pt('c2', 'camera', 0.0001, 0, { status: 'optie' }),
      pt('a2', 'ap', 0.0001, 0, { box: 'b2' }),
      lijn('k', 'kabel', [[0, 0], [0.0009, 0]]),
      { id: 'x', geometrie: { type: 'Point', coordinates: [0, 0] }, velden: {} },
    ];
    const r = itBerekening(items);
    expect(r.boxen.map((b) => b.id)).toEqual(['b2', 'b1']);
    const [b2, b1] = r.boxen;
    expect(b1.aps).toBe(1); expect(b2.aps).toBe(1);
    expect(b1.cams.map((c) => c.id)).toEqual(['c2']); expect(b1.camOptie).toBe(1);
    expect(b2.cams.map((c) => c.id)).toEqual(['c1']); expect(b2.status).toBe('optie');
    expect(b1.kabel).toBe(100);
    expect(r.totaal).toMatchObject({ boxen: 2, aps: 2, cams: 1, camOptie: 1, kabel: 100 });
    expect(itCijfers(r)).toBe("2 netwerkboxen · 2 AP's · 1 camera's + 1 optie · 100 m kabel");
  });
  it('telt zonder box apart', () => {
    const r = itBerekening([pt('a', 'ap', 0, 0)]);
    expect(r.boxen).toEqual([]); expect(r.zonder.aps).toBe(1); expect(r.totaal.aps).toBe(1);
  });
  it('herkent enkel IT-items', () => {
    expect(itSoort(pt('a', 'camera', 0, 0))).toBe('camera');
    expect(itSoort({ velden: { it: { soort: 'iets' } } })).toBe(null);
  });
  it('Techniek groepeert Stroom, Water en IT', () => {
    expect(TECHNIEK.leden).toEqual(['stroom', 'water', 'it']);
    expect(inTechniek('water')).toBe(true); expect(inTechniek('plan')).toBe(false);
    expect(laatsteTechniek((id) => id !== 'stroom')).toBe('water');
  });
});

import { lijstUitPlan } from '../components/fiche/LeverficheDeel';
describe('Materiaallijst uit het plan', () => {
  it('maakt per netwerkbox regels en telt de rest per soort', () => {
    const r = lijstUitPlan([pt('b', 'box', 0, 0, { nr: 3 }), pt('a', 'ap', 0.0001, 0), pt('c', 'camera', 0.0001, 0, { status: 'optie' }), { id: 'x', naam: 'Hek', element: 'Heras', geometrie: { type: 'Point', coordinates: [0, 0] } }]);
    expect(r.map((x) => [x.wat, x.aantal, x.opmerking])).toEqual([['Netwerkbox', 1, ''], ['Access point', 1, ''], ['Camera', 0, '+ 1 optie'], ['Heras', 1, '']]);
  });
});
