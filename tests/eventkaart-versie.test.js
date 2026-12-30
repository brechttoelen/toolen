import { describe, it, expect } from 'vitest';
import { lijstAnders, maakAnders, metAnders, metUitsnede, volledig, weerVolgen } from '@/components/eventkaart/versie';
const H = () => ({ papier: { formaat: 'A2' }, uitsnede: { schaal: 2000, hoek: 0, centrum: [2.9, 51.2] }, taal: 'nl', regels: [{ id: 'a', aan: true, naam: { nl: 'Toilet' }, kleur: '#111111' }, { id: 'b', aan: true, naam: { nl: 'EHBO' } }, { id: 'c', aan: true }], los: [{ id: 'x', ll: [1, 2] }], schuif: { p: [10, 4], q: [2, 2], 'l:p': [1, 1] }, straten: { keuze: { Dijk: { dx: 4, dy: 2 } } } });
const kopie = (x) => JSON.parse(JSON.stringify(x)); const heen = (h, n) => metAnders(h, kopie(maakAnders(h, n)));
describe('versies van een drukkaart', () => {
  it('bewaart niets zolang er niets anders is', () => { expect(maakAnders(H(), H())).toEqual({}); expect(metAnders(H(), {})).toEqual(H()); });
  it('volgt de hoofdkaart, behalve waar de versie anders is', () => {
    const n = H(); n.papier.formaat = 'A4'; n.regels[0].kleur = '#ff0000'; n.regels.splice(1, 1); n.los.push({ id: 'y', ll: [3, 4] }); const d = kopie(maakAnders(H(), n)); expect(metAnders(H(), d)).toEqual(n);
    const h = H(); h.regels[0].naam.nl = 'Toiletten'; h.regels.push({ id: 'd', aan: true }); h.los[0].ll = [9, 9]; const v = metAnders(h, d);
    expect(v.regels.map((r) => r.id)).toEqual(['a', 'c', 'd']); expect(v.regels[0]).toMatchObject({ kleur: '#ff0000', naam: { nl: 'Toiletten' } }); expect(v.los.map((x) => x.ll)).toEqual([[9, 9], [3, 4]]); expect(v.papier.formaat).toBe('A4');
  });
  it('volgorde, wissen en lijsten zonder id kloppen heen en terug', () => { const n = H(); n.regels.reverse(); n.regels.splice(1, 0, { id: 'z' }); delete n.schuif.q; n.uitsnede.centrum = [3, 51]; delete n.taal; expect(heen(H(), n)).toEqual(n); const h = H(); h.regels.splice(1, 0, { id: 'n' }); expect(metAnders(h, maakAnders(H(), n)).regels.map((r) => r.id).sort()).toEqual(['a', 'b', 'c', 'n', 'z']); });
  it('verschoven iconen schalen mee en blijven volgen', () => {
    const n = H(); n.uitsnede.schaal = 4000; n.schuif = { p: [5, 2], q: [1, 1], 'l:p': [1, 1] }; n.straten.keuze.Dijk = { dx: 2, dy: 1 }; const d = maakAnders(H(), n); expect(Object.keys(d.$o)).toEqual(['uitsnede']);
    const h = H(); h.schuif.p = [20, 0]; expect(metAnders(h, d).schuif.p).toEqual([10, 0]); n.schuif.q = [7, 7]; expect(Object.keys(maakAnders(H(), n).$o.schuif.$o)).toEqual(['q']);
  });
  it('toont wat anders is en laat het weer volgen', () => { const n = H(); n.regels[0].kleur = '#ff0000'; n.regels.splice(2, 1); n.taal = 'fr'; const d = maakAnders(H(), n); const l = lijstAnders(H(), d); expect(l.map((x) => x.naam)).toEqual(['Taal', 'Elementen uit het plan']); expect(l[1].stukken.map((s) => [s.id, s.wat])).toEqual([['a', 'Aangepast'], ['c', 'Weggelaten']]); const e = weerVolgen(weerVolgen(d, 'regels', 'c'), 'taal'); expect(metAnders(H(), e).regels).toHaveLength(3); expect(metAnders(H(), e).taal).toBe('nl'); expect(weerVolgen(e, 'regels', 'a')).toEqual({}); });
  it('zet versies onder hun hoofdkaart en neemt de jongste datum', () => { const l = volledig([{ id: 'v', instellingen: { volgt: 'h', anders: { $o: { taal: { $v: 'fr' } } } }, updated_at: '2026-01-01' }, { id: 'los', instellingen: H() }, { id: 'h', instellingen: H(), updated_at: '2026-02-01' }]); expect(l.map((x) => x.id)).toEqual(['los', 'h', 'v']); expect(l[2].instellingen.taal).toBe('fr'); expect(l[2].updated_at).toBe('2026-02-01'); expect(l[2].hoofd.id).toBe('h'); });
  it('eigen plaatsen schalen mee, ook als de hoofdkaart een andere schaal krijgt', () => {
    const n = H(); n.schuif.q = [8, 0]; const d = maakAnders(H(), n); const h = H(); h.uitsnede.schaal = 4000; h.schuif = { p: [5, 2], q: [1, 1], 'l:p': [1, 1] }; expect(metAnders(h, d).schuif).toEqual({ p: [5, 2], q: [4, 0], 'l:p': [1, 1] });
    let v = H(); for (let i = 0; i < 60; i++) v = metUitsnede(H(), v, { ...v.uitsnede, schaal: 2000 + ((i * 977) % 9000) }); expect(Object.keys(maakAnders(H(), v).$o)).toEqual(['uitsnede']); expect(maakAnders(H(), metUitsnede(H(), v, H().uitsnede))).toEqual({});
  });
});
