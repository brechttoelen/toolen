import { describe, it, expect } from 'vitest';
import { dichtsteBeeld, draaiVan, extraFotos, laadVolgorde, opNaam } from '@/components/eventkaart/beelden';
const id = (i) => `11111111-1111-1111-1111-${String(i).padStart(12, '0')}`; const reeks = (n) => Array.from({ length: n }, (_, i) => id(i));
import { kolommen } from '@/components/eventkaart/publiek/rondkijken';
describe('beelden bij een plek', () => {
  it('houdt enkel geldige foto’s over, hoogstens acht samen', () => { expect(extraFotos({})).toEqual([]); expect(extraFotos({ foto: id(0), fotos: [...reeks(3), '../geheim'] })).toEqual([id(1), id(2)]); expect(extraFotos({ fotos: reeks(20) })).toHaveLength(7); });
  it('toont een draaibeeld pas als er genoeg beelden zijn', () => { expect(draaiVan({ draai: reeks(5) })).toEqual([]); expect(draaiVan({ draai: reeks(36) })).toHaveLength(36); });
  it('zet bestanden in de volgorde van hun nummer', () => expect(opNaam([{ name: 'a-10.jpg' }, { name: 'a-2.jpg' }]).map((f) => f.name)).toEqual(['a-2.jpg', 'a-10.jpg']));
  it('laadt eerst een grof rondje en slaat niets over', () => { const l = laadVolgorde(36); expect(l.slice(0, 6)).toEqual([0, 6, 12, 18, 24, 30]); expect([...l].sort((a, b) => a - b)).toEqual(Array.from({ length: 36 }, (_, i) => i)); });
  it('kijkt binnen recht vooruit, met evenveel links als rechts, en nooit buiten het beeld', () => { const k = kolommen(800, 600, 3600, 800); expect(k[0].h).toBeCloseTo(-k[k.length - 1].h, 6); expect(Math.min(...k.map((q) => q.y))).toBeGreaterThanOrEqual(0); expect(k[200].d).toBeGreaterThan(k[0].d); expect(k[200].d).toBeLessThan(800); });
  it('kiest het dichtste beeld dat er al is, ook over de naad', () => { const heb = (i) => i === 0 || i === 18; expect(dichtsteBeeld(36, 34, heb)).toBe(0); expect(dichtsteBeeld(36, -20, heb)).toBe(18); expect(dichtsteBeeld(36, 3, () => false)).toBe(-1); });
});
