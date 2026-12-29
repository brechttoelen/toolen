import { describe, it, expect } from 'vitest';
import fs from 'fs';
import { maakScene } from '@/components/eventkaart/scene';
import { bladProjectie } from '@/components/eventkaart/projectie';
import { metStandaard, nieuweRegel } from '@/components/eventkaart/instellingen';
import { iconenKaart } from '@/components/eventkaart/motor';
import { zetLettertype } from '@/components/eventkaart/lettertype';
import { opIcoon, plaatjeMaat } from '@/components/eventkaart/plaatje';

const F = 'public/fonts/kaart/'; for (const f of fs.readdirSync(F).filter((x) => x.endsWith('.woff'))) { const b = fs.readFileSync(F + f); zetLettertype(f.replace('.woff', ''), b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }
const items = [{ id: 'i', naam: 'Tent', soort: 'punt', geometrie: { type: 'Point', coordinates: [2.9001, 51.22] } }];
const los = (id, naam, o = {}) => ({ id, soort: 'icoon', ll: [2.9, 51.22], icoon: 'basis-vip', kleur: '#211e2e', teken: '#f1cf6b', naam: { nl: naam }, plaatje: true, groep: { nl: 'VIP' }, plaatsing: 'op', vast: true, ...o });
const scene = (L, o = {}) => { const inst = metStandaard({ toon: { straten: false }, uitsnede: { centrum: [2.9, 51.22], schaal: 1000, hoek: 0 }, los: L, ...o }); return maakScene(inst, { proj: bladProjectie({ ...inst.uitsnede, papier: inst.papier, afloop: 0 }), items, elementen: new Map(), iconen: iconenKaart([]), taal: 'nl' }); };
describe('naamplaatje', () => {
  it('zet teken en naam samen, zonder los label', () => { const [p] = scene([los('a', 'VIP Club', { label: { nl: 'Club' } })]).plekken; expect(p).toMatchObject({ plaatje: true, tekst: 'Club', label: '', tekstkleur: '#ffffff' }); expect(p.b).toBeGreaterThan(p.h * 1.5); expect(scene([los('a', 'Skybox')]).plekken[0].tekst).toBe('Skybox'); });
  it('een groep geeft één regel in de legende', () => { expect(scene([los('a', 'Club'), los('b', 'Skybox'), los('c', 'Lunch', { groep: {} })]).legende.map((q) => q.naam)).toEqual(['VIP', 'Lunch']); });
  it('andere iconen blijven van het hele plaatje af', () => { const r = nieuweRegel({ id: 'r', naam: { nl: 'Tent' }, bron: { soort: 'items', ids: ['i'] } }); const s = scene([los('a', 'Lunch Thermae Palace')], { regels: [r] }); const [p, q] = [s.plekken.find((x) => x.los), s.plekken.find((x) => x.regel)]; expect(opIcoon(p, [q.x, q.y], 8, 3)).toBe(false); });
  it('twee regels: smaller en hoger; een klik telt over de hele breedte', () => { const a = plaatjeMaat('Lunch Thermae Palace', 3); const b = plaatjeMaat('Lunch\nThermae Palace', 3); expect(b.b).toBeLessThan(a.b); expect(b.h).toBeGreaterThan(a.h); expect(opIcoon({ x: 0, y: 0, ...a }, [a.b / 2 - 0.1, 0], 8)).toBe(true); expect(opIcoon({ x: 0, y: 0, m: 8 }, [5, 0], 8)).toBe(false); });
  it('werkt ook bij een soort uit het plan', () => { const s = scene([], { regels: [nieuweRegel({ id: 'r', naam: { nl: 'EHBO' }, bron: { soort: 'items', ids: ['i'] }, plaatje: true })] }); expect(s.plekken[0]).toMatchObject({ plaatje: true, tekst: 'EHBO' }); });
});
