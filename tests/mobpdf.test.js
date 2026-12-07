import { describe, it, expect, vi } from 'vitest';

// De kaart wordt nagebootst: de test gaat over de opbouw van de bladen, niet over de luchtfoto.
vi.mock('maplibre-gl', () => ({
  Map: class {
    constructor() { this.style = { _loaded: true }; }
    isStyleLoaded() { return true; } once() {} on() {} off() {}
    addSource() {} addLayer() {} getSource() { return { setData() {} }; }
    resize() {} jumpTo() {} fitBounds() {} loaded() { return true; } areTilesLoaded() { return true; }
    getCanvas() { return { toDataURL: () => null }; }
    project() { return { x: 300, y: 200 }; } remove() {}
  },
}));
vi.mock('../components/maps/kaartwerker', () => ({}));
vi.mock('../components/maps/ondergronden', () => ({ basisStijl: () => ({}), registreerProtocollen: () => {}, bronvermelding: () => 'Bron' }));

globalThis.document = globalThis.document || { createElement: () => ({ style: {}, remove() {} }), body: { appendChild() {} } };

import { mobiliteitPdf } from '../components/maps/mobPdf';

describe('mobiliteits-PDF', () => {
  it('maakt een overzicht, een blad per zone, een blad per parking en materiaallijsten', async () => {
    const vlak = (id, x, mob) => ({ id, naam: id, laag_id: 'l', geometrie: { type: 'Polygon', coordinates: [[[x, 51], [x + 0.001, 51], [x + 0.001, 51.001], [x, 51.001], [x, 51]]] }, velden: { mob: { soort: 'parking', ...mob } } });
    const hek = { id: 'h1', laag_id: 'l', element_id: 'e1', soort: 'element', geometrie: { type: 'LineString', coordinates: [[3.0002, 51.0002], [3.0006, 51.0002]] }, velden: { herkomst: 'Hekkenboer' } };
    const plan = { naam: 'Testplan', instellingen: { mobiliteit: {
      dagen: [{ id: 'za', naam: 'Zaterdag' }, { id: 'zo', naam: 'Zondag' }],
      groepen: [{ id: 'r', naam: 'Rood', kleur: '#C62828', afrit: 'e40 afrit 5' }, { id: 'b', naam: 'Blauw', kleur: '#2D7DD2' }],
      los: [{ id: 'x', naam: 'Straatparkeren', mob: { groep: 'b', plaatsen: 50, status: 'tbc' } }],
    } } };
    const items = [vlak('P1', 3, { groep: 'r', plaatsen: 100, type: 'Park & Shuttle', dagen: { za: { open: false }, zo: { uren: '08u-21u' } } }), vlak('P2', 3.01, { groep: 'r' }), vlak('P3', 3.02, { groep: 'b', plaatsen: 20, telt: 'bussen' }), hek];
    const lagenMap = new Map([['l', { id: 'l', naam: 'MOB Parkings' }]]);
    const elementenMap = new Map([['e1', { id: 'e1', naam: 'Herashek', categorie: 'Hekken en afsluitingen', tekenwijze: 'lijn', eenheid_m: 3.5 }]]);
    const { doc, bladen } = await mobiliteitPdf({ plan, items, lagenMap, elementenMap, contact: true });
    // overzicht + 2 zonebladen + 4 parkingbladen (drie getekend, één nog te tekenen) + eventuele materiaalbladen
    expect(bladen).toBeGreaterThanOrEqual(7);
    expect(doc.getNumberOfPages()).toBe(bladen);
    expect(doc.output('arraybuffer').byteLength).toBeGreaterThan(3000);
    if (process.env.MOBPDF_UIT) (await import('node:fs')).writeFileSync(process.env.MOBPDF_UIT, Buffer.from(doc.output('arraybuffer')));
  }, 30000);
});
