import { describe, it, expect } from 'vitest';
import { groepVoorstel, nieuweGroep } from '@/components/eventkaart/groepen';
import { maakGegevens } from '@/components/eventkaart/publicatie';
import { maakScene } from '@/components/eventkaart/scene';
import { bladProjectie } from '@/components/eventkaart/projectie';
import { bladVan, iconenKaart } from '@/components/eventkaart/motor';
import { metStandaard } from '@/components/eventkaart/instellingen';
import { zoekIn } from '@/components/eventkaart/publiek/zoek';

const L = (id, dx, dy = 0) => ({ id, soort: 'icoon', ll: [2.9 + dx / 69700, 51.22 + dy / 111300], icoon: 'basis-ster', kleur: '#211e2e', teken: '#ffffff', plaatje: true, naam: { nl: `VIP ${id}` }, label: { nl: id }, vast: true });
const los = [L('Skybox', 0), L('Lunch', 30), L('Club', -30), L('Beobank', 160), L('Thermae', 0, 200), L('Tailor', 60, 220)]; const G = { ...nieuweGroep([], { nl: 'VIP Area Finish' }), id: 'g', leden: ['los:Skybox', 'los:Lunch', 'los:Club'] };
const inst = (o = {}) => metStandaard({ toon: { straten: false }, uitsnede: { centrum: [2.9, 51.221], schaal: 2000, hoek: 0 }, los, groepen: [G], ...o }); const scene = (o, voor = 'druk') => { const i = inst(o); return maakScene(i, { proj: bladProjectie(bladVan(i)), items: [], elementen: new Map(), iconen: iconenKaart([]), voor }); };
const maak = (bi = {}, o = {}) => { const g = maakGegevens({ kaartInst: inst(o), bez: { instellingen: { talen: ['nl'], ...bi } }, grond: {}, gegevens: { items: [], elementen: new Map(), iconen: new Map() }, iconen: iconenKaart([]), planNaam: 'Test' }); return g.data || g; };
describe('groepen', () => {
  it('druk: afzonderlijk of samen, met één plaatje', () => { expect(scene().plekken).toHaveLength(6); const S = scene({ groepDruk: 'samen' }); expect(S.plekken).toHaveLength(4); const g = S.plekken.find((p) => p.groep); expect(g.naamtekst).toBe('VIP Area Finish'); expect(g.b).toBeGreaterThan(g.h); expect(scene({ groepDruk: 'samen', groepen: [{ ...G, vorm: 'icoon' }] }).plekken.find((p) => p.groep).plaatje).toBe(false); });
  it('het groepsicoon is te verslepen', () => { const a = scene({ groepDruk: 'samen' }).plekken.find((p) => p.groep); const b = scene({ groepDruk: 'samen', schuif: { 'groep:g': [5, 5] } }).plekken.find((p) => p.groep); expect(b.x).toBeCloseTo(a.ax + 5, 1); });
  it('digitaal: één groep met haar plekken; per kaart uit te zetten', () => { const D = maak(); expect(D.groepen).toHaveLength(1); expect(D.groepen[0]).toMatchObject({ id: 'groep:g', naam: { nl: 'VIP Area Finish' }, leden: ['Skybox', 'Lunch', 'Club'] }); expect(D.plekken).toHaveLength(6); expect(maak({ groepen: { g: 'apart' } }).groepen).toBeUndefined(); expect(maak({}, { groepDruk: 'samen' }).groepen).toHaveLength(1); });
  it('één zichtbare plek is geen groep', () => { expect(maak({ soorten: { 'los-Lunch': { zicht: 'niet' }, 'los-Club': { zicht: 'niet' } } }).groepen).toBeUndefined(); });
  it('een plek in een groep blijft te vinden op naam', () => { expect(zoekIn(maak(), 'skybox', 'nl').some((x) => /Skybox/.test(x.id))).toBe(true); });
  it('stelt voor wat dicht bij elkaar ligt', () => { const i = inst({ groepen: [] }); const S = scene({ groepen: [] }); expect(groepVoorstel(i, S.plekken, 0.5).map((g) => g.map((p) => p.los.id).sort())).toEqual([['Club', 'Lunch', 'Skybox'], ['Tailor', 'Thermae']]); });
});
