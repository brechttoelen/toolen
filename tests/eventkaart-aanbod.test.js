import { describe, it, expect } from 'vitest';
import { herken, isEten, aanbodLijst, aanbodVan } from '@/components/eventkaart/aanbod';
import { maakGegevens } from '@/components/eventkaart/publicatie';
import { metStandaard, nieuweRegel } from '@/components/eventkaart/instellingen';
import { iconenKaart } from '@/components/eventkaart/motor';
import { zoekIn, bijSoort } from '@/components/eventkaart/publiek/zoek';

const E = new Map([['f', 'Bevers · Container 20 ft Frituur / hamburger'], ['l', 'Bevers · Container 20 ft Chicken & Co / Loempia'], ['d', 'Bevers · Drankkraam met tapwagen 6 × 6'], ['x', 'Leverancier X · Container 3']].map(([id, naam]) => [id, { id, naam }]));
const vak = (x) => ({ type: 'Polygon', coordinates: [[[x, 51.22], [x + 0.00008, 51.22], [x + 0.00008, 51.22004], [x, 51.22004], [x, 51.22]]] });
const items = [['1', 'f', 2.9], ['2', 'd', 2.9001], ['3', 'x', 2.9002], ['4', 'l', 2.903]].map(([id, element_id, x]) => ({ id, element_id, geometrie: vak(x), velden: {}, parameters: {} }));
const maak = (soort = {}) => { const r = { ...(nieuweRegel ? nieuweRegel({}) : {}), id: 'eten', aan: true, vorm: 'icoon', icoon: 'basis-eten', kleur: '#0a0', teken: '#fff', naam: { nl: 'Eten en drinken', en: 'Food and drinks' }, bron: { soort: 'soorten', elementen: ['f', 'l', 'd', 'x'] }, samen: 60, zonder: [], namen: {} }; const g = maakGegevens({ kaartInst: metStandaard({ toon: { straten: false }, uitsnede: { centrum: [2.9015, 51.22], schaal: 2000, hoek: 0 }, regels: [r] }), bez: { instellingen: { talen: ['nl', 'en'], soorten: { eten: soort } } }, grond: {}, gegevens: { items, elementen: E, iconen: [] }, iconen: iconenKaart([]), planNaam: 'Test' }); return g.data || g; };

describe('wat krijg je bij eten en drinken', () => {
  it('herkent de soorten in de naam van de kraam', () => { expect(herken('Bevers · Container 20 ft Pizza & pasta')).toEqual(['pizza', 'pasta']); expect(herken('Bevers · Container 10 ft Koffie + wafel')).toEqual(['wafel', 'koffie']); expect(herken('Barrier')).toEqual([]); });
  it('staat vanzelf aan bij eten, niet bij afval of een sportbar op naam', () => { expect(isEten({ naam: { nl: 'Eten en drinken' } })).toBe(true); expect(isEten({ naam: { nl: 'Container Recyclage Food' } })).toBe(false); expect(isEten({ naam: { nl: 'Toiletten' } })).toBe(false); });
  it('zet per icoon het aanbod online, zonder leverancier of onbekende kraam', () => { const D = maak(); const namen = D.plekken.map((p) => p.aanbod.map((k) => D.aanbod.find((a) => a.id === k).naam.nl)).sort(); expect(namen).toEqual([['Frieten', 'Hamburgers', 'Dranken'], ['Kip', 'Loempia’s']]); expect(JSON.stringify(D)).not.toMatch(/Bevers|Leverancier|Container/); });
  it('vindt een plek op wat je zoekt', () => { const D = maak(); for (const [q, naam] of [['friet', 'Frieten'], ['bier', 'Dranken'], ['burger', 'Hamburgers']]) { const x = zoekIn(D, q, 'nl')[0]; expect(D.aanbod.find((a) => a.id === x.id)?.naam.nl).toBe(naam); expect(D.plekken.filter((p) => bijSoort(p, x.id))).toHaveLength(1); } });
  it('uitzetten, hernoemen en een onbekende kraam benoemen', () => { const D = maak({ aanbod: { uit: ['drank'], namen: { friet: { nl: 'Frietjes' }, 'el-x': { nl: 'Oesters' } } } }); expect(D.aanbod.map((a) => a.naam.nl).sort()).toEqual(['Frietjes', 'Hamburgers', 'Kip', 'Loempia’s', 'Oesters']); expect(D.aanbod.find((a) => a.naam.nl === 'Frietjes').naam.en).toBe('Fries'); expect(maak({ aanbod: { aan: false } }).aanbod).toBeUndefined(); });
  it('geeft het paneel het aantal kramen', () => { const l = aanbodLijst(items, E, {}); expect(l.find((x) => x.k === 'el-x')).toMatchObject({ n: 1, aan: false, bekend: false }); expect(aanbodVan(items, E, {})).not.toContain('el-x'); });
});
