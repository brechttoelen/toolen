import { test, expect } from 'vitest';
import { bouwScene } from '../components/maps/stelling/scene';
import { delenVan, stellingAfgeleid } from '../components/maps/stellingbouw';
import { doekLijst } from '../components/maps/doekenPdf';

// Voetgangersbrug met trappen, tralieligger over de doorgang en een portaal van 2,47 m (zoals Brug 7).
function brug() {
  const st = { maten: { x: { 0: 0.73, 1: 1.57, 2: 0.73, 3: 2.57, 7: 2.57, 8: 0.73, 9: 1.57, 10: 0.73 }, y: {} }, vakken: {}, leuningStandaard: 'net' };
  const B = (h) => ({ h, soort: 'bordes' }); const T = (h, laag, r, m) => ({ h, r, laag, trap: 'voetganger', soort: 'trap', module: m });
  const Vr = () => ({ h: 3.33, vrij: true, soort: 'vloer', vrijH: 2.75, ligger: 'tralie', liggerH: 0.53, portaal: 2.47, doorgang: true });
  const kol = [B(0.33), T(1.33, 0.33, 0, '1.57x1.00'), B(1.33), T(3.33, 1.33, 0, '2.57x2.00'), Vr(), Vr(), Vr(), T(3.33, 1.33, 2, '2.57x2.00'), B(1.33), T(1.33, 0.33, 2, '1.57x1.00'), B(0.33)];
  kol.forEach((v, i) => { for (let j = 0; j < 3; j++) st.vakken[`${i},${j}`] = { ...v }; });
  return st;
}
const cellen = (st) => {
  const delen = delenVan(st); const afs = delen.map((dl) => stellingAfgeleid(dl.d, { verbonden: dl.verbonden })); const uit = []; const nop = () => {};
  bouwScene({ st, delen, afs, mini: false, doekMap: new Map() }, { quad: nop, lijn: nop, voet: nop, rozet: nop, beeld: nop, label: nop, ladder: nop, vloerligger: nop, pen: nop, doel: (d) => { if (d.soort === 'cel') uit.push(d); } });
  return uit;
};

test('de overspanning is aanklikbaar: ligger, leuning en portaal, enkel aan de buitenzijden', () => {
  const c = cellen(brug());
  for (const i of [4, 5, 6]) for (const rs of [`${i},0,3`, `${i},2,1`]) expect(c.filter((x) => x.rs === rs).map((x) => [x.z0, x.z1])).toEqual([[2.75, 3.33], [3.33, 4.13], [4.13, 5.63]]);
  expect(c.some((x) => x.rs === '5,0,1' || x.rs === '5,1,1')).toBe(false); // geen onzichtbare vlakken binnenin
});

test('doek over de hele overspanning en vijfhoek onder de trap krijgen de juiste maten', () => {
  const st = brug();
  st.doeken = [{ id: 'm', soort: 'vlak', randen: ['4,0,3', '5,0,3', '6,0,3'], van: 2.75, tot: 5.63 }, { id: 'l', soort: 'zijkant', randen: ['2,0,3', '3,0,3'] }];
  const [midden, links] = doekLijst(st);
  expect([Math.round(midden.plat.L * 1000), Math.round(midden.plat.H * 1000)]).toEqual([6216, 2880]);
  expect(links.plat.pts.map((p) => p.map((x) => Math.round(x * 1000)))).toEqual([[0, 500], [730, 500], [3300, 2500], [3300, 0], [0, 0]]);
});
