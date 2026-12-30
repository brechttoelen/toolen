import { describe, expect, it } from 'vitest';
import { FORMAATLIJST, formaatInst, formaatKeuze, perFormaat } from '@/components/eventkaart/formaatblad';
import { bladProjectie } from '@/components/eventkaart/projectie';
import { metStandaard } from '@/components/eventkaart/instellingen';
const punten = [[2.895, 51.219], [2.908, 51.219], [2.908, 51.229], [2.895, 51.229]]; const inst = metStandaard({ papier: { formaat: 'A2' }, uitsnede: { centrum: [2.9, 51.224], schaal: 2290, hoek: 0 }, schuif: { p: [10, 0] }, legende: { x: 280, y: 480 } }); const vakken = { legende: { x: 280, y: 480, b: 120, h: 80 } };
describe('kaart in verschillende formaten', () => {
  it.each(FORMAATLIJST.map((f) => [f.naam, f]))('%s: juiste verhouding, alles op het blad en de legende erbinnen', (_, f) => {
    const p = perFormaat(formaatKeuze(inst), f); const { inst: n, maal, maat } = formaatInst(inst, f, { punten, vakken, vrij: 8, legende: true, groot: p.groot }); const { b, h } = n.papier; expect(b / h).toBeCloseTo(maat[0] / maat[1], 6); if (f.mm) { expect(b * maal).toBeCloseTo(f.mm[0], 6); expect(n.papier.afloop * maal).toBeCloseTo(3, 6); }
    const P = bladProjectie({ ...n.uitsnede, papier: n.papier }); for (const q of punten.map((x) => P.mm(x))) { expect(q[0]).toBeGreaterThan(6); expect(q[0]).toBeLessThan(b - 6); expect(q[1]).toBeGreaterThan(6); expect(q[1]).toBeLessThan(h - 6); }
    const m = n.legende.b / inst.legende.b; expect(n.legende.x).toBeGreaterThanOrEqual(5); expect(n.legende.x + 120 * m).toBeLessThanOrEqual(b - 4.9); expect(n.legende.y + 80 * m).toBeLessThanOrEqual(h - 4.9); expect(n.schuif.p[0]).toBeCloseTo((10 * 2290) / n.uitsnede.schaal, 1);
  });
  it('een liggende kaart geeft een liggende A4, en de drukkaart zelf verandert niet', () => { const l = { ...inst, papier: { ...inst.papier, liggend: true } }; const voor = JSON.stringify(l); const { maat } = formaatInst(l, FORMAATLIJST[0], { punten }); expect(maat).toEqual([297, 210]); expect(JSON.stringify(l)).toBe(voor); });
  it('schuift opzij voor de legende als er plaats is', () => { const f = FORMAATLIJST[1]; const x = (legende) => { const { inst: n } = formaatInst(inst, f, { punten, vakken, legende, groot: 160, vrij: 8 }); return bladProjectie({ ...n.uitsnede, papier: n.papier }).mm(punten[1])[0]; }; expect(x(true)).toBeLessThan(x(false) - 10); });
});
