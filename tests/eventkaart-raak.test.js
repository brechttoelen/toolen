// Een tik op de tent opent hetzelfde als een tik op het icoon.
import { describe, it, expect } from 'vitest';
import { omtrek, silhouet, silhouetten, raakVormen } from '@/components/eventkaart/raak';
const V = (x, y, b, h) => [[x, y], [x + b, y], [x + b, y + h], [x, y + h]];
describe('raakvormen', () => {
  it('omtrek is bol en klopt', () => { expect(omtrek([...V(0, 0, 10, 10), [5, 5]])).toHaveLength(4); });
  it('telt de hoogte van de tekening mee, de schaduw niet', () => { const s = silhouet({ ring: V(0, 10, 10, 10), v: [{ d: 'M0 0L10 0L10 1Z', dekking: 0.13 }, { d: 'M0 6L10 6L10 20L0 20Z' }] }); expect(Math.min(...s.map((p) => p[1]))).toBe(6); });
  it('kiest de kleinste vorm rond het punt, en niets als er niets ligt', () => { const S = silhouetten([{ ring: V(0, 0, 100, 100) }, { ring: V(10, 10, 10, 10) }]); expect(raakVormen([[15, 15]], S)).toEqual([S[1].r]); expect(raakVormen([[15, 15], [50, 50]], S)).toHaveLength(2); expect(raakVormen([[500, 0]], S)).toEqual([]); });
});
