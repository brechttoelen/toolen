import { describe, it, expect } from 'vitest';
import { parcoursRollen, hoofdParcours, inbeeldGeojson, inbeeldCijfers, dragerSoort, dragerRegel, doekTreffer, doekZet, doekVol, verdelingInlezen } from '../components/maps/parcoursrol';

// Een recht parcours van 100 m naar het oosten rond (4.0, 51.0); noord = links van de rijrichting.
const KX = Math.cos((51 * Math.PI) / 180) * 111320; const KY = 110540;
const p = (x, y) => [4 + x / KX, 51 + y / KY];
const lijn = (id, a, b, extra = {}) => ({ id, geometrie: { type: 'LineString', coordinates: [p(...a), p(...b)] }, ...extra });
const HEK = { id: 'hek', tekenwijze: 'lijn', categorie: 'Hekken', naam: 'Nadar' };
const elementenMap = new Map([['hek', HEK]]);
const hek = (id, a, b, extra = {}) => lijn(id, a, b, { element_id: 'hek', ...extra });
const parcours = lijn('par', [0, 0], [100, 0], { velden: { parcours: { rol: 'parcours', hoofd: true } } });

describe('parcoursrol', () => {
  const items = [
    parcours,
    hek('n1', [0, 4], [100, 4]), // noord, binnenste lijn
    hek('n2', [20, 8], [60, 8]), // noord, tweede lijn: safetyzone van 40 m
    hek('z1', [0, -4], [50, -4]), // zuid, enkel de eerste helft
    hek('dwars', [70, -30], [70, 30]), // staat dwars: geen afsluiting
    hek('ver', [0, 40], [100, 40]), // te ver weg
  ];
  const r = parcoursRollen({ items, lagen: [], elementenMap });

  it('herkent de evenwijdige hekkenlijnen dichtbij, met hun kant', () => {
    expect(r.afsluitingen.map((a) => a.id).sort()).toEqual(['n1', 'n2', 'z1']);
    expect(r.afsluitingen.find((a) => a.id === 'n1').kant).toBe('links');
    expect(r.afsluitingen.find((a) => a.id === 'z1').kant).toBe('rechts');
    expect(Math.round(r.afsluitingen.find((a) => a.id === 'n1').afstand)).toBe(4);
    expect(Math.round(r.lengte)).toBe(100);
  });
  it('rekent de safetyzone tussen twee lijnen aan dezelfde kant', () => {
    expect(r.safety).toBe(40);
    expect(r.afsluitingen.find((a) => a.id === 'n2').soort).toBe('publiek');
    expect(r.afsluitingen.find((a) => a.id === 'n1').soort).toBe('parcours');
    expect(r.afsluitingen.find((a) => a.id === 'z1').soort).toBe('afsluiting');
    expect(r.banden.safety).toHaveLength(1);
    expect(r.banden.safety[0]).toMatchObject({ kant: 'links', van: 20, tot: 60 });
  });
  it('zet publiek achter de buitenste lijn en nergens waar geen afsluiting staat', () => {
    expect(r.publiek).toBe(150);
    expect(r.geenPubliek.afgeleid).toBe(50);
    expect(r.geenPubliek.stukken).toEqual([expect.objectContaining({ kant: 'rechts', van: 50, tot: 100, reden: 'afsluiting' })]);
  });
  it('volgt wat je zelf zet: geen, afsluiting, publiek uit en een vlak geen publiek', () => {
    const zelf = [
      parcours,
      hek('n1', [0, 4], [100, 4], { velden: { parcours: { rol: 'geen' } } }),
      lijn('koord', [0, -4], [100, -4], { velden: { parcours: { rol: 'afsluiting', publiek: false } } }), // geen hek-element, toch afsluiting
    ];
    const z = parcoursRollen({ items: zelf, lagen: [], elementenMap });
    expect(z.afsluitingen.map((a) => a.id)).toEqual(['koord']);
    expect(z.afsluitingen[0].bron).toBe('zelf');
    expect(z.publiek).toBe(0);
    const vlak = { id: 'water', velden: { parcours: { rol: 'geenpubliek' } }, geometrie: { type: 'Polygon', coordinates: [[p(40, 5), p(100, 5), p(100, 30), p(40, 30), p(40, 5)]] } };
    const v = parcoursRollen({ items: [parcours, hek('n1', [0, 4], [100, 4]), vlak], lagen: [], elementenMap });
    expect(v.publiek).toBe(40);
    expect(v.geenPubliek.getekend).toBe(1);
  });
  it('stelt de langste lijn uit de parcourslaag voor zolang er niets gekozen is', () => {
    const lagen = [{ id: 'L1', naam: 'Parcours' }, { id: 'L2', naam: 'Hekken' }];
    const los = [lijn('kort', [0, 0], [20, 0], { laag_id: 'L1' }), lijn('lang', [0, 0], [100, 0], { laag_id: 'L1' }), hek('n1', [0, 4], [100, 4], { laag_id: 'L2' })];
    const h = hoofdParcours(los, lagen);
    expect(h.item.id).toBe('lang'); expect(h.voorstel).toBe(true);
    expect(hoofdParcours([hek('n1', [0, 4], [100, 4])], lagen).item).toBe(null);
    // Een laag met aanrijroutes is geen parcours.
    expect(hoofdParcours([lijn('aanrij', [0, 0], [500, 0], { laag_id: 'R' })], [{ id: 'R', naam: 'Aanrijroutes' }]).item).toBe(null);
    const leeg = parcoursRollen({ items: [hek('n1', [0, 4], [100, 4])], lagen, elementenMap });
    expect(leeg.hoofd).toBe(null); expect(inbeeldCijfers(leeg)).toBe('Nog geen parcours gekozen');
  });
  it('vindt een brug bij het parcours en maakt de kaartlaag', () => {
    const brug = { id: 'b', naam: 'Rennersbrug', geometrie: { type: 'Point', coordinates: p(50, 3) } };
    const ver = { id: 'b2', naam: 'Voetgangersbrug', geometrie: { type: 'Point', coordinates: p(50, 80) } };
    const kabel = { id: 'k', naam: 'Kabelbrug 3 kanalen', geometrie: { type: 'Point', coordinates: p(30, 0) } };
    const b = parcoursRollen({ items: [...items, brug, ver, kabel], lagen: [], elementenMap });
    expect(b.bruggen.map((x) => x.id)).toEqual(['b']);
    expect(Math.round(b.bruggen[0].m)).toBe(50);
    const g = inbeeldGeojson(r, items);
    const soorten = g.features.map((f) => f.properties.soort);
    expect(soorten.filter((s) => s === 'afsluiting')).toHaveLength(3);
    expect(soorten).toContain('safety'); expect(soorten).toContain('publiek'); expect(soorten[soorten.length - 1]).toBe('parcours');
    expect(inbeeldCijfers(r)).toBe('Parcours 100 m · 3 afsluitingen · Bekleedbaar 190 m · Safetyzone 40 m · Publiek 150 m');
  });
  it('dragers: regel per soort, afwijken per lijn en stukken uitsluiten', () => {
    expect(dragerSoort({}, { naam: 'Dranghek 2,5 m' })).toBe('nadar');
    expect(dragerSoort({}, { naam: 'Schuine nadar' })).toBe('schuin');
    expect(dragerSoort({}, { naam: 'Herashek 3,5 m' })).toBe('heras');
    expect(dragerSoort({}, { naam: 'Paal en net (palen max 2 m)' })).toBe('net');
    expect(dragerRegel({ dragers: { nadar: { mag: false } } }, 'nadar').mag).toBe(false);
    expect(r.bekleed.mag).toBeCloseTo(190, 3); expect(r.bekleed.lijn).toBeCloseTo(190, 3); // alleen de parcourskant expect(r.bekleed.niet).toBeCloseTo(0, 3);
    expect(r.bekleed.perSoort).toEqual([expect.objectContaining({ k: 'nadar', lijnen: 3, meter: expect.closeTo(190, 3) })]);
    const met = [parcours, hek('n1', [0, 4], [100, 4], { velden: { parcours: { uit: [{ van: 20, tot: 40, reden: 'Nooduitgang' }] } } }), hek('z1', [0, -4], [50, -4], { velden: { parcours: { bekleed: { mag: false } } } })];
    const b = parcoursRollen({ items: met, lagen: [], elementenMap });
    expect(b.bekleed.mag).toBeCloseTo(80, 3); expect(b.bekleed.lijn).toBeCloseTo(80, 3); expect(b.bekleed.niet).toBeCloseTo(70, 3);
    expect(b.afsluitingen.find((a) => a.id === 'n1').uitLijnen).toHaveLength(1);
    const uit = parcoursRollen({ items: met, lagen: [], elementenMap, inst: { afstand: 15, hoek: 25, dragers: { nadar: { mag: false } } } });
    expect(uit.bekleed.mag).toBe(0);
    expect(inbeeldGeojson(b, met).features.filter((f) => f.properties.soort === 'uit')).toHaveLength(1);
  });
  it('geen publiek achter een hoge tent, wel achter een vloer', () => {
    const vlak = (id, el) => ({ id, element_id: el, geometrie: { type: 'Polygon', coordinates: [[p(30, 5), p(60, 5), p(60, 20), p(30, 20), p(30, 5)]] } });
    const em = new Map([['hek', HEK], ['tent', { id: 'tent', naam: 'Tent 10 × 15', hoogte_m: 4.6 }], ['vloer', { id: 'vloer', naam: 'Rijplaten', hoogte_m: 0.02, eigenschappen: { vloer: true } }]]);
    const metTent = parcoursRollen({ items: [parcours, hek('n1', [0, 4], [100, 4]), vlak('t', 'tent')], lagen: [], elementenMap: em });
    expect(metTent.publiek).toBe(70); expect(metTent.geenPubliek.object).toBe(30);
    const metVloer = parcoursRollen({ items: [parcours, hek('n1', [0, 4], [100, 4]), vlak('v', 'vloer')], lagen: [], elementenMap: em });
    expect(metVloer.publiek).toBe(100);
  });
  it('een lijn over start en finish van een gesloten parcours', () => {
    const ring = { id: 'par', velden: { parcours: { rol: 'parcours', hoofd: true } }, geometrie: { type: 'LineString', coordinates: [p(0, 0), p(100, 0), p(100, 100), p(0, 100), p(0, 1)] } };
    const over = { id: 'h', element_id: 'hek', geometrie: { type: 'LineString', coordinates: [p(-4, 80), p(-4, 0)] } };
    const kort = { id: 'h2', element_id: 'hek', geometrie: { type: 'LineString', coordinates: [p(0, -4), p(20, -4)] } };
    const g = parcoursRollen({ items: [ring, over, kort], lagen: [], elementenMap });
    expect(g.gesloten).toBe(true);
    expect(g.afsluitingen.find((a) => a.id === 'h').overStart).toBe(false);
    const samen = { id: 'h3', element_id: 'hek', velden: { parcours: { rol: 'afsluiting' } }, geometrie: { type: 'LineString', coordinates: [p(-4, 30), p(-4, -4), p(30, -4)] } };
    const g2 = parcoursRollen({ items: [ring, samen], lagen: [], elementenMap });
    const a = g2.afsluitingen[0];
    expect(a.overStart).toBe(true); expect(a.van).toBeGreaterThan(300); expect(a.tot).toBeLessThan(40);
    expect(g2.merken.length).toBeGreaterThan(2);
  });
  it('bruggen: een stelling met een doorgang telt alleen als het parcours erdoor loopt; leuning als drager', () => {
    const vlak = (id, x0, y0, x1, y1, extra = {}) => ({ id, geometrie: { type: 'Polygon', coordinates: [[p(x0, y0), p(x1, y0), p(x1, y1), p(x0, y1), p(x0, y0)]] }, ...extra });
    const doorgang = { stelling: { vakken: { '0,0': { soort: 'vloer', doorgang: true }, '1,0': { soort: 'trap' } } } };
    const over = vlak('over', 48, -6, 52, 6, { naam: 'Rennersbrug', velden: doorgang }); // dwars over het parcours, 4 × 12 m
    const naast = vlak('naast', 20, 3, 24, 9, { naam: 'Stelling Cleaning station', velden: doorgang }); // staat ernaast
    const b = parcoursRollen({ items: [parcours, hek('n1', [0, 4], [100, 4]), over, naast], lagen: [], elementenMap });
    expect(b.bruggen.map((x) => x.id)).toEqual(['over']);
    expect(b.bruggen[0].kruist).toBe(true); expect(b.bruggen[0].leuning).toBeCloseTo(24, 1); expect(b.bruggen[0].trappen).toBe(1);
    const rij = b.bekleed.perSoort.find((x) => x.k === 'brug');
    expect(rij).toMatchObject({ lijnen: 1, eenheid: ['brug', 'bruggen'] }); expect(rij.meter).toBeCloseTo(24, 1);
    expect(b.bekleed.mag).toBeCloseTo(100 + 24, 1); // alleen de parcourskant
    const uit = parcoursRollen({ items: [parcours, over], lagen: [], elementenMap, inst: { afstand: 15, hoek: 25, dragers: { brug: { mag: false } } } });
    expect(uit.bekleed.mag).toBe(0); expect(uit.bekleed.niet).toBeCloseTo(24, 1);
    expect(inbeeldGeojson(b, [parcours]).features.some((f) => f.properties.soort === 'geen')).toBe(false);
    // Een stelling als punt: met een doorgang maar zonder brug in de naam telt ze niet; een brug krijgt haar leuning uit de vakken.
    const punt = (id, naam, x, y) => ({ id, naam, geometrie: { type: 'Point', coordinates: p(x, y) }, velden: { stelling: { vakken: { '0,0': { soort: 'vloer', doorgang: true }, '1,0': { soort: 'vloer' }, '2,0': { soort: 'vloer' }, '2,1': { soort: 'trap' } } } } });
    const pp = parcoursRollen({ items: [parcours, punt('s', 'Stelling Cleaning station', 30, 2), punt('br', 'Brug 3', 60, 1)], lagen: [], elementenMap });
    expect(pp.bruggen.map((x) => x.id)).toEqual(['br']);
    const sjabloon = new Map([...elementenMap, ['rb', { id: 'rb', naam: 'Rennersbrug 4,14 m' }]]);
    const uitSjabloon = parcoursRollen({ items: [parcours, { ...punt('s', 'Stelling Cleaning station', 30, 2), element_id: 'rb' }, { ...punt('zn', '', 70, 1), element_id: 'rb' }], lagen: [], elementenMap: sjabloon });
    expect(uitSjabloon.bruggen.map((x) => x.id)).toEqual(['zn']);
    expect(pp.bruggen[0].leuning).toBeCloseTo(2 * 3 * 2.07, 2);
  });
  it('bekleden: klik = vak van 5 m aan de juiste zijde, zetten, vervangen en weghalen', () => {
    const inst = { afstand: 15, hoek: 25, partners: [{ id: 'eth', naam: 'Ethias', kleur: '#1D4ED8', contract: 30 }, { id: 'tel', naam: 'Telenet', kleur: '#FACC15', contract: 100 }] };
    const basis = [parcours, hek('n1', [0, 4], [100, 4])];
    const r0 = parcoursRollen({ items: basis, lagen: [], elementenMap, inst });
    const t1 = doekTreffer(r0, p(22, 3)); // net aan de parcourskant van de lijn op 4 m
    expect(t1).toMatchObject({ id: 'n1', zijde: 'parcours', mag: true, van: 20, tot: 25 });
    expect(doekTreffer(r0, p(22, 5)).zijde).toBe('parcours'); // ook aan de andere kant geklikt: het doek hangt aan de parcourskant
    expect(doekTreffer(r0, p(22, 20))).toBe(null);
    let d = doekZet([], { partner: 'eth', van: 20, tot: 25, zijden: ['parcours'] });
    d = doekZet(d, { partner: 'eth', van: 25, tot: 40, zijden: ['parcours'] });
    expect(d).toEqual([{ p: 'eth', van: 20, tot: 40, zijde: 'parcours' }]);
    expect(doekVol(d, { partner: 'eth', van: 30, tot: 35, zijde: 'parcours' })).toBe(true);
    d = doekZet(d, { partner: 'tel', van: 30, tot: 35, zijden: ['parcours', 'publiek'] });
    expect(d).toEqual([{ p: 'eth', van: 20, tot: 30, zijde: 'parcours' }, { p: 'tel', van: 30, tot: 35, zijde: 'parcours' }, { p: 'eth', van: 35, tot: 40, zijde: 'parcours' }, { p: 'tel', van: 30, tot: 35, zijde: 'publiek' }]);
    const met = [parcours, hek('n1', [0, 4], [100, 4], { velden: { parcours: { doeken: d, uit: [{ van: 36, tot: 40, reden: 'Doorgang' }] } } })];
    const r1 = parcoursRollen({ items: met, lagen: [], elementenMap, inst });
    const eth = r1.partners.find((x) => x.id === 'eth'); const tel = r1.partners.find((x) => x.id === 'tel');
    expect(eth.gehangen).toBeCloseTo(10, 3); // 20–30; het stuk 35–40 valt in de doorgang (monsters per 2,5 m)
    expect(tel.gehangen).toBeCloseTo(5, 3); expect(tel.perDoek.spandoek).toBeCloseTo(5, 3); // het doek aan de publiekskant telt niet meer
    expect(r1.gehangen).toBeCloseTo(15, 3);
    expect(inbeeldGeojson(r1, met).features.filter((f) => f.properties.soort === 'doek').length).toBeGreaterThanOrEqual(3);
    expect(doekZet(d, { partner: null, van: 0, tot: 100, zijden: ['parcours', 'publiek'] })).toEqual([]);
    // Een zijde die niet mag, of een vrijgelaten stuk: geen vak.
    expect(doekTreffer(r1, p(38, 3)).mag).toBe(false);
    expect(inbeeldCijfers(r1)).toContain('Gehangen 15 m');
  });
  it('een lijn die terugplooit langs dezelfde parcoursmeters: een doek hangt op een plek', () => {
    const inst = { afstand: 15, hoek: 25, partners: [{ id: 'eth', naam: 'Ethias', kleur: '#1D4ED8', contract: 30 }] };
    // Heen op 4 m, 4 m opzij en terug op 8 m: beide benen liggen links langs parcoursmeter 0 tot 50.
    const plooi = { id: 'u', element_id: 'hek', geometrie: { type: 'LineString', coordinates: [p(0, 4), p(50, 4), p(50, 8), p(0, 8)] } };
    const r0 = parcoursRollen({ items: [parcours, plooi], lagen: [], elementenMap, inst });
    const heen = doekTreffer(r0, p(12, 3.5)); const terug = doekTreffer(r0, p(12, 7.5));
    expect(heen).toMatchObject({ id: 'u', van: 10, tot: 15 });
    expect(terug).toMatchObject({ id: 'u', van: 90, tot: 95 });
    const met = { ...plooi, velden: { parcours: { doeken: doekZet([], { partner: 'eth', van: heen.van, tot: heen.tot, zijden: ['parcours'] }) } } };
    const r1 = parcoursRollen({ items: [parcours, met], lagen: [], elementenMap, inst });
    expect(r1.gehangen).toBeCloseTo(5, 0); expect(r1.doekStukken).toHaveLength(1);
  });
  it('leest een verdeling in: zones op de binnenste afsluiting aan elke kant, aan de parcourskant', () => {
    const inst = { afstand: 15, hoek: 25, partners: [{ id: 'eth', naam: 'Ethias', kleur: '#1D4ED8', contract: 30 }] };
    const basis = [parcours, hek('n1', [0, 4], [100, 4]), hek('n2', [0, 8], [100, 8]), hek('z1', [0, -4], [100, -4])];
    const r0 = parcoursRollen({ items: basis, lagen: [], elementenMap, inst });
    // De lijn uit het bestand ligt 1 m naast het parcours en heeft andere punten: 0, 40 en 100 m.
    const bestand = { eenheid: 'punt', parcours: [p(0, 1), p(40, 1), p(100, 1)], partners: [{ id: 'a', naam: 'ethias', kleur: '#ff0000' }, { id: 'b', naam: 'Telenet', kleur: '#ffd500' }], zones: [{ partner: 'a', van: 0.5, tot: 1 }, { partner: 'b', van: 1, tot: 1.5 }, { partner: 'x', van: 0, tot: 1 }] };
    const res = verdelingInlezen(r0, bestand, inst.partners);
    expect(res.partners.map((x) => x.naam)).toEqual(['Ethias', 'Telenet']); expect(res.partners[1].kleur).toBe('#FFD500');
    expect(res.zones).toBe(2); expect(res.niet).toBe(1);
    expect(res.items.map((x) => x.id).sort()).toEqual(['n1', 'z1']); // n2 is de tweede lijn: niet
    const tel = res.partners[1].id;
    expect(res.items.find((x) => x.id === 'n1').doeken).toEqual([{ p: 'eth', van: 20, tot: 40, zijde: 'parcours' }, { p: tel, van: 40, tot: 70, zijde: 'parcours' }]);
    expect(Math.round(res.meter)).toBe(100);
    expect(verdelingInlezen(r0, { parcours: [] }, [])).toBe(null);
  });
  it('de leuning van een brug uit de stellingbouwer is een lijn om te bekleden; doeken staan op de brug', async () => {
    const { brugVakken } = await import('../components/maps/stellingbouw');
    const { brugLeuningen, doekenVan, metDoeken } = await import('../components/maps/parcoursrol');
    const { vakken, maten } = brugVakken({ breed: 2, doorgang: 2, hoogte: 2.81 });
    // De brug ligt langs het parcours (de lange as van oost naar west), het parcours loopt over het dek.
    const brug = { id: 'br', naam: 'Brug 1', element_id: 'st', geometrie: { type: 'LineString', coordinates: [p(10, -2), p(11, -2)] }, velden: { stelling: { vakken, maten, leuningStandaard: 'stelling' } } };
    const lijnen = brugLeuningen([brug]);
    expect(lijnen.length).toBeGreaterThanOrEqual(2);
    expect(lijnen.every((x) => x.id.startsWith('br~') && x._hoogtes.length === x.geometrie.coordinates.length)).toBe(true);
    const r = parcoursRollen({ items: [parcours, brug], lagen: [], elementenMap });
    const leun = r.afsluitingen.filter((a) => a.brug === 'br');
    expect(leun.length).toBeGreaterThanOrEqual(2); expect(leun.every((a) => a.drager === 'brug')).toBe(true);
    // Doeken schrijven en lezen op de brug zelf.
    const id = leun[0].id; const na = metDoeken(brug, id, [{ p: 'eth', van: 0, tot: 5, zijde: 'parcours' }]);
    expect(na.velden.parcours.leuningen[id.split('~')[1]]).toHaveLength(1);
    expect(doekenVan([na], id).huidig).toHaveLength(1);
    expect(metDoeken(na, id, []).velden.parcours).toBeUndefined();
  });
  it('een haarspeld binnen één vak: het doek wordt gesplitst en hangt telkens aan de parcourskant', () => {
    const inst = { afstand: 15, hoek: 25, partners: [{ id: 'eth', naam: 'Ethias', kleur: '#1D4ED8' }] };
    // Het hek loopt naar het oosten (parcours rechts, ten zuiden) en keert op 12 m om naar het westen (parcours links).
    const haar = { id: 'h', element_id: 'hek', geometrie: { type: 'LineString', coordinates: [p(0, 4), p(12, 4), p(0, 5)] }, velden: { parcours: { doeken: [{ p: 'eth', van: 10, tot: 15, zijde: 'parcours' }] } } };
    const r = parcoursRollen({ items: [parcours, haar], lagen: [], elementenMap, inst });
    const st = r.doekStukken.filter((d) => d.id === 'h');
    expect(st.length).toBe(2);
    // Eerste stuk (oostwaarts): parcours rechts van de lijn; tweede (westwaarts): links. Beide wijzen naar het zuiden.
    expect(st[0].zk).toBe(1); expect(st[1].zk).toBe(-1);
    expect(st.every((d) => d.kijkt[1] < -0.9)).toBe(true);
    expect(st[0].len + st[1].len).toBeCloseTo(5, 5);
  });
  it('een doek kan tot in de hoek hangen, ook waar het parcours zelf de bocht maakt', () => {
    const inst = { afstand: 15, hoek: 25, partners: [{ id: 'eth', naam: 'Ethias', kleur: '#1D4ED8' }] };
    const bocht = lijn('pb', [0, 0], [50, 0], { velden: { parcours: { rol: 'parcours', hoofd: true } } });
    bocht.geometrie.coordinates.push(p(50, -50));
    const buiten = { id: 'b', element_id: 'hek', geometrie: { type: 'LineString', coordinates: [p(0, 4), p(54, 4), p(54, -50)] } };
    const r = parcoursRollen({ items: [bocht, buiten], lagen: [], elementenMap, inst });
    // Vlak na de hoek, op het been naar het zuiden: het dichtste punt is de bochtpunt van het parcours.
    expect(doekTreffer(r, p(54, 2), 3)).toMatchObject({ id: 'b', mag: true });
    expect(doekTreffer(r, p(52, 4), 3)).toMatchObject({ id: 'b', mag: true });
    // Het hek loopt voorbij de bochtpunt van het parcours (dat er schuin van wegdraait): de laatste meters zijn dwars
    // op het dichtste stuk parcours, maar liggen in het verlengde van wat wel langs het parcours ligt.
    const schuin = lijn('ps', [30, 55], [0, 40], { velden: { parcours: { rol: 'parcours', hoofd: true } } });
    schuin.geometrie.coordinates.push(p(0, 0));
    const langs = hek('l', [-5, 0], [-5, 46]);
    const r2 = parcoursRollen({ items: [schuin, langs], lagen: [], elementenMap, inst });
    expect(doekTreffer(r2, p(-5, 44.5), 3)).toMatchObject({ id: 'l', mag: true });
  });
  it('een hek met parcours aan beide kanten kan aan beide kanten een doek dragen', () => {
    const inst = { afstand: 15, hoek: 25, partners: [{ id: 'eth', naam: 'Ethias', kleur: '#1D4ED8' }, { id: 'tel', naam: 'Telenet', kleur: '#FACC15' }] };
    const heen = lijn('pu', [0, 0], [100, 0], { velden: { parcours: { rol: 'parcours', hoofd: true } } }); heen.geometrie.coordinates.push(p(100, 8), p(0, 8));
    const midden = hek('m', [5, 4], [90, 4], { velden: { parcours: { doeken: [{ p: 'eth', van: 10, tot: 15, zijde: 'parcours' }, { p: 'tel', van: 10, tot: 15, zijde: 'publiek' }] } } });
    const buiten = hek('b', [5, -3], [90, -3]);
    const r = parcoursRollen({ items: [heen, midden, buiten], lagen: [], elementenMap, inst });
    const zuid = doekTreffer(r, p(30, 3.6), 3); const noord = doekTreffer(r, p(30, 4.4), 3);
    expect(zuid.beide).toBe(true); expect(new Set([zuid.zijde, noord.zijde])).toEqual(new Set(['parcours', 'publiek']));
    const st = r.doekStukken.filter((d) => d.id === 'm');
    expect(st.length).toBe(2); expect(st[0].kijkt[1] * st[1].kijkt[1]).toBeLessThan(-0.8); // het ene naar het zuiden, het andere naar het noorden
    // Een hek met enkel aan één kant parcours: aan beide kanten klikken geeft de parcourskant.
    expect(doekTreffer(r, p(30, -3.4), 3)).toMatchObject({ id: 'b', zijde: 'parcours', beide: false });
    expect(doekTreffer(r, p(30, -2.6), 3)).toMatchObject({ id: 'b', zijde: 'parcours' });
  });
  it('in een smalle tong tussen twee doorgangen hangt elk been aan zijn eigen kant', () => {
    const inst = { afstand: 15, hoek: 25, partners: [{ id: 'eth', naam: 'Ethias', kleur: '#1D4ED8' }] };
    const heen = lijn('pu', [0, 0], [100, 0], { velden: { parcours: { rol: 'parcours', hoofd: true } } });
    heen.geometrie.coordinates.push(p(100, 20), p(0, 20));
    // Tong: been A op 8 m (naar het oosten), been B op 9,5 m (terug naar het westen). Been B ligt dichter bij de
    // heenweg (9,5 m) dan bij de terugweg (10,5 m), maar kijkt door been A heen: het hoort bij de terugweg.
    const tong = { id: 't', element_id: 'hek', geometrie: { type: 'LineString', coordinates: [p(10, 8), p(80, 8), p(80, 9.5), p(10, 9.5)] }, velden: { parcours: { doeken: [{ p: 'eth', van: 10, tot: 15, zijde: 'parcours' }, { p: 'eth', van: 80, tot: 85, zijde: 'parcours' }] } } };
    const r = parcoursRollen({ items: [heen, tong], lagen: [], elementenMap, inst });
    const st = r.doekStukken.filter((d) => d.id === 't');
    const a = st.filter((d) => d.lijn[0][1] < 51 + 8.5 / KY); const b = st.filter((d) => d.lijn[0][1] > 51 + 9 / KY);
    expect(a.length).toBeGreaterThan(0); expect(b.length).toBeGreaterThan(0);
    expect(a.every((d) => d.kijkt[1] < -0.9)).toBe(true); // been A naar de heenweg (zuid)
    expect(b.every((d) => d.kijkt[1] > 0.9)).toBe(true); // been B naar de terugweg (noord)
  });
});
