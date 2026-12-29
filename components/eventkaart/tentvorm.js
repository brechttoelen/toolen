// Een tent op de kaart in dezelfde vorm als in de 3D-weergave: zadeldak, booghal, The Ark, pagode, vouwtent, stretchtent of
// zeildoek. De maten en de dakhoogte komen uit de tentbouwer (components/maps/tentbouw.js), dus wat daar wijzigt, wijzigt hier mee.
import { isTentBouw, tentAssen, tentSegmenten, doekHoogte, sailOmtrek, sailPieken, stretchMasten, stretchPalen, dakSoort, standaardWandVan } from '../maps/tentbouw';
import { padRecht } from './meetkunde';
import { rechtsom } from './diepte';

const dmp = (hex, f) => { const a = parseInt(hex.slice(1), 16); const b = 0x1b2430; const k = (s) => Math.round(((a >> s) & 255) * (1 - f) + ((b >> s) & 255) * f); return `#${((1 << 24) | (k(16) << 16) | (k(8) << 8) | k(0)).toString(16).slice(1)}`; };
const ZON = [-0.52, -0.4, 0.755]; // van linksboven, y naar onder
export const heeftTentvorm = (it, el) => !!it && isTentBouw(el) && !!it.parameters?.midden && it.geometrie?.type === 'Polygon';

// naar: [lng, lat] → mm op het blad. k: mm per meter. op: mm omhoog per meter hoogte. kleur null = de kleur van het doek zelf.
export function tentVormen(it, el, { naar, k, op, kleur = null }) {
  const as = tentAssen(it, el); if (!as || !(as.m.L > 0) || !(as.m.B > 0)) return null; const { m } = as; const t = it.velden?.tent || {}; const f = op / k;
  const doek = (i) => kleur || dakSoort(t.dakPer?.[i] || t.doek || t.dak || (m.type === 'sail' ? 'zeildoek' : m.vorm === 'ark' ? 'goudzand' : 'wit')).kleur;
  const G = (x, y) => { const p = naar(as.naarGeo([x, y])); return [p[0] / k, p[1] / k]; }; const S = ([x, y, h]) => [x * k, y * k - h * op]; const V = (x, y, h) => { const g = G(x, y); return [g[0], g[1], h]; };
  const vlakken = []; const lijnen = [];
  const vlak = (P, basis, wand) => { // P: hoeken in 3D; de normaal wijst naar buiten (omhoog voor een dak)
    let n = [0, 0, 0]; for (let i = 0; i < P.length; i++) { const a = P[i]; const b = P[(i + 1) % P.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); } const l = Math.hypot(...n) || 1; n = n.map((v) => v / l); if (wand ? n[0] * wand[0] + n[1] * wand[1] < 0 : n[2] < 0) n = n.map((v) => -v);
    if (n[1] * f + n[2] <= 0.001) return; const licht = n[0] * ZON[0] + n[1] * ZON[1] + n[2] * ZON[2]; const d = wand ? 0.13 + 0.13 * Math.max(0, -licht) : Math.min(0.34, Math.max(0, (0.8 - licht) * 0.42)); vlakken.push({ y: Math.max(...P.map((q) => q[1])), z: wand ? 1 : 0, kl: dmp(basis, Math.round(d * 40) / 40), p: P.map(S) }); };
  // Omtrek voor de schaduw en, bij gebogen of vrije vormen, de zijkant
  const rand = m.type === 'sail' ? sailOmtrek(m).slice(0, -1) : [[0, 0], [m.L, 0], [m.L, m.B], [0, m.B]]; const vrij = m.type === 'stretch' || m.type === 'sail'; const H = (x, y) => doekHoogte(m, t, Math.max(0, Math.min(m.L, x)), Math.max(0, Math.min(m.B, y)));
  const sch = m.nok * op; const uit = [{ d: padRecht(rechtsom(rand.map(([x, y]) => { const g = G(x, y); return [g[0] * k + sch * 0.42, g[1] * k + sch * 0.3]; })), true), vul: '#000000', dekking: 0.13 }];
  // Dak
  if (vrij) { // Doek over masten: vlakken van de rand naar de dichtste mast, in twee stappen zodat het hol oploopt, en een ingesneden rand tussen de randpalen.
    const top = m.type === 'sail' ? sailPieken(m, t).map(([x, y]) => [x, y]) : stretchMasten(m, t).map((q) => [q.x, q.y]); const palen = m.type === 'sail' ? rand : stretchPalen(m, t).map((q) => [q.x, q.y]); const c = [m.L / 2, m.B / 2]; const om = palen.length > 3 ? palen.flatMap((p, i) => { const q = palen[(i + 1) % palen.length]; const h = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; const l = Math.hypot(c[0] - h[0], c[1] - h[1]) || 1; return [p, [h[0] + ((c[0] - h[0]) / l) * 0.45, h[1] + ((c[1] - h[1]) / l) * 0.45]]; }) : rand;
    const dicht = om.map((p) => top.reduce((u, q) => (Math.hypot(q[0] - p[0], q[1] - p[1]) < Math.hypot(u[0] - p[0], u[1] - p[1]) - 1e-6 ? q : u))); const tussen = (p, q) => [p[0] + (q[0] - p[0]) * 0.5, p[1] + (q[1] - p[1]) * 0.5]; const X = (p) => V(p[0], p[1], H(p[0], p[1]));
    for (let i = 0; i < om.length; i += 1) { const j = (i + 1) % om.length; const p1 = tussen(om[i], dicht[i]); const q1 = tussen(om[j], dicht[j]); vlak([X(om[i]), X(om[j]), X(q1), X(p1)], doek(0)); vlak(dicht[i] === dicht[j] ? [X(p1), X(q1), X(dicht[i])] : [X(p1), X(q1), X(dicht[j]), X(dicht[i])], doek(0)); } }
  else if (m.type === 'pagode' || m.type === 'vouw') for (let i = 0; i < m.n; i++) { const a = i * m.travee; const b = a + m.travee; const Q = [[a, 0], [b, 0], [b, m.B], [a, m.B]]; const hol = m.type === 'pagode' ? 0.42 : 0; for (let j = 0; j < 4; j++) { const p = Q[j]; const q = Q[(j + 1) % 4]; const c = [(a + b) / 2, m.B / 2]; const top = V(c[0], c[1], m.nok); if (!hol) { vlak([V(...p, m.zijH), V(...q, m.zijH), top], doek(i)); continue; } // een pagode loopt hol omhoog naar de punt
      const h1 = m.zijH + (m.nok - m.zijH) * 0.3; const mid = (z) => [z[0] + (c[0] - z[0]) * 0.55, z[1] + (c[1] - z[1]) * 0.55]; vlak([V(...p, m.zijH), V(...q, m.zijH), V(...mid(q), h1), V(...mid(p), h1)], doek(i)); vlak([V(...mid(p), h1), V(...mid(q), h1), top], doek(i)); } }
  else { const st = m.type === 'kader' ? [0, 0.5, 1] : Array.from({ length: 25 }, (_, i) => i / 24); for (let i = 0; i < m.n; i++) { if (i && doek(i) === doek(i - 1)) continue; let e = i + 1; while (e < m.n && doek(e) === doek(i)) e++; for (let j = 0; j + 1 < st.length; j++) { const y0 = st[j] * m.B; const y1 = st[j + 1] * m.B; vlak([V(i * m.travee, y0, H(0, y0)), V(e * m.travee, y0, H(0, y0)), V(e * m.travee, y1, H(0, y1)), V(i * m.travee, y1, H(0, y1))], doek(i)); } }
    if (m.travee * k > 0.9) for (let i = 1; i < m.n; i++) lijnen.push(st.map((s) => S(V(i * m.travee, s * m.B, H(0, s * m.B)))));
    // Gevels boven de zijwand
    for (const [x, zij] of [[0, -1], [m.L, 1]]) { const g0 = G(m.L / 2, m.B / 2); const g1 = G(x, m.B / 2); vlak([...st.map((s) => V(x, s * m.B, H(x, s * m.B)))], doek(zij < 0 ? 0 : m.n - 1), [g1[0] - g0[0], g1[1] - g0[1]]); } }
  // Wanden: open zijden donker, ramen en glas lichtblauw
  if (!vrij) { const g0 = G(m.L / 2, m.B / 2); for (const sg of tentSegmenten(m, t)) { if (!'LRVA'.includes(sg.zijde)) continue; const w0 = t.wanden?.[sg.key]; const w = typeof w0 === 'string' ? w0 : standaardWandVan(m, sg); const basis = doek(Math.min(m.n - 1, sg.i || 0)); const kl = w === 'open' || w === 'opgerold' ? dmp(basis, 0.36) : /glas|raam|transparant/.test(w) ? '#cfe3f2' : basis; const g1 = sg.zijde === 'L' ? G(m.L / 2, 0) : sg.zijde === 'R' ? G(m.L / 2, m.B) : sg.zijde === 'V' ? G(0, m.B / 2) : G(m.L, m.B / 2); vlak([V(...sg.a, 0), V(...sg.b, 0), V(...sg.b, m.zijH), V(...sg.a, m.zijH)], kl, [g1[0] - g0[0], g1[1] - g0[1]]); } }
  vlakken.sort((a, b) => a.y - b.y || a.z - b.z);
  // Buren met dezelfde kleur worden één pad; een haarlijn in eigen kleur dicht de naden.
  for (const v of vlakken) { const d = padRecht(v.p, true); const l = uit[uit.length - 1]; if (l.vul === v.kl && !l.dekking) l.d += d; else uit.push({ d, vul: v.kl, lijn: v.kl, dikte: 0.05 }); }
  if (lijnen.length) uit.push({ d: lijnen.map((l) => padRecht(l, false)).join(''), lijn: dmp(doek(0), 0.24), dikte: 0.09 });
  return { o: Math.max(...rand.map(([x, y]) => G(x, y)[1])) * k, ring: rand.map(([x, y]) => G(x, y).map((v) => v * k)), v: uit };
}
