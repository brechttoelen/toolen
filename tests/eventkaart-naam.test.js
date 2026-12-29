import { describe, it, expect } from 'vitest';
import { maakScene } from '@/components/eventkaart/scene';
import { bladProjectie } from '@/components/eventkaart/projectie';
import { metStandaard, nieuweRegel } from '@/components/eventkaart/instellingen';
import { iconenKaart } from '@/components/eventkaart/motor';
import { metBreuk, zetNaam } from '@/components/eventkaart/naamstijl';

import { zetLettertype } from '@/components/eventkaart/lettertype';
import fs from 'fs';

const F = 'public/fonts/kaart/'; for (const f of fs.readdirSync(F).filter((x) => x.endsWith('.woff'))) { const b = fs.readFileSync(F + f); zetLettertype(f.replace('.woff', ''), b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }
const items = [2.9, 2.9004].map((x, i) => ({ id: `i${i}`, naam: `Staantribune ${i}`, soort: 'punt', geometrie: { type: 'Point', coordinates: [x, 51.22] } }));
const labels = (ids, o = {}, taal = 'en') => { const inst = metStandaard({ taal, toon: { straten: false }, uitsnede: { centrum: [2.9002, 51.22], schaal: 1000, hoek: 0 }, regels: [nieuweRegel({ id: 'r', labels: true, naam: { nl: 'Tribune by Beobank', en: 'Grandstand by Beobank' }, bron: { soort: 'items', ids }, ...o })] }); return maakScene(inst, { proj: bladProjectie({ ...inst.uitsnede, papier: inst.papier, afloop: 0 }), items, elementen: new Map(), iconen: iconenKaart([]), taal }).plekken.map((p) => p.label); };
describe('naam bij het icoon', () => {
  it('één ding: de naam van de regel, in de taal van de kaart', () => { expect(labels(['i0'])).toEqual(['Grandstand by Beobank']); expect(labels(['i0'], {}, 'nl')).toEqual(['Tribune by Beobank']); });
  it('een eigen naam per item gaat voor', () => { expect(labels(['i0'], { namen: { i0: { en: 'North stand' } } })).toEqual(['North stand']); });
  it('meerdere dingen: elk zijn eigen naam, en samen de naam van de regel', () => { expect(labels(['i0', 'i1'])).toEqual(['Staantribune 0', 'Staantribune 1']); expect(labels(['i0', 'i1'], { samen: 60 })).toEqual(['Grandstand by Beobank']); expect(labels(['i0'], { naam: { nl: '' } })).toEqual(['Staantribune 0']); });
});
describe('kant en regels van de naam', () => {
  const zet = (np) => { const inst = metStandaard({ taal: 'en', toon: { straten: false }, naamplek: { 'r:i0': np }, uitsnede: { centrum: [2.9, 51.22], schaal: 1000, hoek: 0 }, regels: [nieuweRegel({ id: 'r', labels: true, naam: { en: 'The Beach Barn Fan zone' }, bron: { soort: 'items', ids: ['i0'] } })] }); return maakScene(inst, { proj: bladProjectie({ ...inst.uitsnede, papier: inst.papier, afloop: 0 }), items, elementen: new Map(), iconen: iconenKaart([]), taal: 'en' }).plekken[0]; };
  it('zet de naam aan elke kant van het icoon', () => { const [o, b, l, r] = ['onder', 'boven', 'links', 'rechts'].map((kant) => zet({ kant })); expect(o.ly).toBeGreaterThan(o.y + 4); expect(b.ly).toBeLessThan(b.y - 4); expect(l.lx).toBeLessThan(l.x - 4); expect(l.ly).toBe(l.y); expect(r.lx).toBeGreaterThan(r.x + 4); expect(zet(undefined).ly).toBe(o.ly); });
  it('splitst op een goede plaats of waar je kiest', () => { expect(metBreuk({ breek: { auto: true } }, 'The Beach Barn Fan zone', 'en')).toBe('The Beach Barn\nFan zone'); expect(metBreuk({ breek: { auto: true } }, 'Fan zone Beach by Leapmotor', 'en')).toBe('Fan zone Beach\nby Leapmotor'); expect(metBreuk({ breek: { auto: true, en: 1 } }, 'Hippo Dome Fan zone', 'en')).toBe('Hippo\nDome Fan zone'); expect(metBreuk({ breek: { auto: true } }, 'Start', 'en')).toBe('Start'); expect(metBreuk({ breek: null }, 'Hippo Dome', 'en')).toBe('Hippo Dome'); });
  it('twee regels blijven vrij van het icoon', () => { const een = zet({}); const twee = zet({ breek: { auto: true } }); expect(twee.lb).toBeLessThan(een.lb); expect(twee.ly - twee.lh / 2).toBeCloseTo(een.ly - een.lh / 2, 3); });
  it('een andere kant wist enkel de verschuiving van die naam', () => { const u = zetNaam({ naamplek: { a: { breek: { auto: true } } }, schuif: { 'l:a': [1, 1], a: [2, 2], 'l:b': [3, 3] } }, ['a'], { kant: 'links' }); expect(u).toEqual({ naamplek: { a: { breek: { auto: true }, kant: 'links' } }, schuif: { a: [2, 2], 'l:b': [3, 3] } }); });
});
