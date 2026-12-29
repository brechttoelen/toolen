import { describe, it, expect } from 'vitest';
import { maakGegevens, soortenVan, vlakkenVan } from '@/components/eventkaart/publicatie';
import { metStandaard, nieuweZone } from '@/components/eventkaart/instellingen';
import { nieuweTekening } from '@/components/eventkaart/tekening';
import { iconenKaart } from '@/components/eventkaart/motor';
import { zoekIn, zonderDubbel } from '@/components/eventkaart/publiek/zoek';

const R = [[2.8995, 51.2198], [2.9005, 51.2198], [2.9005, 51.2202], [2.8995, 51.2202]]; const Z = (naam, o = {}) => ({ ...nieuweZone('publiek', R), id: naam, naam: { nl: naam, en: `${naam} area` }, ...o });
const inst = metStandaard({ toon: { straten: false }, uitsnede: { centrum: [2.9, 51.22], schaal: 1000, hoek: 0 }, zones: [Z('Cera'), Z('Intern', { digitaal: false }), Z('Uit', { aan: false }), Z('Stil', { zoekbaar: false })], tekening: [nieuweTekening('vlak', R, { id: 'gras', naam: { nl: 'Picknickweide' } }), nieuweTekening('vlak', R)] });
const maak = (bi = {}) => maakGegevens({ kaartInst: inst, bez: { instellingen: { talen: ['nl', 'en'], ...bi } }, grond: {}, gegevens: { items: [], elementen: new Map(), iconen: [] }, iconen: iconenKaart([]), planNaam: 'Test' });
describe('zones zoeken op de digitale kaart', () => {
  it('neemt enkel zones en vlakken met een naam die digitaal en zoekbaar zijn', () => { expect(vlakkenVan(inst).map((z) => z.id)).toEqual(['Cera', 'gras']); expect(soortenVan(inst).every((s) => s.r.zone)).toBe(true); });
  it('vindt een zone op naam, vertaling en eigen zoekwoord, met de omtrek erbij', () => { const g = maak({ soorten: { 'zone-Cera': { zoek: ['landbouw'] } } }); const D = g.data || g; const v = (q, t = 'nl') => zoekIn(D, q, t)[0]?.id; expect(v('cera')).toBe('zone-Cera'); expect(v('cera area', 'en')).toBe('zone-Cera'); expect(v('landbouw')).toBe('zone-Cera'); expect(v('picknik')).toBe('zone-gras'); expect(zoekIn(D, 'intern', 'nl')).toHaveLength(0); const p = D.plekken.find((x) => x.id === 'Cera'); expect(p.vlak).toHaveLength(4); expect(p.x).toBeGreaterThan(p.vlak[0][0]); expect(D.soorten.find((s) => s.id === 'zone-Cera')).toMatchObject({ stil: true, icoon: 'basis-plaats' }); });
  it('per kaart uit te zetten', () => { const g = maak({ soorten: { 'zone-Cera': { zicht: 'niet' } } }); expect((g.data || g).soorten.map((s) => s.id)).toEqual(['zone-gras']); });
});

it('een tent met een eigen icoon staat er maar één keer, met haar icoon', () => { const D = { soorten: [{ id: 'tent', stil: true }, { id: 'ehbo' }], plekken: [{ id: 'a', s: 'tent' }, { id: 'a', s: 'ehbo' }, { id: 'b', s: 'tent' }] }; expect(zonderDubbel(D).plekken).toEqual([{ id: 'a', s: 'ehbo' }, { id: 'b', s: 'tent' }]); const E = { ...D, plekken: D.plekken.slice(1) }; expect(zonderDubbel(E)).toBe(E); });
