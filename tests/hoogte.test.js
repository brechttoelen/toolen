import { describe, it, expect } from 'vitest';
import { leesTiff, maakGrond, bboxRond, rasterMaat, hoogteUrl , ondergrondVan, maakFoto, fotoUrl, bboxStraal, wegRingen, opWeg } from '../components/maps/hoogte';
import { parcoursRollen } from '../components/maps/parcoursrol';
import { cameraBeeld, cameraScene } from '../components/maps/inbeeldcamera';

// Een kleine TIFF zoals de dienst hem geeft: één tegel van 4 × 4 met 32-bit kommagetallen, beeld van 3 × 2.
function tiff(w, h, waarden, tegel = 4) {
  const tags = [[256, 3, w], [257, 3, h], [258, 3, 32], [259, 3, 1], [277, 3, 1], [322, 3, tegel], [323, 3, tegel], [324, 4, 0], [339, 3, 3]];
  const ifd = 8; const data = ifd + 2 + tags.length * 12 + 4; const buf = new ArrayBuffer(data + tegel * tegel * 4); const dv = new DataView(buf);
  dv.setUint16(0, 0x4949, true); dv.setUint16(2, 42, true); dv.setUint32(4, ifd, true); dv.setUint16(ifd, tags.length, true);
  tags.forEach(([t, soort, v], i) => { const o = ifd + 2 + i * 12; dv.setUint16(o, t, true); dv.setUint16(o + 2, soort, true); dv.setUint32(o + 4, 1, true); if (soort === 3) dv.setUint16(o + 8, v, true); else dv.setUint32(o + 8, t === 324 ? data : v, true); });
  for (let r = 0; r < h; r++) for (let k = 0; k < w; k++) dv.setFloat32(data + (r * tegel + k) * 4, waarden[r * w + k], true);
  return buf;
}
const KX = Math.cos((51 * Math.PI) / 180) * 111320; const KY = 110574;
const p = (x, y) => [4 + x / KX, 51 + y / KY];

describe('hoogte', () => {
  it('leest het hoogtebestand en geeft de hoogte tussen de punten', () => {
    const t = leesTiff(tiff(3, 2, [1, 2, 3, 5, -9999, 7]));
    expect(t.w).toBe(3); expect(t.h).toBe(2); expect(Array.from(t.z.slice(0, 4))).toEqual([1, 2, 3, 5]); expect(Number.isNaN(t.z[4])).toBe(true);
    const g = maakGrond({ bbox: [0, 0, 3, 2], ...t });
    expect(g.min).toBe(1); expect(g.max).toBe(7);
    expect(g.op([0.5, 1.5])).toBeCloseTo(1, 5); // linksboven = het noorden
    expect(g.op([1, 1.5])).toBeCloseTo(1.5, 5);
    expect(g.op([1.5, 0.5])).toBe(null); // geen meting
    expect(g.op([5, 5])).toBe(null);
    expect(maakGrond({ bbox: [0, 0, 1, 1], w: 1, h: 1, z: new Float32Array([NaN]) })).toBe(null);
  });
  it('vraagt een vak rond het parcours op, hoogstens 512 punten per kant', () => {
    const b = bboxRond([p(0, 0), p(1000, 400)], 100);
    const m = rasterMaat(b); expect(Math.round(m.bm)).toBe(1200); expect(Math.round(m.hm)).toBe(600); expect(m.w).toBe(512); expect(m.h).toBe(256);
    expect(rasterMaat(bboxRond([p(0, 0), p(200, 100)], 50))).toMatchObject({ w: 150, h: 100 });
    expect(hoogteUrl(b, m.w, m.h)).toContain('coverage=DHMVII_DTM_1m');
  });
  it('een heuvel tussen de camera en het doek neemt het zicht weg', () => {
    const em = new Map([['hek', { id: 'hek', tekenwijze: 'lijn', categorie: 'Hekken', naam: 'Nadar' }], ['cam', { id: 'cam', naam: 'Camera', eigenschappen: { tvcamera: { opstelling: 'statief' } } }]]);
    const inst = { afstand: 15, hoek: 25, partners: [{ id: 'eth', naam: 'Ethias', kleur: '#1D4ED8' }] };
    const items = [
      { id: 'par', geometrie: { type: 'LineString', coordinates: [p(0, 0), p(100, 0)] }, velden: { parcours: { rol: 'parcours', hoofd: true } } },
      { id: 'n1', element_id: 'hek', geometrie: { type: 'LineString', coordinates: [p(0, 4), p(100, 4)] }, velden: { parcours: { doeken: [{ p: 'eth', van: 20, tot: 40, zijde: 'parcours' }] } } },
      { id: 'c1', naam: 'CAM 1', element_id: 'cam', geometrie: { type: 'Point', coordinates: p(30, -40) }, parameters: { rot: 0 }, velden: { tvcamera: { lens: '14x' } } },
    ];
    const r = parcoursRollen({ items, lagen: [], elementenMap: em, inst });
    const vlak = cameraBeeld({ r, items, elementenMap: em });
    expect(vlak.totaal).toBe(20);
    // Een rug van 4 m hoog op 20 m voor de camera (y van -25 tot -15), de rest vlak.
    const rug = { op: (c) => { const y = (c[1] - 51) * KY; return y > -25 && y < -15 ? 4 : 0; } };
    const met = cameraBeeld({ r, items, elementenMap: em, grond: rug });
    expect(met.totaal).toBe(0); expect(met.cams[0].grond).toBe(0);
    // Staat de camera zelf op de rug, dan kijkt ze eroverheen.
    const boven = items.map((x) => (x.id === 'c1' ? { ...x, geometrie: { type: 'Point', coordinates: p(30, -20) } } : x));
    expect(cameraBeeld({ r, items: boven, elementenMap: em, grond: rug }).totaal).toBe(20);
    // Vlakke grond, maar een bomenrij van 8 m hoog (oppervlaktemodel) tussen de camera en het hek.
    const vlakG = { op: () => 0 }; const bomen = { op: (c) => { const y = (c[1] - 51) * KY; return y > -25 && y < -15 ? 8 : 0; } };
    expect(cameraBeeld({ r, items, elementenMap: em, grond: vlakG }).totaal).toBe(20);
    expect(cameraBeeld({ r, items, elementenMap: em, grond: vlakG, top: bomen }).totaal).toBe(0);
    expect(cameraScene({ cam: met.cams[0], r, items, elementenMap: em, grond: vlakG, top: bomen }).opstand.length).toBeGreaterThan(10);
    const scene = cameraScene({ cam: met.cams[0], r, items, elementenMap: em, grond: rug });
    expect(scene.terrein.max).toBeCloseTo(4, 3); expect(scene.z(0, 20)).toBeCloseTo(4, 3); expect(scene.z(0, 40)).toBe(0);
    expect(cameraScene({ cam: vlak.cams[0], r, items, elementenMap: em }).terrein).toBe(null);
  });
});

describe('luchtfoto en ondergrond', () => {
  it('herkent gras, asfalt, zand en grond aan de kleur, en geen foto aan wit', () => {
    expect(ondergrondVan([133, 137, 120])).toBe('gras'); // winterfoto: vaal groen
    expect(ondergrondVan([185, 182, 177], true)).toBe('asfalt'); // op een wegbaan uit het GRB
    expect(ondergrondVan([205, 193, 177])).toBe('zand');
    expect(ondergrondVan([90, 80, 70])).toBe('grond');
    const wegen = wegRingen({ features: [{ geometry: { type: 'Polygon', coordinates: [[[4, 51], [4.001, 51], [4.001, 51.001], [4, 51.001], [4, 51]]] } }] });
    expect(opWeg(wegen, [4.0005, 51.0005])).toBe(true); expect(opWeg(wegen, [4.002, 51.0005])).toBe(false);
    expect(ondergrondVan([255, 255, 255])).toBe(null); expect(ondergrondVan(null)).toBe(null);
  });
  it('leest de kleur op een plek uit de pixels van de foto', () => {
    const w = 10; const h = 10; const px = new Uint8ClampedArray(w * h * 4);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = (j * w + i) * 4; px[k] = i < 5 ? 95 : 214; px[k + 1] = i < 5 ? 120 : 196; px[k + 2] = i < 5 ? 70 : 160; px[k + 3] = 255; }
    const f = maakFoto({ bbox: [4, 51, 4.001, 51.001], w, h, px });
    expect(ondergrondVan(f.kleurOp([4.0002, 51.0005]))).toBe('gras'); expect(ondergrondVan(f.kleurOp([4.0008, 51.0005]))).toBe('zand');
    expect(f.kleurOp([3.9, 51])).toBe(null);
    expect(fotoUrl(bboxStraal([4, 51], 100), 512, 512)).toMatch(/LAYERS=Ortho.*BBOX=50\.99/);
  });
});
