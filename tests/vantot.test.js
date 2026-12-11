import { describe, it, expect } from 'vitest';
import { vanTot } from '../components/maps/vanTot';

describe('vanTot', () => {
  it('tot schuift mee als van erna komt', () => {
    expect(vanTot('2027-01-05', '2027-01-03', 'van', '2027-01-10')).toEqual({ van: '2027-01-10', tot: '2027-01-10' });
  });
  it('van schuift mee als tot ervoor komt', () => {
    expect(vanTot('2027-01-05', '2027-01-08', 'tot', '2027-01-02')).toEqual({ van: '2027-01-02', tot: '2027-01-02' });
  });
  it('laat alles staan als de volgorde klopt', () => {
    expect(vanTot('2027-01-05', '2027-01-08', 'tot', '2027-01-09')).toEqual({ van: '2027-01-05', tot: '2027-01-09' });
  });
  it('vult een lege kant enkel als dat gevraagd is', () => {
    expect(vanTot('', '', 'van', '2027-01-05T08:00', { vul: true })).toEqual({ van: '2027-01-05T08:00', tot: '2027-01-05T08:00' });
    expect(vanTot('', '', 'van', '2027-01-05')).toEqual({ van: '2027-01-05', tot: null });
  });
  it('wissen laat de andere kant staan', () => {
    expect(vanTot('2027-01-05', '2027-01-08', 'van', '')).toEqual({ van: null, tot: '2027-01-08' });
  });
});
