import { describe, it, expect } from 'vitest';
import * as T from 'three';
import { metingen } from '../components/maps/maten3d';

const doos = (g, sx, sy, sz, x, y, z) => { const m = new T.Mesh(new T.BoxGeometry(sx, sy, sz)); m.position.set(x, y, z); g.add(m); };
describe('maten in 3D', () => {
  it('meet een portaal: buitenmaten en doorgang, ook schuin geplaatst', () => {
    for (const graden of [0, 35, 90]) {
      const g = new T.Group(); const p = new T.Group(); g.add(p); p.rotation.y = (graden * Math.PI) / 180;
      doos(p, 0.3, 3, 0.3, -2.5, 1.5, 0); doos(p, 0.3, 3, 0.3, 2.5, 1.5, 0); doos(p, 5.3, 0.5, 0.3, 0, 3.25, 0);
      doos(p, 0.6, 0.012, 0.6, -2.5, 0.006, 0); // baseplate: telt niet voor de doorgang
      const m = metingen(T, g);
      expect(m.breedte).toBeCloseTo(5.45, 1); // de baseplate steekt 15 cm uit expect(m.hoogte).toBeCloseTo(3.5, 1); expect(m.diepte).toBeCloseTo(0.6, 1);
      expect(m.doorgang.b - m.doorgang.a).toBeCloseTo(4.7, 1); expect(m.doorgang.h).toBeCloseTo(3.0, 1);
    }
  });
  it('geen doorgang bij een kader met doek', () => {
    const g = new T.Group(); doos(g, 2.6, 3.4, 0.3, 0, 1.7, 0);
    expect(metingen(T, g).doorgang).toBe(null);
  });
});
