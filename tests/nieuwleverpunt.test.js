import { describe, it, expect } from 'vitest';
import { naarNieuwLeverpunt } from '../components/fiche/materiaal';

describe('naarNieuwLeverpunt', () => {
  const staat = { lijst: [], res: [{ id: 'r1', leverancier: 'Stad Oostende', naam: 'Klapstoelen', aantal: 200, van: '2027-01-28', tot: '2027-02-01' }], leverancier: 'Stad Oostende' };
  const regel = { id: 'x1', res: true, wat: 'Klapstoelen', aantal: 200, dag: '2027-01-28', ophaal: '2027-02-01' };
  it('maakt het punt met de velden en zet de regel erop', () => {
    const u = naarNieuwLeverpunt(staat, [2.9, 51.2], { naam: ' Kant park ', dag: '2027-01-28', uur: '08:00', ophaal: '2027-02-01', contact: 'Brecht' }, [regel]);
    expect(u.lijst).toHaveLength(1);
    const lp = u.lijst[0];
    expect(lp.naam).toBe('Kant park'); expect(lp.punt).toEqual([2.9, 51.2]); expect(lp.leverancier).toBe('Stad Oostende');
    expect(lp.dag).toBe('2027-01-28'); expect(lp.uur).toBe('08:00'); expect(lp.nr).toBe(1);
    expect(lp.extra.map((e) => [e.naam, e.aantal])).toEqual([['Klapstoelen', 200]]);
    expect(u.geraakt).toEqual([lp.id]);
  });
});
