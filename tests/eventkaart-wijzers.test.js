import { describe, it, expect } from 'vitest';
import { maakScene } from '@/components/eventkaart/scene';
import { bladProjectie } from '@/components/eventkaart/projectie';
import { metStandaard, nieuweRegel } from '@/components/eventkaart/instellingen';
import { iconenKaart } from '@/components/eventkaart/motor';
import { bolErbij, bolNaar, bolWeg } from '@/components/eventkaart/wijzers';

const items = [2.9, 2.9004, 2.9008].map((x, i) => ({ id: `i${i}`, naam: `Kraam ${i}`, soort: 'punt', geometrie: { type: 'Point', coordinates: [x, 51.22] } }));
const scene = (o = {}, regel = {}) => { const inst = metStandaard({ toon: { straten: false }, uitsnede: { centrum: [2.9004, 51.22], schaal: 1000, hoek: 0 }, regels: [nieuweRegel({ id: 'r', naam: { nl: 'Eten' }, bron: { soort: 'items', ids: ['i0', 'i1', 'i2'] }, samen: 100, ...regel })], ...o }); return maakScene(inst, { proj: bladProjectie({ ...inst.uitsnede, papier: inst.papier, afloop: 0 }), items, elementen: new Map(), iconen: iconenKaart([]), taal: 'nl' }); };
const paden = (s) => JSON.stringify(s.lagen.find((l) => l.id === 'iconen'));
describe('één icoon, meer aanwijsbolletjes', () => {
  it('wijst naar elke plek die je aanduidt, ook voor een los icoon', () => { const s = scene({ wijsMeer: { 'r:i0': [[2.901, 51.2205], [2.899, 51.2195]], 'los:x': [[2.9012, 51.221]] }, los: [{ id: 'x', soort: 'icoon', ll: [2.9, 51.221], icoon: 'basis-info', kleur: '#124c8c', plaatsing: 'op', vast: true }] }); const [r, l] = [s.plekken.find((p) => p.sleutel === 'r:i0'), s.plekken.find((p) => p.sleutel === 'los:x')]; expect(r.meer.map((q) => q.i)).toEqual([0, 1]); expect(l.meer).toHaveLength(1); expect(r.meer[0].x).toBeGreaterThan(r.x); expect(paden(s).length).toBeGreaterThan(paden(scene()).length); });
  it('wijst op vraag naar alles wat samengenomen is, zonder dubbele bolletjes', () => { expect(scene().plekken[0].meer).toHaveLength(0); expect(scene({}, { wijsAlle: true }).plekken[0].meer.map((q) => q.i)).toEqual([null, null]); expect(scene({ wijsMeer: { 'r:i0': [[2.9004, 51.22]] } }, { wijsAlle: true }).plekken[0].meer).toHaveLength(2); });
  it('bolletjes toevoegen, verzetten en weghalen', () => { let i = { wijsMeer: {} }; i = bolErbij(i, 'a', [1, 1]); i = bolErbij(i, 'a', [2, 2]); expect(bolNaar(i, 'a', 1, [3, 3]).wijsMeer.a).toEqual([[1, 1], [3, 3]]); i = bolWeg(i, 'a', 0); expect(i.wijsMeer).toEqual({ a: [[2, 2]] }); expect(bolWeg(i, 'a', 0).wijsMeer).toEqual({}); });
});
