import { describe, it, expect } from 'vitest';
import { telNorm } from '../components/fiche/telefoon';

describe('telNorm', () => {
  it('zet nummers in één vorm', () => {
    expect(telNorm('0487 30 83 83')).toBe('+32 487 30 83 83');
    expect(telNorm('32495655800')).toBe('+32 495 65 58 00');
    expect(telNorm('+32 (0)496 569 773')).toBe('+32 496 56 97 73');
    expect(telNorm('59446362')).toBe('+32 59 44 63 62');
    expect(telNorm('059 65 01 06 / 016 15 13 05')).toBe('+32 59 65 01 06 / +32 16 15 13 05');
    expect(telNorm('+41 (0) 79 915 47 12')).toBe('+41 79 915 47 12');
    expect(telNorm('+31 – (0) 6 – 82 65 26 95')).toBe('+31 6 82 65 26 95');
    expect(telNorm('03 123 45 67')).toBe('+32 3 123 45 67');
    expect(telNorm('+31 475 46 84 18')).toBe('+31 475 46 84 18');
    expect(telNorm('+31 45 535 06 22')).toBe('+31 45 535 06 22');
    expect(telNorm('bel de receptie')).toBe('bel de receptie');
  });
});
