import { describe, it, expect } from 'vitest';
import { opSite, afgemeld } from '../components/fiche/machines';

describe('machine met huurperiodes', () => {
  const e = { perioden: [{ van: 1, tot: 5 }, { van: 10, tot: 12 }, { van: 15, tot: 20 }], van: 1, tot: 20 };
  it('op de site binnen elke periode, niet ertussen', () => {
    expect(opSite(e, 3)).toBe(true); expect(opSite(e, 11)).toBe(true); expect(opSite(e, 7)).toBe(false); expect(opSite(e, 21)).toBe(false);
  });
  it('afgemeld enkel tussen periodes', () => {
    expect(afgemeld(e, 7)).toBe(true); expect(afgemeld(e, 13)).toBe(true); expect(afgemeld(e, 3)).toBe(false); expect(afgemeld(e, 0)).toBe(false); expect(afgemeld(e, 22)).toBe(false);
  });
  it('één periode: nooit afgemeld', () => {
    expect(afgemeld({ perioden: [{ van: 1, tot: 5 }], van: 1, tot: 5 }, 7)).toBe(false);
  });
});
