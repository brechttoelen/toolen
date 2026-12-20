import { describe, it, expect } from 'vitest';
import { opgegeven } from '../components/maps/mobiliteit';

describe('opgegeven aantal plaatsen', () => {
  it('0 telt als opgegeven, leeg niet', () => {
    expect(opgegeven(0)).toBe(0);
    expect(opgegeven('0')).toBe(0);
    expect(opgegeven(120)).toBe(120);
    expect(opgegeven(null)).toBe(null);
    expect(opgegeven(undefined)).toBe(null);
    expect(opgegeven('')).toBe(null);
    expect(opgegeven(-3)).toBe(null);
  });
});
