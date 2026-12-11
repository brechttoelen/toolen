import { describe, it, expect } from 'vitest';
import { isOpPlek, leverTitel, rittenOpPlek, samenTeVoegen, voegRittenSamen, OP_PLEK } from '../components/maps/leverpunten';

const lp = (id, x) => ({ id, nr: 1, punt: [3, 51], leverancier: 'Stad Oostende', dag: '2027-01-25', uur: '08:00', ophaal_dag: '', ophaal_uur: '', bestemming: OP_PLEK, items: [], ...x });

describe('leveren op de plek: per rit', () => {
  it('herkent ritten op de plek en noemt ze naar de leverancier', () => {
    expect(isOpPlek(lp('a'))).toBe(true);
    expect(isOpPlek({ id: 'b', bestemming: '' })).toBe(false);
    expect(leverTitel(lp('a'))).toBe('Levering Stad Oostende');
    expect(leverTitel({ nr: 4 })).toBe('Leverpunt 4');
  });
  it('vindt ritten van dezelfde leverancier en wat op hetzelfde moment rijdt', () => {
    const l = [lp('a', { items: ['1'] }), lp('b', { items: ['2'] }), lp('c', { dag: '2027-01-26' }), lp('d', { leverancier: 'D-plates' }), { id: 'e', punt: [0, 0], leverancier: 'Stad Oostende', dag: '2027-01-25', uur: '08:00' }];
    expect(rittenOpPlek(l, 'stad oostende').map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(samenTeVoegen(l).map((g) => g.map((x) => x.id))).toEqual([['a', 'b']]);
  });
  it('samenvoegen: één rit met alle plekken, de planningregel blijft', () => {
    const l = [lp('a', { items: ['1'] }), lp('b', { items: ['2'], levering_id: 'L2', extra: [{ id: 'x', naam: 'Kabel', aantal: 1 }] })];
    const r = voegRittenSamen(l, ['a', 'b'], () => [4, 52]);
    expect(r.lijst).toHaveLength(1);
    expect(r.doel).toMatchObject({ id: 'a', items: ['1', '2'], levering_id: 'L2', punt: [4, 52], opPlek: true });
    expect(r.doel.extra).toHaveLength(1);
    expect(r.weg.map((x) => x.id)).toEqual(['b']);
  });
});
