import { test, expect } from 'vitest';
import { tentMaten, tentTelling, dakHoogte } from '../components/maps/tentbouw';

test('vier pop-ups naast elkaar: vier modules met elk een eigen puntdak', () => {
  const el = { naam: 'Vouwtent 3 × 3 m', breedte_m: 3, diepte_m: 3, eigenschappen: {} };
  const it = { parameters: { midden: [3, 51], breedte: 12, diepte: 3, aantal: 4 }, velden: { tent: { type: 'vouw' } } };
  const m = tentMaten(it, el);
  expect(m.n).toBe(4);
  expect(m.travee).toBe(3);
  expect(m.nok).toBeCloseTo(2.1 + 0.9, 2);
  expect(dakHoogte(m, 1.5, 1.5)).toBeCloseTo(m.nok, 2);   // punt van de eerste
  expect(dakHoogte(m, 3, 1.5)).toBeCloseTo(m.zijH, 2);    // naad tussen 1 en 2
  expect(tentTelling(it, el).find((x) => x.naam === 'Staander').aantal).toBe(16);
});
