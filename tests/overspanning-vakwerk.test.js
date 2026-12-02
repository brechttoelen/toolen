import { test, expect } from 'vitest';
import { stellingAfgeleid } from '../components/maps/stellingbouw';
import { bouwScene } from '../components/maps/stelling/scene';
import { delenVan } from '../components/maps/stellingbouw';

// Helling van 6 vakken, twee breed, met een vrije overspanning van twee vakken (2 en 3) op een vrije hoogte van 0,5 m.
function helling(ligger) {
  const vakken = {};
  for (let i = 0; i < 6; i++) for (const j of [0, 1]) vakken[`${i},${j}`] = { h: 0.5 * (i + 1), laag: 0.5 * i, r: 0, soort: 'helling', ...(i === 2 || i === 3 ? { vrij: true, doorgang: true, vrijH: 0.4, ligger } : {}) };
  return { maten: { x: {}, y: {} }, vakken };
}

test('onder een brede overspanning ligt ook in het midden een ligger', () => {
  const af = stellingAfgeleid(helling('tralie'));
  const langs = af.spannen.filter((sp) => sp.k % 2 === 1);
  expect(langs.length).toBe(3); expect(langs.filter((sp) => sp.binnen).length).toBe(1);
  expect(langs.every((sp) => sp.randen.length === 2)).toBe(true);
});

test('hellend dek met een vrije hoogte: vakwerk met vlakke onderkant, tralieligger onderaan als die gekozen is', () => {
  const af = stellingAfgeleid(helling('tralie')); const sp = af.spannen.find((x) => x.k === 3 && !x.binnen);
  expect(sp.ligger).toBe('vakwerk'); expect(sp.onder).toBe('tralie');
  expect(stellingAfgeleid(helling('vakwerk')).spannen.find((x) => x.k === 3 && !x.binnen).onder).toBe(null);
  // In de 3D ligt de onderrand van het vakwerk op één hoogte (laagste dek − D), niet evenwijdig met de helling.
  const st = helling('tralie'); const delen = delenVan(st); const afs = delen.map((dl) => stellingAfgeleid(dl.d, { verbonden: dl.verbonden })); const lijnen = []; const nop = () => {};
  bouwScene({ st, delen, afs, mini: false, doekMap: new Map() }, { quad: nop, lijn: (a, b, kl) => lijnen.push([a, b, kl]), voet: nop, rozet: nop, beeld: nop, label: nop, ladder: nop, vloerligger: nop, pen: nop, doel: nop });
  const zB = 1.0 - afs[0].spannen.find((x) => x.k === 3 && !x.binnen).D;
  const vlak = lijnen.filter(([a, b]) => Math.abs(a[2] - zB) < 0.001 && Math.abs(b[2] - zB) < 0.001 && Math.abs(Math.hypot(b[0] - a[0], b[1] - a[1]) - 4.144) < 0.01);
  expect(vlak.length).toBeGreaterThanOrEqual(3); // onderrand op de drie rijen
  expect(lijnen.some(([, , kl]) => kl === '#8FA9C4')).toBe(true); // de tralieligger
});
