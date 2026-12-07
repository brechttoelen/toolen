import { describe, it, expect } from 'vitest';
import { tentModules } from '../components/maps/stijl';

const el = { naam: 'Pagode 5 × 5 m', breedte_m: 5, diepte_m: 5, eigenschappen: { familie: 'Pagode' } };
const item = (breedte, extra = {}) => ({ parameters: { midden: [2.9, 51.2], breedte, diepte: 5, ...extra } });

describe('tentModules', () => {
  it('telt de modules van aan elkaar gezette pagodes', () => {
    expect(tentModules(item(15), el)).toBe(3);
    expect(tentModules(item(5), el)).toBe(1);
  });
  it('laat een vrij gerekte maat en andere tenten met rust', () => {
    expect(tentModules(item(12), el)).toBe(1);
    expect(tentModules(item(15), { ...el, naam: 'Kadertent 10 m', eigenschappen: { familie: 'Kadertent' } })).toBe(1);
  });
});
