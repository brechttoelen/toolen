import { describe, it, expect } from 'vitest';
import { gevelOpPunt, gevelLijn, gevelBotst, trapPlek, containerHoofd } from '../components/maps/containerbouw';

describe('deuren en ramen vrij plaatsen', () => {
  const L = 3; const B = 6;
  it('zet een raam op de dichtste wand, met het midden onder het punt', () => {
    const o = gevelOpPunt({ soort: 'raam', breedte: 1.2 }, L, B, [1.5, 0.1]);
    expect(o.zijde).toBe('V'); expect(o.van).toBeCloseTo(0.9, 2);
    const { a, e } = gevelLijn(o, L, B); expect((a[0] + e[0]) / 2).toBeCloseTo(1.5, 2);
  });
  it('werkt op elke zijde en houdt de opening op de wand', () => {
    for (const [p, z] of [[[2.9, 3], 'R'], [[0.1, 2], 'L'], [[1, 5.95], 'A']]) {
      const o = gevelOpPunt({ soort: 'deur' }, L, B, p); expect(o.zijde).toBe(z);
      const { a, e } = gevelLijn(o, L, B); const m = [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2];
      expect(Math.hypot(m[0] - p[0], m[1] - p[1])).toBeLessThan(0.2);
    }
    const rand = gevelOpPunt({ soort: 'raam', breedte: 1.6 }, L, B, [2.95, 0]); expect(rand.van + 1.6).toBeLessThanOrEqual(L + 1e-9);
  });
  it('ziet overlappende openingen', () => {
    const g = [{ zijde: 'V', soort: 'deur', van: 0.5 }, { zijde: 'V', soort: 'raam', van: 1.0 }, { zijde: 'A', soort: 'raam', van: 1.0 }];
    expect(gevelBotst(g, 0)).toBe(true); expect(gevelBotst(g, 2)).toBe(false);
  });
});

describe('trap zoekt zijn plek', () => {
  const trap = { breedte_m: 5.6, diepte_m: 1.4 };
  const unit = (x0, y0, gevel = []) => ({ ring: [[x0, y0], [x0 + 3, y0], [x0 + 3, y0 + 6], [x0, y0 + 6]], Lu: 3, Bu: 6, T: (q) => [x0 + q[0], y0 + q[1]], gevel });
  it('legt zich langs de lange zijde, buiten de unit', () => {
    const p = trapPlek([unit(0, 0)], trap, [4, 3]);
    expect(p.zijde).toBe('R'); expect(p.mid[0]).toBeCloseTo(3.7, 2);
    expect(Math.abs(Math.cos(p.hoek))).toBeLessThan(1e-6); // klimt langs y
  });
  it('zet het bordes voor de deur', () => {
    const p = trapPlek([unit(0, 0, [{ zijde: 'R', soort: 'deur', van: 4.8, breedte: 0.9 }])], trap, [4, 3.4]);
    expect(p.deur).toBe(true);
    // bordes (1,4 m) aan het einde van de klimrichting, rond de deur op y = 5,25
    const eind = p.mid[1] + Math.sin(p.hoek) * (5.6 / 2 - 0.7); expect(eind).toBeCloseTo(5.25, 1);
  });
  it('slaat plekken over waar iets staat en geeft niets als je te ver weg bent', () => {
    const p = trapPlek([unit(0, 0)], trap, [4, 3], (mid) => mid[0] < 3); expect(p.zijde).not.toBe('R');
    expect(trapPlek([unit(0, 0)], trap, [40, 40])).toBe(null);
  });
});

describe('opstelling als één geheel', () => {
  const el = { id: 'e', categorie: 'Units en containers', tekenwijze: 'schaal', breedte_m: 3, diepte_m: 6, naam: 'Unit' };
  const tr = { id: 't', categorie: 'Units en containers', naam: 'Buitentrap', tekenwijze: 'schaal', breedte_m: 5.6, diepte_m: 1.4 };
  const m = new Map([['e', el], ['t', tr]]);
  it('geeft altijd dezelfde unit, waar je ook klikt', () => {
    const items = [{ id: 'a', groep_id: 'g', element_id: 'e', velden: { verdieping: 1 } }, { id: 'b', groep_id: 'g', element_id: 'e', naam: 'Productie' }, { id: 'c', groep_id: 'g', element_id: 't' }];
    for (const it of items) expect(containerHoofd(it, items, m).id).toBe('b');
  });
  it('laat andere groepen en losse units met rust', () => {
    const items = [{ id: 'a', groep_id: 'g', element_id: 'e' }, { id: 'x', groep_id: 'g', element_id: 'z' }];
    expect(containerHoofd(items[0], items, m).id).toBe('a');
    expect(containerHoofd({ id: 'q', element_id: 'e' }, items, m).id).toBe('q');
  });
});

import { containerMeldingen } from '../components/maps/containerbouw';
describe('trap tegen de zijkant telt mee', () => {
  it('geen melding "geen trap" als de trap langs de lange zijde van de bovenste unit staat', () => {
    const el = { naam: 'Unit', eigenschappen: { stapelbaar: 3 } };
    const u = (id, x0, v) => ({ it: { id, velden: {} }, el, x0, x1: x0 + 3, y0: 0, y1: 6, v, H: 3, z0: v * 3 });
    const trap = { it: { id: 't', velden: {} }, el: { naam: 'Trap' }, trap: true, x0: 6, x1: 7.4, y0: 0, y1: 5.6, v: 0, H: 3 };
    const m = containerMeldingen([u('a', 0, 0), u('b', 3, 0), u('c', 3, 1), trap]);
    expect(m.some((x) => /geen trap/.test(x.tekst))).toBe(false);
    const ver = { ...trap, x0: 9, x1: 10.4 };
    expect(containerMeldingen([u('a', 0, 0), u('b', 3, 0), u('c', 3, 1), ver]).some((x) => /geen trap/.test(x.tekst))).toBe(true);
  });
});

import { plekTrap, containerPrims, unitAssen } from '../components/maps/containerbouw';
describe('trap: plan en 3D kijken dezelfde kant op', () => {
  it('het bordes in 3D ligt aan het einde van de klimrichting van het item', () => {
    for (const rot of [0, 90, 180, 270]) {
      const it = { id: 't', parameters: { midden: [3, 51], breedte: 5.6, diepte: 1.4, rot } };
      const A = unitAssen({ parameters: { midden: [3, 51], rot: 0, breedte: 1, diepte: 1 } }); const B2 = unitAssen(it);
      const T = (q) => A.vanGeo(B2.naarGeo(q)); const hk = [[0, 0], [5.6, 0], [5.6, 1.4], [0, 1.4]].map(T);
      const xs = hk.map((h) => h[0]); const ys = hk.map((h) => h[1]);
      const g = { it, el: { naam: 'Trap' }, trap: true, T, Lu: 5.6, Bu: 1.4, hk, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), v: 0, rot, H: 3, z0: 0 };
      const bordes = containerPrims([g]).find((p) => p.k === 'vlak' && p.w.every((q) => Math.abs(q[2] - 3) < 1e-6));
      const mid = [0, 1].map((k) => bordes.w.reduce((a, q) => a + q[k], 0) / bordes.w.length);
      const echt = T([5.6 - 0.7, 0.7]); // midden van het bordes volgens het item zelf
      expect(Math.hypot(mid[0] - echt[0], mid[1] - echt[1])).toBeLessThan(0.05);
    }
  });
  it('de knop "bordes achter" zet het bordes ook echt achteraan', () => {
    const g = { x0: 0, x1: 6, y0: 0, y1: 3, v: 1, it: { velden: {} } };
    const p = plekTrap(g, { breedte_m: 5.6, diepte_m: 1.4 }, 'R', 'A');
    expect(p.q).toBe(270); // klimt naar +y
  });
});
