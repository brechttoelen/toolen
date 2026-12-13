import { describe, it, expect } from 'vitest';
import { parcoursRollen } from '../components/maps/parcoursrol';
import { brugVakken, stellingAfgeleid } from '../components/maps/stellingbouw';
import { hoekBijZoom, camerasVan, cameraBeeld, cameraGeojson, lensBeeld, cameraScene, verticaleHoek, naastLijn } from '../components/maps/inbeeldcamera';

const KX = Math.cos((51 * Math.PI) / 180) * 111320; const KY = 110540;
const p = (x, y) => [4 + x / KX, 51 + y / KY];
const lijn = (id, a, b, extra = {}) => ({ id, geometrie: { type: 'LineString', coordinates: [p(...a), p(...b)] }, ...extra });
const em = new Map([
  ['hek', { id: 'hek', tekenwijze: 'lijn', categorie: 'Hekken', naam: 'Nadar' }],
  ['cam', { id: 'cam', naam: 'Camera', eigenschappen: { tvcamera: { opstelling: 'statief' } } }],
  ['cs', { id: 'cs', naam: 'Camerastelling 2 × 2 m · h 3,0 m', hoogte_m: 3, eigenschappen: { tags: ['camerastelling'] } }],
  ['tent', { id: 'tent', naam: 'Tent', hoogte_m: 4.6 }], ['bak', { id: 'bak', naam: 'Bak', hoogte_m: 1 }],
]);
const inst = { afstand: 15, hoek: 25, partners: [{ id: 'eth', naam: 'Ethias', kleur: '#1D4ED8' }, { id: 'tel', naam: 'Telenet', kleur: '#FACC15' }] };
const parcours = lijn('par', [0, 0], [100, 0], { velden: { parcours: { rol: 'parcours', hoofd: true } } });
const hek = lijn('n1', [0, 4], [100, 4], { element_id: 'hek', velden: { parcours: { doeken: [{ p: 'eth', van: 20, tot: 40, zijde: 'parcours' }, { p: 'tel', van: 20, tot: 40, zijde: 'publiek' }] } } });
const camera = (x, y, extra = {}) => ({ id: 'c1', naam: 'CAM 1', element_id: 'cam', geometrie: { type: 'Point', coordinates: p(x, y) }, parameters: { rot: 0 }, velden: { tvcamera: { lens: '14x' } }, ...extra });
const vlak = (id, el, x0, y0, x1, y1) => ({ id, element_id: el, geometrie: { type: 'Polygon', coordinates: [[p(x0, y0), p(x1, y0), p(x1, y1), p(x0, y1), p(x0, y0)]] } });
const beeld = (items) => { const r = parcoursRollen({ items, lagen: [], elementenMap: em, inst }); return cameraBeeld({ r, items, elementenMap: em }); };

describe('inbeeldcamera', () => {
  it('leest de camera met lens, hoogte en richting', () => {
    const c = camerasVan([camera(30, -10)], em)[0];
    expect(c).toMatchObject({ id: 'c1', lens: '14x', hoek: 96.3, bereik: 80, soort: 'los' });
    expect(c.h).toBeCloseTo(1.45, 2); expect(c.richting).toBeCloseTo(0, 3);
    const eigen = camerasVan([camera(30, -10, { velden: { tvcamera: { lens: '86x', richting: 90, hoek: 12, bereik: 40 } } })], em)[0];
    expect(eigen).toMatchObject({ hoek: 12, bereik: 40, richtingEigen: true }); expect(eigen.richting).toBeCloseTo(90, 3);
    const opStelling = camerasVan([{ id: 's', element_id: 'cs', geometrie: { type: 'Point', coordinates: p(0, 0) }, velden: { tvcamera: { lens: '86x' } } }], em)[0];
    expect(opStelling.h).toBeCloseTo(4.45, 2); expect(lensBeeld('86x').bereik).toBe(250); expect(lensBeeld('96x')).toMatchObject({ hoek: 54.6, zoom: 96, bereik: 250, schatting: true }); expect(lensBeeld('96x').tele).toBeCloseTo(0.62, 2); expect(lensBeeld('12x').hoek).toBe(96.3);
    expect(lensBeeld('14x')).toMatchObject({ hoek: 96.3, tele: 9.1, zoom: 14 }); expect(hoekBijZoom(96.3, 14)).toBeCloseTo(9.1, 1); expect(hoekBijZoom(54.6, 1)).toBeCloseTo(54.6, 5);
  });
  it('telt de doeken aan de kant van de camera die binnen de beeldhoek vallen', () => {
    const b = beeld([parcours, hek, camera(30, -10)]);
    expect(b.cams[0].inBeeld).toEqual({ eth: 20 }); // vier vakken van 5 m binnen 96° (14x in groothoek); de publiekskant kijkt weg
    expect(b.perPartner).toEqual({ eth: 20 }); expect(b.totaal).toBe(20);
    expect(beeld([parcours, hek, camera(30, 20, { parameters: { rot: 180 } })]).totaal).toBe(0); // van de publiekskant: doeken hangen enkel aan de parcourskant
    expect(beeld([parcours, hek, camera(30, -10, { parameters: { rot: 180 } })]).totaal).toBe(0); // kijkt weg
  });
  it('een tent neemt het beeld weg, een lage bak niet, en het kijkveld stopt op de tent', () => {
    const vrij = beeld([parcours, hek, camera(30, -10)]);
    const metTent = beeld([parcours, hek, camera(30, -10), vlak('t', 'tent', 20, -6, 40, -2)]);
    expect(metTent.totaal).toBe(0);
    const ver = (res) => Math.max(...res.cams[0].veld.coordinates[0].map((c) => (c[1] - 51) * KY));
    // Een lage camera (lens op 1,45 m) kijkt niet over een nadar van 1,10 m: het veld stopt op de lijn (4 m).
    expect(ver(vrij)).toBeCloseTo(4, 0); expect(ver(metTent)).toBeLessThan(-5.5);
    // Een camera op een stelling van 3 m (lens op 4,45 m) filmt over de nadar heen.
    const hoog = beeld([parcours, hek, { id: 's', element_id: 'cs', geometrie: { type: 'Point', coordinates: p(30, -10) }, parameters: { rot: 0 }, velden: { tvcamera: { lens: '14x' } } }]);
    expect(Math.max(...hoog.cams[0].veld.coordinates[0].map((c) => (c[1] - 51) * KY))).toBeGreaterThan(60);
    expect(beeld([parcours, hek, camera(30, -10), vlak('b', 'bak', 20, -8, 40, -7)]).totaal).toBe(20);
    const f = cameraGeojson(vrij, 'c1');
    expect(f.map((x) => x.properties.soort)).toEqual(['veld', 'camera']); expect(f[0].properties.gekozen).toBe(1);
  });
  it('maakt de scene voor het camerabeeld: parcours, hekken, doeken, objecten en renners binnen bereik', () => {
    const items = [parcours, hek, camera(30, -10), vlak('t', 'tent', 60, 8, 70, 18), vlak('ver', 'tent', 900, 0, 910, 10)];
    const r = parcoursRollen({ items, lagen: [], elementenMap: em, inst });
    const cam = camerasVan(items, em)[0];
    const s = cameraScene({ cam, r, items, elementenMap: em });
    expect(s.parcours.length).toBe(1); expect(s.hekken.length).toBeGreaterThan(20);
    expect(s.doeken).toHaveLength(4); // alleen de doeken aan de parcourskant expect(s.doeken[0]).toMatchObject({ naam: 'Ethias', kleur: '#1D4ED8' });
    // Het doek hangt tegen het hek op 4 m ten noorden van het parcours, dus 14 m voor de camera (die op -10 staat).
    expect(s.doeken[0].a[1]).toBeGreaterThan(13.8); expect(s.doeken[0].a[1]).toBeLessThan(14.1);
    expect(s.objecten).toHaveLength(1); expect(s.objecten[0].H).toBeCloseTo(4.6, 2);
    expect(s.renners.length).toBeGreaterThan(0); expect(s.h).toBeCloseTo(1.45, 2);
    expect(verticaleHoek(50)).toBeCloseTo(29.4, 0);
  });
  it('legt het parcours tussen de twee dichtste hekken, zet publiek achter het buitenste hek en renners in de rijrichting', () => {
    // Noord: hek op 4 m en een tweede op 6 m (safetyzone); zuid: hek op 3 m. Camera 10 m ten zuiden van het parcours.
    const zuid = lijn('z1', [0, -3], [100, -3], { element_id: 'hek' }); const n2 = lijn('n2', [0, 6], [100, 6], { element_id: 'hek' });
    const items = [parcours, hek, n2, zuid, camera(30, -10)];
    const r = parcoursRollen({ items, lagen: [], elementenMap: em, inst });
    const s = cameraScene({ cam: camerasVan(items, em)[0], r, items, elementenMap: em });
    const midden = s.parcours[0][Math.floor(s.parcours[0].length / 2)];
    expect(midden[2]).toBeCloseTo(3.9, 1); expect(midden[3]).toBeCloseTo(2.9, 1); // links (noord) tot 4 m, rechts (zuid) tot 3 m
    // In camerastelsel ligt het parcours op y = 10: het hek op 4 m op 14, de tweede lijn op 16, het zuidhek op 7.
    const ys = s.publiek.map((q) => q[1]);
    expect(ys.length).toBeGreaterThan(20);
    expect(ys.some((y) => y > 14.2 && y < 15.8)).toBe(false); // niet in de safetyzone
    expect(ys.some((y) => y > 16.2)).toBe(true); expect(ys.some((y) => y < 6.8)).toBe(true);
    expect(ys.every((y) => (y > 16.2 && y < 18) || (y < 6.8 && y > 5))).toBe(true);
    expect(s.renners.every((q) => Math.abs(q[2]) > 0.99)).toBe(true); // rijrichting langs het parcours (oost)
  });
  it('zet geen publiek tussen twee doorgangen van het parcours en nooit op het parcours', () => {
    const heen = lijn('pu', [0, 0], [100, 0], { velden: { parcours: { rol: 'parcours', hoofd: true } } }); heen.geometrie.coordinates.push(p(100, 12), p(0, 12));
    const hekken = [lijn('a', [0, -3], [95, -3], { element_id: 'hek' }), lijn('b', [0, 3], [95, 3], { element_id: 'hek' }), lijn('c', [0, 9], [95, 9], { element_id: 'hek' }), lijn('d', [0, 15], [95, 15], { element_id: 'hek' })];
    const items = [heen, ...hekken, camera(50, -10)];
    const r = parcoursRollen({ items, lagen: [], elementenMap: em, inst });
    const s = cameraScene({ cam: camerasVan(items, em)[0], r, items, elementenMap: em });
    const ys = s.publiek.map((q) => q[1] - 10); // terug naar het stelsel van het parcours (camera op y = -10)
    expect(ys.some((y) => y < -3)).toBe(true);
    expect(ys.some((y) => y > -3 && y < 15)).toBe(false); // niet op de twee doorgangen, niet in de strook ertussen
    // Een vlak Geen publiek ten zuiden van het parcours (rond de camera): daar staat niemand meer.
    const geen = { ...vlak('g', null, 20, -12, 80, -3.2), velden: { parcours: { rol: 'geenpubliek' } } }; delete geen.element_id;
    const s2 = cameraScene({ cam: camerasVan(items, em)[0], r, items: [...items, geen], elementenMap: em });
    expect(s2.publiek.some((q) => q[0] > -30 && q[0] < 30 && q[1] - 10 < -3)).toBe(false);
    expect(s2.publiek.length).toBeGreaterThan(0);
  });
  it('tekent wagens als wagen en LED-balkjes met het scherm naar het parcours, niet als blok', () => {
    const em2 = new Map([...em, ['wagen', { id: 'wagen', naam: 'Leapmotor B10', categorie: 'Units en containers', tekenwijze: 'schaal', hoogte_m: 1.655, breedte_m: 4.5, diepte_m: 1.9 }], ['led', { id: 'led', naam: 'LED-balkjes SportLED (2 × 4 m)', categorie: 'Schermen', tekenwijze: 'schaal', hoogte_m: 0.4 }]]);
    const wagen = { ...vlak('w', 'wagen', 38, 10, 42.5, 12), parameters: { midden: p(40.25, 11), breedte: 4.5, diepte: 1.9, rot: 0 } };
    const led = vlak('l', 'led', 20, 5, 28, 5.3); // ten noorden van het hek op 4 m: het scherm kijkt naar het zuiden (parcours)
    const items = [parcours, wagen, led, camera(30, -10)];
    const r = parcoursRollen({ items, lagen: [], elementenMap: em2, inst });
    const s = cameraScene({ cam: camerasVan(items, em2)[0], r, items, elementenMap: em2 });
    expect(s.objecten).toHaveLength(0);
    expect(s.wagens).toHaveLength(1); expect(s.wagens[0].r[0]).toBeCloseTo(1, 3); expect(s.wagens[0].L).toBeCloseTo(4.5, 2);
    expect(s.leds).toHaveLength(1); expect(s.leds[0].kijkt[1]).toBeLessThan(-0.99); expect(s.leds[0].H).toBeCloseTo(0.4, 2);
    // SportLED-balkjes met parameters: twee balken van 4 m, 4 m uit elkaar, dwars op het parcours, en de module.
    const balk = { id: 'sl', element_id: 'led', geometrie: { type: 'Polygon', coordinates: [[p(30, -2), p(35, -2), p(35, 2), p(30, 2), p(30, -2)]] }, parameters: { midden: p(32, 0), rot: 90, afstand: 4, breedte: 5.4, diepte: 4.4 } };
    const s3 = cameraScene({ cam: camerasVan(items, em2)[0], r, items: [parcours, balk, camera(30, -10)], elementenMap: em2 });
    expect(s3.leds).toHaveLength(2); expect(s3.ledModules).toHaveLength(1);
    const L0 = Math.hypot(s3.leds[0].b[0] - s3.leds[0].a[0], s3.leds[0].b[1] - s3.leds[0].a[1]); expect(L0).toBeCloseTo(4, 1);
    expect(Math.abs(s3.leds[0].a[0] - s3.leds[1].a[0])).toBeCloseTo(4, 1); // bij rot 90 liggen de balken 4 m uit elkaar langs het parcours
  });
  it('verschuift een doek in een bocht loodrecht op de lijn, met verstek', () => {
    // Haakse bocht: naar het oosten en dan naar het noorden; het doek hangt aan de binnenkant (noordwest).
    const q = naastLijn([[0, 0], [10, 0], [10, 10]], [-0.7, 0.7], 0.05);
    expect(q[0][0]).toBeCloseTo(0, 5); expect(q[0][1]).toBeCloseTo(0.05, 5);
    expect(q[1][0]).toBeCloseTo(9.95, 5); expect(q[1][1]).toBeCloseTo(0.05, 5); // de hoek ligt op 5 cm van beide benen
    expect(q[2][0]).toBeCloseTo(9.95, 5); expect(q[2][1]).toBeCloseTo(10, 5);
  });
  it('een losse camera op een brug staat op het dek van die brug', () => {
    const { vakken, maten } = brugVakken({ breed: 2, doorgang: 2, hoogte: 2.81 });
    const brug = { id: 'brug', naam: 'Brug 1', element_id: 'st', geometrie: { type: 'LineString', coordinates: [p(30, 20), p(31, 20)] }, velden: { stelling: { vakken, maten, leuningStandaard: 'stelling' } } };
    const sc = cameraScene({ cam: { id: 'x', pos: p(30, -40), h: 3, richting: 0, hoek: 35, bereik: 150 }, r: { afsluitingen: [], doekStukken: [], partners: [], lijn: null }, items: [brug], elementenMap: new Map() });
    // Het hoogste vlakke dek: het midden ervan in lng/lat.
    const vlak = sc.stellingen[0].dekken.filter((d) => Math.max(...d.p.map((q) => q[2])) - Math.min(...d.p.map((q) => q[2])) < 0.01).sort((x, y) => y.p[0][2] - x.p[0][2])[0];
    const mx = vlak.p.reduce((t, q) => t + q[0], 0) / 4; const my = vlak.p.reduce((t, q) => t + q[1], 0) / 4;
    const cam = { id: 'h', element_id: 'cam', geometrie: { type: 'Point', coordinates: [p(30, -40)[0] + mx / KX, p(30, -40)[1] + my / 110574] }, velden: { tvcamera: { lens: '24x', opstelling: 'los' } } };
    const c = camerasVan([brug, cam], em).find((x) => x.id === 'h');
    expect(c.dek).toBeCloseTo(vlak.p[0][2], 1); expect(c.opStelling).toBe('Brug 1'); expect(c.h).toBeCloseTo(vlak.p[0][2] + 1.6, 1);
    // Naast de brug: op de grond.
    const ernaast = camerasVan([brug, { ...cam, geometrie: { type: 'Point', coordinates: p(30, 0) } }], em).find((x) => x.id === 'h');
    expect(ernaast.dek).toBe(0); expect(ernaast.opStelling).toBe(null);
  });
  it('tekent een brug uit de stellingbouwer: dek per vak, staanders en leuning', () => {
    const { vakken, maten } = brugVakken({ breed: 2, doorgang: 2, hoogte: 2.81 });
    const brug = { id: 'brug', naam: 'Brug 1', element_id: 'st', geometrie: { type: 'LineString', coordinates: [p(30, 20), p(31, 20)] }, velden: { stelling: { vakken, maten, leuningStandaard: 'stelling' } } };
    const cam = { id: 'c', pos: p(30, -40), h: 3, richting: 0, hoek: 35, bereik: 150 };
    const sc = cameraScene({ cam, r: { afsluitingen: [], doekStukken: [], partners: [], lijn: null }, items: [brug], elementenMap: new Map() });
    expect(sc.stellingen).toHaveLength(1);
    const b = sc.stellingen[0];
    // Precies wat de stellingbouwer afleidt: een dek per vak plus de aanloopplaten, zijn staanders en zijn leuningen
    // (geen leuning over de op- en afgang van een helling).
    const af = stellingAfgeleid({ vakken, maten, leuningStandaard: 'stelling' });
    expect(b.dekken.length).toBe(Object.values(vakken).filter((v) => v.soort !== 'toren').length + af.aanloop.length);
    expect(af.aanloop.length).toBeGreaterThan(0);
    expect(b.palen.length).toBe(af.knopen.length); expect(b.palen.length).toBeGreaterThan(4);
    expect(b.leuning.length).toBe(af.randen.filter((r) => r.leuning && r.k < 4).length);
    expect(b.leuning.every((l) => l.H === 1.3)).toBe(true);
    expect(Math.max(...b.dekken.flatMap((d) => d.p.map((q) => q[2])))).toBeGreaterThan(2.8);
  });
});
