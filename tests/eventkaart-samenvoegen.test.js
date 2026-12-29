import { describe, it, expect } from 'vitest';
import { drieweg } from '@/components/eventkaart/samenvoegen';
const basis = { doorsteek: { a: [-9.5] }, schuif: { x: [1, 2] }, regels: [{ id: 'r1', groot: 2, bron: { ids: ['a', 'b'] } }, { id: 'r2' }], los: [{ id: 'l1', ll: [1, 1] }] };
describe('tegelijk aan dezelfde kaart', () => {
  it('eigen doorsteken blijven als iemand anders intussen een brug toevoegt', () => { const mijn = { ...basis, doorsteek: { a: [-9.5, 4], c: [1] } }; const ander = { ...basis, regels: [{ id: 'r1', groot: 2, bron: { ids: ['a', 'b', 'c'] } }, { id: 'r2' }] }; const u = drieweg(basis, mijn, ander); expect(u.doorsteek).toEqual({ a: [-9.5, 4], c: [1] }); expect(u.regels[0].bron.ids).toEqual(['a', 'b', 'c']); });
  it('weghalen en toevoegen aan beide kanten', () => { const u = drieweg(basis, { ...basis, regels: [basis.regels[0]], los: [...basis.los, { id: 'l2' }] }, { ...basis, regels: [...basis.regels, { id: 'r3' }], los: [] }); expect(u.regels.map((r) => r.id)).toEqual(['r1', 'r3']); expect(u.los.map((r) => r.id)).toEqual(['l2']); });
  it('hetzelfde gewijzigd: wat op het scherm staat telt, en een plaats wordt nooit half gemengd', () => { const u = drieweg(basis, { ...basis, schuif: { x: [5, 2] } }, { ...basis, schuif: { x: [1, 9], y: [3, 3] } }); expect(u.schuif).toEqual({ x: [5, 2], y: [3, 3] }); });
  it('wat iemand weghaalde en jij wijzigde, blijft', () => { const u = drieweg(basis, { ...basis, regels: [{ ...basis.regels[0], groot: 3 }, { id: 'r2' }] }, { ...basis, regels: [{ id: 'r2' }] }); expect(u.regels.map((r) => r.id)).toEqual(['r1', 'r2']); });
});
