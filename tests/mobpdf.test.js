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
import { routeTekst, afstandTekst } from '../components/maps/routeBeschrijving';

// Echte uitvoer van de routedienst voor de Aanrijroute Oranje (ingekort tot wat de tekst nodig heeft).
const STAPPEN = [
  { distance: 2367, name: 'Oostendse Baan', ref: 'N33', maneuver: { type: 'depart', location: [2.9368, 51.16] } },
  { distance: 3589, name: 'Torhoutsesteenweg', ref: 'N33', maneuver: { type: 'new name', modifier: 'straight', location: [2.9026, 51.181] } },
  { distance: 56, name: 'Torhoutsesteenweg', ref: 'N33', maneuver: { type: 'fork', modifier: 'slight right', location: [2.9, 51.2] } },
  { distance: 41, name: 'Torhoutsesteenweg', ref: 'N33', maneuver: { type: 'roundabout', modifier: 'slight right', exit: 2, location: [2.9, 51.201] } },
  { distance: 384, name: 'Torhoutsesteenweg', ref: 'N33', maneuver: { type: 'exit roundabout', modifier: 'right', exit: 2, location: [2.9, 51.202] } },
  { distance: 0, name: 'Torhoutsesteenweg', ref: 'N33', maneuver: { type: 'arrive', modifier: 'right', location: [2.9048, 51.2077] } },
];

describe('routebeschrijving', () => {
  it('vat samen zoals een routeplanner: naamswissel bij de vorige stap, rotonde als één stap', () => {
    const st = routeTekst(STAPPEN);
    expect(st.map((x) => x.tekst)).toEqual(['Vertrek', 'Houd rechts aan op de splitsing', 'Rotonde: neem de 2e afslag', 'Aankomst']);
    expect(st[0].m).toBe(5956);
    expect(st[0].weg).toBe('Oostendse Baan (N33), verder Torhoutsesteenweg (N33)');
    expect(st[2].m).toBe(425);
    expect(afstandTekst(5956)).toBe('6 km');
    expect(afstandTekst(425)).toBe('430 m');
  });
  it('voegt een heel kort stukje bij de volgende aanwijzing', () => {
    const st = routeTekst([{ distance: 500, name: 'A', maneuver: { type: 'depart' } }, { distance: 12, name: 'B', maneuver: { type: 'turn', modifier: 'left' } }, { distance: 300, name: 'C', maneuver: { type: 'turn', modifier: 'right' } }, { distance: 0, name: 'C', maneuver: { type: 'arrive' } }]);
    expect(st.map((x) => x.tekst)).toEqual(['Vertrek', 'Sla links af, daarna meteen rechts af', 'Aankomst']);
  });
});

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
    items.push({ id: 'ar', naam: 'Aanrijroute Rood', laag_id: 'l', soort: 'lijn', geometrie: { type: 'LineString', coordinates: [[2.99, 50.99], [3, 51]] }, velden: { mob: { soort: 'aanrijroute', groep: 'r' } } });
    globalThis.fetch = async () => ({ json: async () => ({ code: 'Ok', routes: [{ distance: 1400, legs: [{ steps: STAPPEN }] }] }) });
    const lagenMap = new Map([['l', { id: 'l', naam: 'MOB Parkings' }]]);
    const elementenMap = new Map([['e1', { id: 'e1', naam: 'Herashek', categorie: 'Hekken en afsluitingen', tekenwijze: 'lijn', eenheid_m: 3.5 }]]);
    const { doc, bladen } = await mobiliteitPdf({ plan, items, lagenMap, elementenMap, contact: true, routes: true });
    // overzicht + 2 zonebladen + 4 parkingbladen (drie getekend, één nog te tekenen) + eventuele materiaalbladen
    expect(bladen).toBeGreaterThanOrEqual(7);
    expect(doc.getNumberOfPages()).toBe(bladen);
    expect(doc.output('arraybuffer').byteLength).toBeGreaterThan(3000);
    if (process.env.MOBPDF_UIT) (await import('node:fs')).writeFileSync(process.env.MOBPDF_UIT, Buffer.from(doc.output('arraybuffer')));
  }, 30000);
});
