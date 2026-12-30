import { expect, it } from 'vitest';
import { opGras, padRingen } from '@/components/eventkaart/scene';
const vak = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]]; const og = { groen: [vak(0, 0, 100, 60)], wegen: [vak(0, 50, 100, 80)] };
it('herkent of een zone op gras ligt', () => { expect(opGras([vak(10, 10, 40, 65)], og)).toBe(true); expect(opGras([vak(10, 45, 40, 80)], og)).toBe(false); expect(opGras([vak(200, 0, 220, 20)], og)).toBe(false); expect(opGras([vak(0, 0, 1, 1)], { groen: [] })).toBe(false); });
it('maakt van een getekend pad weer punten', () => { const [r] = padRingen('M0 0L10 0C10 5 10 5 10 10H0Z', 2); expect(r).toEqual([[0, 0], [10, 0], [10, 5], [10, 10], [0, 10]]); });
