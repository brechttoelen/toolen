import { describe, it, expect } from 'vitest';
import * as T from 'three';
import { rechtZetten } from '../components/maps/bouwerPdf';

describe('rechtZetten', () => {
  it('zet een schuine truss recht met de lange zijde horizontaal', () => {
    for (const graden of [45, -30, 90, 10]) {
      const g = new T.Group(); const m = new T.Mesh(new T.BoxGeometry(4, 3.4, 0.3)); m.rotation.y = (graden * Math.PI) / 180; g.add(m);
      rechtZetten(T, g);
      const s = new T.Box3().setFromObject(g).getSize(new T.Vector3());
      expect(s.x).toBeCloseTo(4, 1); expect(s.z).toBeCloseTo(0.3, 1);
    }
  });
  it('laat een rechte constructie staan', () => {
    const g = new T.Group(); g.add(new T.Mesh(new T.BoxGeometry(6, 3, 2)));
    expect(rechtZetten(T, g)).toBe(0); expect(g.rotation.y).toBe(0);
  });
});
