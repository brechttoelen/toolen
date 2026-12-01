import { describe, it, expect } from 'vitest';
import { kanTot, kanTotTekst } from '../components/fiche/dagen';
import { momentDagen, momentKort } from '../components/fiche/bestelling';

const plan = { wedstrijd_van: '2027-01-30', wedstrijd_tot: '2027-01-31' };

describe('vrije dag bij een levering of ophaling', () => {
  it('vaste dag: geen periode', () => {
    expect(kanTot({ anker: 'einde', dag: 4, dagen: 1, vrije_dag: false })).toBe(null);
    expect(kanTot({ anker: 'einde', dag: 4, dagen: 3, vrije_dag: false })).toBe(null);
  });
  it('vrije dag: één regel in de planning, met de laatste dag erbij', () => {
    const l = { anker: 'einde', dag: 4, dagen: 3, vrije_dag: true, uur_van: '08:00:00' };
    expect(kanTot(l)).toEqual({ anker: 'einde', dag: 6 });
    expect(momentDagen(plan, l)).toHaveLength(1);
    expect(kanTotTekst(plan, l)).toBe('kan t/m za 6 feb');
    expect(momentKort(plan, l)).toBe('tussen do 4 feb en za 6 feb 08:00');
  });
  it('werk over meerdere dagen blijft elke dag staan', () => {
    expect(momentDagen(plan, { anker: 'start', dag: -3, dagen: 3 })).toHaveLength(3);
  });
});
