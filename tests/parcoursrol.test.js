import { describe, it, expect } from 'vitest';
import { parcoursRollen, hoofdParcours, inbeeldGeojson, inbeeldCijfers } from '../components/maps/parcoursrol';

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
    expect(inbeeldCijfers(r)).toBe('Parcours 100 m · 3 afsluitingen · Safetyzone 40 m · Publiek 150 m');
  });
});
