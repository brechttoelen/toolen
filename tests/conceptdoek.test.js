import { describe, it, expect } from 'vitest';
import { beeldVerouderd, maatUit, primitieven, pijlPunten, kaderVan, conceptenPdf, leegConcept, standaardKleuren, PICTOS, maatLengte } from '../components/maps/conceptdoek';

describe('Conceptdoek', () => {
  it('leest een afmeting', () => {
    expect(maatUit('340 × 173 cm')).toEqual({ W: 3.4, H: 1.73 });
    expect(maatUit('2000x1000 mm')).toEqual({ W: 2, H: 1 });
    expect(maatUit('onzin', { W: 1, H: 1 })).toEqual({ W: 1, H: 1 });
  });
  it('pijl wijst de goede kant op', () => {
    const r = pijlPunten({ x: 0, y: 0, w: 1, h: 1, richting: 0 }); expect(r[3]).toEqual([1, 0.5]);
    const o = pijlPunten({ x: 0, y: 0, w: 1, h: 1, richting: 90 }); expect(o[3][0]).toBeCloseTo(0.5); expect(o[3][1]).toBeCloseTo(1);
  });
  it('maakt primitieven: achtergrond met bleed, vlak, tekst en picto', () => {
    const c = { ...leegConcept(3.4, 1.73), items: [
      { id: 'a', soort: 'vlak', x: 0, y: 0, w: 1, h: 1.73, kleur: '#FFC21A' },
      { id: 'b', soort: 'tekst', x: 1.2, y: 0.3, tekst: 'P1\nParking', kleur: '#FFFFFF', letter: 'titel', ch: 0.3, uitlijn: 'links' },
      { id: 'c', soort: 'picto', naam: 'bus', x: 0.1, y: 0.1, w: 0.5, h: 0.5, kleur: '#000000' },
    ], maten: [{ id: 'm', a: [0, 0], b: [3.4, 0] }] };
    const p = primitieven(c, { maten: true });
    expect(p[0]).toMatchObject({ t: 'rect', x: -0.03, w: 3.46 });
    expect(p.filter((x) => x.t === 'tekst').map((x) => x.s)).toEqual(['P1', 'Parking']);
    expect(p.filter((x) => x.t === 'poly').length).toBeGreaterThan(3);
    expect(p.find((x) => x.t === 'maat')).toBeTruthy(); expect(maatLengte(c.maten[0])).toBeCloseTo(3.4);
    expect(kaderVan(c.items[1]).h).toBeGreaterThan(0.3);
  });
  it('alle picto\'s hebben vormen binnen het vak', () => {
    for (const p of PICTOS) for (const v of p.vormen) for (const q of v.p || [v.c]) { expect(q[0]).toBeGreaterThanOrEqual(0); expect(q[0]).toBeLessThanOrEqual(1); }
  });
  it('kleuren van het event: wit en zwart altijd erbij', () => {
    expect(standaardKleuren({ kleur: '#1b3a8c' }, {})).toEqual(['#1B3A8C', '#FFC21A', '#FFFFFF', '#101828']);
  });
  it('maakt een PDF met een overzicht en twee pagina\'s per concept', async () => {
    const c = { ...leegConcept(3.4, 1.73), items: [{ id: 't', soort: 'tekst', x: 0.2, y: 0.2, tekst: 'Test', kleur: '#000000', letter: 'sub', ch: 0.1 }, { id: 'p', soort: 'picto', naam: 'verboden', x: 2, y: 0.2, w: 1, h: 1, kleur: '#D92D20' }], maten: [{ id: 'm', a: [0, 0], b: [1, 0] }] };
    const doc = await conceptenPdf([{ naam: 'A', concept: c, aantal: 3, status: 'concept' }], { bewaar: false });
    expect(doc.getNumberOfPages()).toBe(3);
  });
});

import { schaalConcept } from '../components/maps/conceptdoek';
describe('Concept naar een andere maat', () => {
  it('schaalt de inhoud mee, picto blijft vierkant', () => {
    const c = { ...leegConcept(2, 2), items: [{ id: 'v', soort: 'vlak', x: 1, y: 1, w: 1, h: 1, kleur: '#000' }, { id: 'p', soort: 'picto', naam: 'ehbo', x: 0, y: 0, w: 1, h: 1, kleur: '#000' }, { id: 't', soort: 'tekst', x: 1, y: 1, tekst: 'A', ch: 0.2, letter: 'titel' }], maten: [{ id: 'm', a: [0, 0], b: [2, 0] }] };
    const n = schaalConcept(c, 4, 1);
    expect(n.items[0]).toMatchObject({ x: 2, y: 0.5, w: 2, h: 0.5 });
    expect(n.items[1].w).toBe(n.items[1].h); expect(n.items[1].w).toBe(0.5);
    expect(n.items[2].ch).toBe(0.1); expect(n.maten[0].b).toEqual([4, 0]);
    expect(schaalConcept(c, 4, 1, false).items[0]).toEqual(c.items[0]);
  });
});

import { pijlPunten as pp2 } from '../components/maps/conceptdoek';
import { test as t2, expect as e2 } from 'vitest';
t2('pijl met bocht: punt boven, stam naar de rand, binnen het vak', () => {
  const L = pp2({ x: 0, y: 0, w: 1, h: 1, vorm: 'knikL', richting: 270 });
  e2(L).toHaveLength(9);
  e2(L[0][1]).toBeCloseTo(0, 6);
  e2(Math.min(...L.map((p) => p[0]))).toBeCloseTo(0, 6);
  for (const [px, py] of L) { e2(px).toBeGreaterThanOrEqual(-1e-9); e2(px).toBeLessThanOrEqual(1 + 1e-9); e2(py).toBeLessThanOrEqual(1 + 1e-9); }
  const R = pp2({ x: 0, y: 0, w: 1, h: 1, vorm: 'knikR', richting: 270 });
  e2(Math.max(...R.map((p) => p[0]))).toBeCloseTo(1, 6);
});

import { doekRuns, doekKleur, doekKantVan } from '../components/maps/stijl';
t2('doekRuns splitst op kant per hek', () => {
  const m = new Map([['a', { id: 'a', naam: 'A' }]]);
  const it = { velden: { doeken: ['a', 'a', 'a', null], doek_kanten: ['links', 'links', 'beide'] } };
  const r = doekRuns(it, m);
  e2(r.map((x) => `${x.van}-${x.tot}:${x.naam}:${x.kant}`)).toEqual(['1-2:A:links', '3-3:A:beide', '4-4:geen doek:null']);
  e2(doekKantVan({ velden: { doek_kant: 'rechts' } }, 5)).toBe('rechts');
  e2(doekKleur({ id: 'x' })).toMatch(/^#/);
  e2(doekKleur({ id: 'x' })).toBe(doekKleur({ id: 'x' }));
});

import { mobSoort } from '../components/maps/mobiliteit';
describe('mobSoort crew', () => {
  it('post is crew, algemene post niet', () => {
    expect(mobSoort({ velden: { post: { taak: 'Steward' } }, geometrie: { type: 'Point', coordinates: [0, 0] } })).toBe('crew');
    expect(mobSoort({ velden: { post: { algemeen: true } }, geometrie: { type: 'Point', coordinates: [0, 0] } })).toBe(null);
  });
});

describe('verouderd voorbeeldbeeld', () => {
  const d = (min, extra = {}) => ({ updated_at: new Date(1797968802725 + min * 60000).toISOString(), eigenschappen: { concept: { W: 2, H: 1, items: [] }, beeld: 'ontwerpen/flcs/1797968802725-5qo30.jpg', ...extra } });
  it('is verouderd als het doek na het beeld nog wijzigde', () => { expect(beeldVerouderd(d(60))).toBe(true); expect(beeldVerouderd(d(0.1))).toBe(false); });
  it('laat definitieve drukbestanden en gewone doeken met rust', () => { expect(beeldVerouderd(d(60, { concept_status: 'definitief', bestand: 'x.pdf' }))).toBe(false); expect(beeldVerouderd(d(60, { concept: null }))).toBe(false); expect(beeldVerouderd(d(60, { beeld: 'https://elders/x.jpg' }))).toBe(false); expect(beeldVerouderd(null)).toBe(false); });
});
