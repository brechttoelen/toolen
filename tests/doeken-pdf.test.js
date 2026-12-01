import { test, expect } from 'vitest';
import { doekPlat } from '../components/maps/doekenPdf';

const mm = (m) => Math.round(m * 1000);

test('recht doek op de leuning: 4 vakken breed, 1 m hoog', () => {
  const top = [0, 1, 2, 3, 4].map((k) => [k * 2.072, 0, 3]); const bot = top.map((p) => [p[0], p[1], 2]);
  const p = doekPlat({ top, bot, n: [0, -1] });
  expect(mm(p.L)).toBe(8288); expect(mm(p.H)).toBe(1000); expect(p.pts.length).toBe(4); expect(p.schuin).toBe(false);
  expect(p.punten.length).toBe(2);
});

test('driehoek langs de helling: 2 vakken, van 0 tot 2 m', () => {
  const top = [[0, 0, 0], [2.072, 0, 1], [4.144, 0, 2]]; const bot = top.map((p) => [p[0], p[1], 0]);
  const p = doekPlat({ top, bot, n: [0, -1] });
  expect(mm(p.L)).toBe(4144); expect(mm(p.H)).toBe(2000); expect(p.pts.length).toBe(3); expect(p.schuin).toBe(true);
  expect(p.opp).toBeCloseTo(4.144, 3);
});

test('trapezium: helling en dan vlak', () => {
  const top = [[0, 0, 1], [2.072, 0, 2], [4.144, 0, 2]]; const bot = top.map((p) => [p[0], p[1], 0]);
  const p = doekPlat({ top, bot, n: [0, -1] });
  expect(p.pts.length).toBe(5); expect(p.punten.map((q) => mm(q.s))).toEqual([0, 2072, 4144]);
});
