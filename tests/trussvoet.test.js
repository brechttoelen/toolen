import { describe, it, expect } from 'vitest';
import { trussKnopen, trussTelling } from '../components/maps/trussbouw';

describe('baseplate weghalen', () => {
  it('een poot op de vloer krijgt een baseplate, tenzij geenVoet', () => {
    const met = [{ i: 0, L: 3, a: [0, 0, 0], e: [0, 0, 3], r: 0, op: true }];
    expect(trussKnopen(met).filter((k) => k.voet)).toHaveLength(1);
    const zonder = [{ ...met[0], geenVoet: true }];
    expect(trussKnopen(zonder).filter((k) => k.voet)).toHaveLength(0);
    expect(trussTelling(zonder).voet).toBe(0);
  });
});
