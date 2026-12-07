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

describe('mobiliteit: delen, dagen en materiaal', () => {
  const nadar = { id: 'nadar', naam: 'Nadar', categorie: 'Hekken en afsluitingen', tekenwijze: 'lijn', eenheid_m: 2.5, eigenschappen: {} };
  const mast = { id: 'mast', naam: 'Lichtmast', categorie: 'Elektriciteit', tekenwijze: 'schaal', eigenschappen: {} };
  const vakB = [[[3.002, 51], [3.003, 51], [3.003, 51.0005], [3.002, 51.0005], [3.002, 51]]];
  const pk = (id, co, mob = {}) => ({ id, soort: 'rechthoek', naam: `Parking ${id}`, geometrie: { type: 'Polygon', coordinates: co }, velden: { mob: { soort: 'parking', ...mob } } });
  const lagenMap = new Map([['mh', { id: 'mh', naam: 'MOB hekwerk', map: 'Mobiliteit' }], ['x', { id: 'x', naam: 'Plan' }]]);
  const elementenMap = new Map([['nadar', nadar], ['mast', mast]]);
  const plan = { instellingen: { mobiliteit: { dagen: [{ id: 'za', naam: 'Zaterdag' }, { id: 'zo', naam: 'Zondag' }] } } };

  it('twee delen tellen als één parking; per dag kan een deel dicht zijn of een ander aantal hebben', () => {
    const items = [pk('a', vak, { plaatsen: 100, dagen: { zo: { plaatsen: 60 } } }), pk('b', vakB, { plaatsen: 50, deel_van: 'a', dagen: { zo: { open: false } } })];
    let r = mobBerekening({ plan, items, lagenMap, elementenMap });
    expect(r.parkings.length).toBe(1);
    expect(r.parkings[0].plaatsen).toBe(150);
    expect(r.parkingVan.get('b')).toBe(r.parkings[0]);
    r = mobBerekening({ plan, items, lagenMap, elementenMap, dag: 'zo' });
    expect(r.parkings[0].plaatsen).toBe(60);
    expect(r.parkings[0].delen[1].dicht).toBe(true);
    expect(mobBerekening({ plan, items, lagenMap, elementenMap, dag: 'bestaat-niet' }).parkings[0].plaatsen).toBe(150);
  });

  it('materiaal hoort vanzelf bij de parking ernaast, met de hand bij een andere, en anders nergens', () => {
    const lijn = (id, co, extra = {}) => ({ id, element_id: 'nadar', soort: 'element', laag_id: 'mh', geometrie: { type: 'LineString', coordinates: co }, parameters: {}, ...extra });
    const items = [pk('a', vak), pk('b', vakB),
      lijn('rand', [[3, 51.00052], [3.001, 51.00052]]),            // ± 2 m boven a, er niet in
      lijn('ver', [[3.01, 51.01], [3.0101, 51.01]]),                // ver weg
      lijn('hand', [[3.01, 51.02], [3.0101, 51.02]], { velden: { mob_bij: 'b' } }),
      lijn('geen', [[3.0002, 51.0002], [3.0004, 51.0002]], { velden: { mob_bij: 'geen' } }),
      { id: 'm1', element_id: 'mast', soort: 'element', laag_id: 'x', geometrie: { type: 'Point', coordinates: [3.0005, 51.0002] }, parameters: {} }, // niet in een MOB-laag
    ];
    const r = mobBerekening({ plan, items, lagenMap, elementenMap });
    const a = r.parkings.find((p) => p.it.id === 'a'); const b = r.parkings.find((p) => p.it.id === 'b');
    expect(a.materiaal.map((m) => m.ids).flat()).toEqual(['rand']);
    expect(a.materiaal[0].stuks).toBeGreaterThan(20);
    expect(Math.round(a.materiaal[0].meter)).toBeGreaterThan(60);
    expect(b.materiaal[0].ids).toEqual(['hand']);
    expect(r.bijVan.get('hand').hand).toBe(true);
    expect(r.materiaalLos[0].ids).toEqual(['ver']);
    expect(r.bijVan.get('geen').parking).toBe(null);
    expect(r.materiaalTotaal[0].ids.length).toBe(4);
  });
});

describe('mobiliteit: aanrijroutes per zone en per dag', () => {
  it('een parking volgt de route van haar zone op de gekozen dag, of haar eigen route', () => {
    const plan = { instellingen: { mobiliteit: { groepen: [{ id: 'rood', naam: 'Rood', kleur: '#A52714' }], dagen: [{ id: 'za', naam: 'Zaterdag' }, { id: 'zo', naam: 'Zondag' }] } } };
    const lijn = (id, mob) => ({ id, soort: 'lijn', naam: id, geometrie: { type: 'LineString', coordinates: [[3, 51], [3.01, 51]] }, velden: { mob } });
    const pk = (id, mob) => ({ id, soort: 'vlak', geometrie: { type: 'Polygon', coordinates: vak }, velden: { mob: { soort: 'parking', groep: 'rood', ...mob } } });
    const items = [pk('a', {}), pk('b', { route: 'eigen' }), lijn('za-route', { soort: 'aanrijroute', groep: 'rood', op: ['za'] }), lijn('zo-route', { soort: 'aanrijroute', groep: 'rood', op: ['zo'] }), lijn('eigen', { soort: 'aanrijroute' }), lijn('sh', { soort: 'shuttle', groep: 'rood', op: ['zo'] })];
    const arg = { plan, items, lagenMap: new Map(), elementenMap: new Map() };
    let r = mobBerekening({ ...arg, dag: 'za' });
    expect(r.parkings.find((p) => p.it.id === 'a').routes.map((x) => x.it.id)).toEqual(['za-route']);
    expect(r.parkings.find((p) => p.it.id === 'b').routes.map((x) => x.it.id)).toEqual(['eigen']);
    expect(r.shuttles.length).toBe(0);
    r = mobBerekening(arg);
    expect(r.parkings.find((p) => p.it.id === 'a').routes.length).toBe(2);
    expect(r.groepen[0].shuttles.length).toBe(1);
  });
});

describe('mobiliteit: één aantal voor alle delen', () => {
  it('plaatsen_samen op het hoofdvlak gaat voor op de som', () => {
    const vakB = [[[3.002, 51], [3.003, 51], [3.003, 51.0005], [3.002, 51.0005], [3.002, 51]]];
    const items = [{ id: 'a', soort: 'vlak', geometrie: { type: 'Polygon', coordinates: vak }, velden: { mob: { soort: 'parking', plaatsen_samen: 249 } } }, { id: 'b', soort: 'vlak', geometrie: { type: 'Polygon', coordinates: vakB }, velden: { mob: { soort: 'parking', deel_van: 'a' } } }];
    const r = mobBerekening({ plan: {}, items, lagenMap: new Map(), elementenMap: new Map() });
    expect(r.parkings[0].plaatsen).toBe(249);
    expect(r.plaatsen).toBe(249);
  });
});

describe('mobiliteit: focus op één parking en omschrijving voor de export', () => {
  it('parkingFocus geeft de delen, wagens, het materiaal en de route', async () => {
    const { parkingFocus, mobOmschrijving } = await import('../components/maps/mobiliteit');
    const nadar = { id: 'nadar', naam: 'Nadar', categorie: 'Hekken en afsluitingen', tekenwijze: 'lijn', eenheid_m: 2.5, eigenschappen: {} };
    const plan = { instellingen: { mobiliteit: { groepen: [{ id: 'rood', naam: 'Rood', kleur: '#A52714' }], dagen: [{ id: 'zo', naam: 'Zondag' }] } } };
    const items = [
      { id: 'a', soort: 'vlak', naam: 'Parking A', geometrie: { type: 'Polygon', coordinates: vak }, velden: { mob: { soort: 'parking', groep: 'rood', plaatsen: 100 } } },
      { id: 'w', element_id: 'auto', soort: 'element', geometrie: { type: 'Point', coordinates: [3.0005, 51.0002] }, parameters: {} },
      { id: 'h', element_id: 'nadar', soort: 'element', laag_id: 'mh', geometrie: { type: 'LineString', coordinates: [[3.0002, 51.0001], [3.0006, 51.0001]] }, parameters: {} },
      { id: 'r', soort: 'lijn', naam: 'Route rood', geometrie: { type: 'LineString', coordinates: [[3, 51], [3.01, 51]] }, velden: { mob: { soort: 'aanrijroute', groep: 'rood', op: ['zo'] } } },
      { id: 'x', element_id: 'nadar', soort: 'element', laag_id: 'mh', geometrie: { type: 'LineString', coordinates: [[3.02, 51.02], [3.0201, 51.02]] }, parameters: {} },
    ];
    const r = mobBerekening({ plan, items, lagenMap: new Map([['mh', { id: 'mh', naam: 'MOB Hekwerken' }]]), elementenMap: new Map([['auto', auto], ['nadar', nadar]]) });
    expect([...parkingFocus(r, 'a')].sort()).toEqual(['a', 'h', 'r', 'w']);
    // een vlag 60 m naast de parking telt niet als materiaal, maar blijft bij de focus wel in kleur
    const r2 = mobBerekening({ plan, items: [...items, { id: 'v', element_id: 'nadar', soort: 'element', laag_id: 'mh', geometrie: { type: 'Point', coordinates: [3.0005, 51.00105] }, parameters: {} }], lagenMap: new Map([['mh', { id: 'mh', naam: 'MOB Hekwerken' }]]), elementenMap: new Map([['auto', auto], ['nadar', nadar]]) });
    expect(r2.parkings[0].materiaal.flatMap((m) => m.ids)).toEqual(['h']);
    expect(parkingFocus(r2, 'a').has('v')).toBe(true);
    const { zoneFocus } = await import('../components/maps/mobiliteit');
    expect(zoneFocus(r2, 'rood').has('v')).toBe(true);
    expect(zoneFocus(r2, 'rood').has('x')).toBe(false);
    expect(parkingFocus(r, 'x')).toBe(null);
    const t = mobOmschrijving(items[0], r, null);
    expect(t).toContain('Zone: Rood'); expect(t).toContain('Plaatsen: 100'); expect(t).toContain('Aanrijroute: Route rood'); expect(t).toContain('Nadar');
    expect(mobOmschrijving(items[3], r, null)).toContain('Geldt op: Zondag');
    expect(mobOmschrijving(items[2], r, nadar)).toContain('Hoort bij: Parking A');
  });
});

describe('mobiliteit: op elke dag dicht', () => {
  it('telt niet mee in het totaal bij "Alle"', () => {
    const plan = { instellingen: { mobiliteit: { dagen: [{ id: 'za', naam: 'Zaterdag' }, { id: 'zo', naam: 'Zondag' }] } } };
    const vakB = [[[3.002, 51], [3.003, 51], [3.003, 51.0005], [3.002, 51.0005], [3.002, 51]]];
    const pk = (id, co, mob) => ({ id, soort: 'vlak', geometrie: { type: 'Polygon', coordinates: co }, velden: { mob: { soort: 'parking', ...mob } } });
    const items = [pk('a', vak, { plaatsen: 100 }), pk('b', vakB, { plaatsen: 50, dagen: { za: { open: false }, zo: { open: false } } })];
    const r = mobBerekening({ plan, items, lagenMap: new Map(), elementenMap: new Map() });
    expect(r.plaatsen).toBe(100);
    expect(r.parkings.find((p) => p.it.id === 'b').dicht).toBe(true);
    // één dag dicht telt bij "Alle" wel mee
    const items2 = [items[0], pk('b', vakB, { plaatsen: 50, dagen: { za: { open: false } } })];
    expect(mobBerekening({ plan, items: items2, lagenMap: new Map(), elementenMap: new Map() }).plaatsen).toBe(150);
  });
});

describe('eventzone en ingangen', () => {
  it('koppelt een ingang aan de eventzone waar ze bij ligt en een parking aan haar ingang', () => {
    const vlak = (id, x, soort, extra = {}) => ({ id, naam: id, laag_id: 'l', geometrie: { type: 'Polygon', coordinates: [[[x, 51], [x + 0.001, 51], [x + 0.001, 51.001], [x, 51.001], [x, 51]]] }, velden: { mob: { soort, ...extra } } });
    const items = [
      vlak('ez', 3, 'eventzone'),
      { id: 'in1', naam: 'Ingang Noord', laag_id: 'l', geometrie: { type: 'Point', coordinates: [3.0005, 51.001] }, velden: { mob: { soort: 'ingang', voor: 'Publiek' } } },
      vlak('p1', 3.01, 'parking', { ingang: 'in1', plaatsen: 10 }),
      vlak('p2', 3.02, 'parking', { plaatsen: 10 }),
    ];
    const r = mobBerekening({ plan: { instellingen: {} }, items, lagenMap: new Map([['l', { id: 'l', naam: 'MOB Parkings' }]]), elementenMap: new Map() });
    expect(r.eventzones[0].ingangen.map((x) => x.naam)).toEqual(['Ingang Noord']);
    expect(r.parkingVan.get('p1').ingang.naam).toBe('Ingang Noord');
    expect(r.parkingVan.get('p2').ingang).toBeNull(); // koppelen hoeft niet
  });
});

describe('parking uit de fiche, nog niet getekend', () => {
  it('telt mee met het opgegeven aantal en volgt de dagen', () => {
    const plan = { instellingen: { mobiliteit: { dagen: [{ id: 'za', naam: 'Zaterdag' }, { id: 'zo', naam: 'Zondag' }], groepen: [{ id: 'g1', naam: 'Rood', kleur: '#c00' }], los: [{ id: 'a1', naam: 'Straatparkeren', mob: { groep: 'g1', plaatsen: 80, dagen: { za: { open: false } } } }] } } };
    const reken = (dag) => mobBerekening({ plan, items: [], lagenMap: new Map(), elementenMap: new Map(), dag });
    const zo = reken('zo'); const za = reken('za');
    expect(zo.parkings).toHaveLength(1);
    expect(zo.parkings[0].los).toBe('a1');
    expect(zo.groepen[0].parkings[0].naam).toBe('Straatparkeren');
    expect(zo.plaatsen).toBe(80);
    expect(za.parkings[0].dicht).toBe(true);
    expect(za.plaatsen).toBe(0);
  });
});

describe('status van een parking', () => {
  it('telt TBC apart', () => {
    const plan = { instellingen: { mobiliteit: { los: [{ id: 'a', naam: 'A', mob: { plaatsen: 100 } }, { id: 'b', naam: 'B', mob: { plaatsen: 40, status: 'tbc' } }] } } };
    const r = mobBerekening({ plan, items: [], lagenMap: new Map(), elementenMap: new Map() });
    expect(r.plaatsen).toBe(140);
    expect(r.plaatsenTbc).toBe(40);
  });
});

describe('andere functie op een dag', () => {
  it('telt de parking die dag als bussen in een andere zone', () => {
    const plan = { instellingen: { mobiliteit: { dagen: [{ id: 'za', naam: 'Zaterdag' }, { id: 'zo', naam: 'Zondag' }], groepen: [{ id: 'acc', naam: 'Accreditatie' }, { id: 'bus', naam: 'Bussen' }],
      los: [{ id: 'n', naam: 'Northlaan', mob: { groep: 'acc', plaatsen: 60, doelgroep: 'Accreditatie', dagen: { zo: { telt: 'bussen', groep: 'bus', doelgroep: 'Supportersbussen', plaatsen: 20 } } } }] } } };
    const reken = (dag) => mobBerekening({ plan, items: [], lagenMap: new Map(), elementenMap: new Map(), dag });
    const za = reken('za'); const zo = reken('zo');
    expect(za.plaatsen).toBe(60);
    expect(za.groepen.find((g) => g.id === 'acc').parkings).toHaveLength(1);
    expect(zo.plaatsen).toBe(0); // bussen tellen niet bij de wagens
    expect(zo.groepen.find((g) => g.id === 'bus').parkings[0].mob.doelgroep).toBe('Supportersbussen');
    expect(zo.groepen.find((g) => g.id === 'acc').parkings).toHaveLength(0);
    expect(reken(null).groepen.find((g) => g.id === 'acc').parkings).toHaveLength(1); // zonder dag: de gewone functie
  });
});
