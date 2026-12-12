import { describe, it, expect } from 'vitest';
import { inEenheid, maat } from '../components/maps/bouwerkop';

describe('m/mm', () => {
  it('maat toont meter of millimeter', () => {
    expect(maat(1.036, 'm')).toBe('1,04 m'); expect(maat(1.036, 'mm')).toBe('1036 mm'); expect(maat(2.5, 'mm', true)).toBe('2500');
  });
  it('inEenheid laat een veld in meter ongemoeid', () => {
    const p = { step: 0.1, min: 2, max: 8, value: 2.75, onChange: () => {} };
    expect(inEenheid('m', p)).toBe(p);
  });
  it('inEenheid toont mm en geeft meters terug', () => {
    let gekregen = null;
    const p = inEenheid('mm', { step: 0.05, min: 0, max: 2, value: 2.75, onChange: (e) => { gekregen = e.target.value; } });
    expect(p.value).toBe(2750); expect(p.step).toBe(50); expect(p.max).toBe(2000); expect(p.min).toBe(0);
    p.onChange({ target: { value: '1250' } }); expect(Number(gekregen)).toBeCloseTo(1.25, 9);
    p.onChange({ target: { value: '' } }); expect(gekregen).toBe('');
  });
});

describe('m/mm: plaatshouder en lege waarde', () => {
  it('rekent een plaatshouder met komma om en laat tekst staan', () => {
    expect(inEenheid('mm', { placeholder: '2,07' }).placeholder).toBe('2070');
    expect(inEenheid('mm', { placeholder: 'volgt de punten' }).placeholder).toBe('volgt de punten');
  });
  it('een leeg veld blijft leeg, tekstwaarden worden getallen', () => {
    expect(inEenheid('mm', { value: '' }).value).toBe('');
    expect(inEenheid('mm', { value: '0.5', step: '0.05' })).toMatchObject({ value: 500, step: 50 });
  });
});
