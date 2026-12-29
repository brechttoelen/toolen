// Meetkunde voor de eventkaart: vlakken samenvoegen, verbreden en vloeiend maken.
// Een vlak is een lijst ringen [[x, y], ...] in meter; buitenringen en gaten draaien tegengesteld (regel "nonzero").
import ClipperLib from 'clipper-lib';

const S = 100; // clipper rekent met gehele getallen: centimeters
const { ClipType, PolyFillType, PolyType, JoinType, EndType } = ClipperLib;
const naarC = (ringen) => ringen.filter((r) => r.length > 2).map((r) => r.map(([x, y]) => ({ X: Math.round(x * S), Y: Math.round(y * S) })));
const vanC = (paden) => paden.map((p) => p.map((q) => [q.X / S, q.Y / S]));

function voer(soort, a, b = []) {
  const c = new ClipperLib.Clipper(); const uit = new ClipperLib.Paths();
  c.StrictlySimple = true;
  const A = naarC(a); const B = naarC(b);
  if (!A.length) return soort === ClipType.ctUnion ? vanC(ClipperLib.Clipper.SimplifyPolygons(B, PolyFillType.pftNonZero)) : [];
  c.AddPaths(A, PolyType.ptSubject, true); if (B.length) c.AddPaths(B, PolyType.ptClip, true);
  c.Execute(soort, uit, PolyFillType.pftNonZero, PolyFillType.pftNonZero);
  return vanC(uit);
}
export const unie = (a, b = []) => voer(ClipType.ctUnion, a, b);
export const doorsnede = (a, b) => (a.length && b.length ? voer(ClipType.ctIntersection, a, b) : []);
export const verschil = (a, b) => (a.length ? voer(ClipType.ctDifference, a, b) : []);

// Verbreden (d > 0) of versmallen (d < 0) in meter. scherp: rechte hoeken (gebouwen).
export function buffer(ringen, d, { scherp = false } = {}) {
  if (!ringen.length || !d) return ringen;
  const o = new ClipperLib.ClipperOffset(2.5, 4); const uit = new ClipperLib.Paths();
  o.AddPaths(naarC(ringen), scherp ? JoinType.jtMiter : JoinType.jtRound, EndType.etClosedPolygon);
  o.Execute(uit, d * S); return vanC(uit);
}
// Een lijn als strook met een breedte.
export function strook(lijnen, breedte, { rond = true, scherp = false } = {}) {
  const o = new ClipperLib.ClipperOffset(2.5, 4); const uit = new ClipperLib.Paths();
  const L = lijnen.filter((l) => l.length > 1).map((l) => l.map(([x, y]) => ({ X: Math.round(x * S), Y: Math.round(y * S) })));
  if (!L.length) return [];
  o.AddPaths(L, scherp ? JoinType.jtMiter : JoinType.jtRound, rond ? EndType.etOpenRound : EndType.etOpenButt); o.Execute(uit, (breedte / 2) * S); return vanC(uit);
}
// Openen en sluiten: smalle uitlopers en spleten weg.
export const zacht = (r, d) => buffer(buffer(buffer(r, d), -2 * d), d);

export function opp(ring) { let s = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]); return s / 2; }
export function kaderVan(ringen) { let a = Infinity; let b = Infinity; let c = -Infinity; let d = -Infinity; for (const r of ringen) for (const [x, y] of r) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; } return [a, b, c, d]; }
export const rechthoek = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]];
export function inRing([x, y], ring) { let in_ = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i]; const [xj, yj] = ring[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) in_ = !in_; } return in_; }
// Punt in een vlak met gaten (even-oneven telt correct voor schone ringen).
export function inVlak(p, ringen) { let n = 0; for (const r of ringen) if (inRing(p, r)) n += 1; return n % 2 === 1; }

// Ringen groeperen: elke buitenring met zijn gaten.
export function polygonen(ringen) {
  const c = new ClipperLib.Clipper(); const boom = new ClipperLib.PolyTree(); const A = naarC(ringen); if (!A.length) return [];
  c.StrictlySimple = true; c.AddPaths(A, PolyType.ptSubject, true); c.Execute(ClipType.ctUnion, boom, PolyFillType.pftNonZero, PolyFillType.pftNonZero);
  const uit = [];
  const loop = (k) => { for (const buiten of k.Childs()) { const gaten = buiten.Childs(); uit.push([vanC([buiten.Contour()])[0], ...gaten.map((g) => vanC([g.Contour()])[0])]); for (const g of gaten) loop(g); } };
  loop(boom); return uit;
}
// Kleine stukken en kleine gaten weg.
export const zonderKlein = (ringen, min, minGat = min) => polygonen(ringen).filter((p) => Math.abs(opp(p[0])) >= min).flatMap((p) => [p[0], ...p.slice(1).filter((g) => Math.abs(opp(g)) >= minGat)]);

export const lengteVan = (l) => { let s = 0; for (let i = 1; i < l.length; i++) s += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); return s; };
// Punt op afstand d langs een lijn, met de index van het stuk.
export function langs(l, d) {
  let s = 0;
  for (let i = 1; i < l.length; i++) { const v = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); if (s + v >= d && v > 0) { const f = Math.max(0, (d - s) / v); return { p: [l[i - 1][0] + (l[i][0] - l[i - 1][0]) * f, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * f], i }; } s += v; }
  return { p: l[l.length - 1], i: l.length - 1 };
}
export function herbemonster(l, stap, dicht = false) {
  const L = lengteVan(l); if (!(L > 0)) return l.slice(0, 1); const n = Math.max(dicht ? 8 : 1, Math.round(L / stap)); const uit = []; let s = 0; let i = 1;
  for (let k = 0; k < n + (dicht ? 0 : 1); k++) {
    const d = (k * L) / n; let v = 0;
    while (i < l.length) { v = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); if (s + v >= d - 1e-9 || i === l.length - 1) break; s += v; i += 1; }
    const f = v > 0 ? Math.max(0, Math.min(1, (d - s) / v)) : 0; uit.push([l[i - 1][0] + (l[i][0] - l[i - 1][0]) * f, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * f]);
  }
  return uit;
}
// Afvlakken: gelijke stappen, daarna een klokvormig gemiddelde. Eindpunten van een open lijn blijven liggen.
export function vlakAf(punten, sigma, dicht, stap = 1) {
  if (!(sigma > 0) || punten.length < 3) return punten;
  const P = herbemonster(dicht ? [...punten, punten[0]] : punten, stap, dicht); const N = P.length; if (N < 4) return P;
  const L = lengteVan(dicht ? [...P, P[0]] : P); const st = L / N || stap; const r = Math.min(Math.floor(3 * sigma / st) + 1, dicht ? Math.floor(N / 2) : N); const W = []; for (let j = 0; j <= r; j++) W.push(Math.exp(-0.5 * ((j * st) / sigma) ** 2));
  return P.map((p, i) => {
    let x = p[0]; let y = p[1]; let w = 1; const rr = dicht ? r : Math.min(r, i, N - 1 - i);
    for (let j = 1; j <= rr; j++) { const a = P[(i - j + N) % N]; const b = P[(i + j) % N]; const g = W[j]; x += (a[0] + b[0]) * g; y += (a[1] + b[1]) * g; w += 2 * g; }
    return [x / w, y / w];
  });
}
export function rondRingen(ringen, sigma, { klein = 0, stap = 2, kleinGat = Math.max(klein, 60) } = {}) {
  const uit = [];
  for (const p of polygonen(ringen)) { if (Math.abs(opp(p[0])) < klein) continue; p.forEach((ring, k) => { if (k && Math.abs(opp(ring)) < kleinGat) return; const z = vlakAf(ring, sigma, true, stap); if (z.length > 2) uit.push(z); }); }
  return unie(uit);
}
// Lijnen die bijna evenwijdig dicht bij elkaar liggen (een parcours dat heen en terug loopt) uit elkaar duwen.
export function ontspan(punten, { stap = 3, min = 7.6, rondes = 60, dicht = true } = {}) {
  const P0 = herbemonster(dicht ? [...punten, punten[0]] : punten, stap, dicht); const n = P0.length; if (n < 10) return P0;
  let P = P0.map((p) => p.slice()); const buur = (i) => (dicht ? (i + n) % n : Math.max(0, Math.min(n - 1, i)));
  const cel = Math.max(min, 1);
  for (let k = 0; k < rondes; k++) {
    const R = P.map((_, i) => { const a = P[buur(i - 1)]; const b = P[buur(i + 1)]; return [b[0] - a[0], b[1] - a[1]]; }); const D = P.map(() => [0, 0]);
    const raster = new Map(); P.forEach((p, i) => { const s = `${Math.floor(p[0] / cel)}:${Math.floor(p[1] / cel)}`; if (!raster.has(s)) raster.set(s, []); raster.get(s).push(i); });
    for (let i = 0; i < n; i++) {
      const cx = Math.floor(P[i][0] / cel); const cy = Math.floor(P[i][1] / cel);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of raster.get(`${cx + a}:${cy + b}`) || []) {
        if (j < i + 5 || (dicht && n - (j - i) < 5)) continue;
        const dx = P[i][0] - P[j][0]; const dy = P[i][1] - P[j][1]; const d = Math.hypot(dx, dy) || 0.01; if (d >= min) continue;
        const la = Math.hypot(...R[i]) * Math.hypot(...R[j]) || 1; const si = Math.abs(R[i][0] * R[j][1] - R[i][1] * R[j][0]) / la; if (si > 0.6) continue;
        const f = (min - d) * 0.22 * (1 - si); D[i][0] += (dx / d) * f; D[i][1] += (dy / d) * f; D[j][0] -= (dx / d) * f; D[j][1] -= (dy / d) * f;
      }
    }
    P = P.map((p, i) => {
      if (!dicht && (i === 0 || i === n - 1)) return p; let x = p[0] + D[i][0]; let y = p[1] + D[i][1]; const a = P[buur(i - 1)]; const b = P[buur(i + 1)];
      x += ((a[0] + b[0]) / 2 - x) * 0.42; y += ((a[1] + b[1]) / 2 - y) * 0.42; x += (P0[i][0] - x) * 0.035; y += (P0[i][1] - y) * 0.035; return [x, y];
    });
  }
  return P;
}
// Punten op een rechte weg (Douglas-Peucker), tolerantie in de eenheid van de punten.
export function vereenvoudig(l, tol) {
  if (l.length < 3 || !(tol > 0)) return l; const hou = new Uint8Array(l.length); hou[0] = hou[l.length - 1] = 1; const stapel = [[0, l.length - 1]];
  while (stapel.length) {
    const [a, b] = stapel.pop(); let m = 0; let k = -1; const dx = l[b][0] - l[a][0]; const dy = l[b][1] - l[a][1]; const L = Math.hypot(dx, dy);
    for (let i = a + 1; i < b; i++) { const d = L ? Math.abs((l[i][0] - l[a][0]) * dy - (l[i][1] - l[a][1]) * dx) / L : Math.hypot(l[i][0] - l[a][0], l[i][1] - l[a][1]); if (d > m) { m = d; k = i; } }
    if (m > tol && k > 0) { hou[k] = 1; stapel.push([a, k], [k, b]); }
  }
  return l.filter((_, i) => hou[i]);
}
export function vereenvoudigRing(r, tol) { if (r.length < 5) return r; let k = 0; let m = 0; r.forEach((p, i) => { const d = Math.hypot(p[0] - r[0][0], p[1] - r[0][1]); if (d > m) { m = d; k = i; } }); const a = vereenvoudig(r.slice(0, k + 1), tol); const b = vereenvoudig([...r.slice(k), r[0]], tol); const uit = [...a, ...b.slice(1, -1)]; return uit.length > 2 ? uit : r; }

export function dichtsteOp(l, p) {
  let b = null; let s = 0;
  for (let i = 1; i < l.length; i++) { const [ax, ay] = l[i - 1]; const dx = l[i][0] - ax; const dy = l[i][1] - ay; const L2 = dx * dx + dy * dy || 1e-12; const t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / L2)); const q = [ax + t * dx, ay + t * dy]; const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (!b || d < b.d) b = { d, p: q, i, langs: s + t * Math.sqrt(L2) }; s += Math.sqrt(L2); }
  return b;
}
// Lijn afknippen op een rechthoek: geeft de stukken die erin liggen.
export function knipLijn(l, [a, b, c, d]) {
  const uit = []; let nu = [];
  for (let i = 1; i < l.length; i++) {
    const [x0, y0] = l[i - 1]; const dx = l[i][0] - x0; const dy = l[i][1] - y0; let t0 = 0; let t1 = 1; let ok = true;
    for (const [p, q] of [[-dx, x0 - a], [dx, c - x0], [-dy, y0 - b], [dy, d - y0]]) { if (p === 0) { if (q < 0) ok = false; } else { const r = q / p; if (p < 0) { if (r > t1) ok = false; else if (r > t0) t0 = r; } else if (r < t0) ok = false; else if (r < t1) t1 = r; } }
    if (!ok) { if (nu.length > 1) uit.push(nu); nu = []; continue; }
    const p0 = [x0 + t0 * dx, y0 + t0 * dy]; const p1 = [x0 + t1 * dx, y0 + t1 * dy]; if (!nu.length) nu = [p0]; nu.push(p1); if (t1 < 1) { uit.push(nu); nu = []; }
  }
  if (nu.length > 1) uit.push(nu); return uit;
}
// Losse lijnstukken aan elkaar rijgen als hun uiteinden samenvallen.
export function rijg(lijnen, tol = 0.6) {
  const L = lijnen.filter((l) => l.length > 1).map((l) => l.slice()); const uit = []; const dicht = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= tol;
  while (L.length) {
    let nu = L.pop(); let raak = true;
    while (raak) { raak = false; for (let i = 0; i < L.length; i++) { const l = L[i]; const e = nu[nu.length - 1]; const s = nu[0]; let n = null; if (dicht(e, l[0])) n = [...nu, ...l.slice(1)]; else if (dicht(e, l[l.length - 1])) n = [...nu, ...l.slice(0, -1).reverse()]; else if (dicht(s, l[l.length - 1])) n = [...l.slice(0, -1), ...nu]; else if (dicht(s, l[0])) n = [...l.slice(1).reverse(), ...nu]; if (n) { nu = n; L.splice(i, 1); raak = true; break; } } }
    uit.push(nu);
  }
  return uit;
}

const g2 = (n) => { const s = n.toFixed(2); return s.includes('.') ? s.replace(/\.?0+$/, '') : s; };
export const padRecht = (l, dicht) => (l.length ? `M${l.map((p) => `${g2(p[0])} ${g2(p[1])}`).join('L')}${dicht ? 'Z' : ''}` : '');
// Vloeiend pad door de punten (Catmull-Rom als bezier).
export function padVloeiend(P, dicht) {
  const n = P.length; if (n < 4) return padRecht(P, dicht); let o = `M${g2(P[0][0])} ${g2(P[0][1])}`;
  for (let i = 0; i < (dicht ? n : n - 1); i++) { const a = dicht || i ? P[(i - 1 + n) % n] : P[0]; const b = P[i]; const c = P[(i + 1) % n]; const d = dicht || i + 2 < n ? P[(i + 2) % n] : P[n - 1]; o += `C${g2(b[0] + (c[0] - a[0]) / 6)} ${g2(b[1] + (c[1] - a[1]) / 6)} ${g2(c[0] - (d[0] - b[0]) / 6)} ${g2(c[1] - (d[1] - b[1]) / 6)} ${g2(c[0])} ${g2(c[1])}`; }
  return o + (dicht ? 'Z' : '');
}
export const getalKort = g2;

// Hoogtelijn: het gebied waar het raster lager ligt dan een peil, als ringen in rastercoördinaten (marching squares).
export function lagerDan(z, w, h, peil) {
  const v = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 1e6 : (z[y * w + x] === z[y * w + x] ? z[y * w + x] : 1e6)); const seg = new Map(); // eslint-disable-line no-self-compare
  const tus = (xa, ya, xb, yb) => { const a = v(xa, ya); const b = v(xb, yb); const t = a === b ? 0.5 : Math.max(0.001, Math.min(0.999, (peil - a) / (b - a))); return [xa + (xb - xa) * t, ya + (yb - ya) * t]; };
  const s = (p) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`; const zet = (a, b) => { const k = s(a); if (!seg.has(k)) seg.set(k, []); seg.get(k).push(b); };
  for (let y = -1; y < h; y++) for (let x = -1; x < w; x++) {
    const a = v(x, y) < peil; const b = v(x + 1, y) < peil; const c = v(x + 1, y + 1) < peil; const d = v(x, y + 1) < peil; const k = (a ? 8 : 0) | (b ? 4 : 0) | (c ? 2 : 0) | (d ? 1 : 0); if (!k || k === 15) continue;
    const N = () => tus(x, y, x + 1, y); const O = () => tus(x + 1, y, x + 1, y + 1); const Z = () => tus(x, y + 1, x + 1, y + 1); const W = () => tus(x, y, x, y + 1);
    const P = { 8: [[W, N]], 4: [[N, O]], 2: [[O, Z]], 1: [[Z, W]], 12: [[W, O]], 6: [[N, Z]], 3: [[O, W]], 9: [[Z, N]], 14: [[W, Z]], 7: [[N, W]], 11: [[O, N]], 13: [[Z, O]], 10: [[W, N], [O, Z]], 5: [[N, O], [Z, W]] }[k];
    for (const [p, q] of P) zet(p(), q());
  }
  const uit = [];
  while (seg.size) { const [k0, l0] = seg.entries().next().value; const ring = [k0.split(',').map(Number)]; let nu = l0.pop(); if (!l0.length) seg.delete(k0); for (let i = 0; i < 1e6; i++) { ring.push(nu); const k = s(nu); if (k === k0) break; const l = seg.get(k); if (!l) break; nu = l.pop(); if (!l.length) seg.delete(k); } if (ring.length > 3) { ring.pop(); uit.push(ring); } }
  return uit;
}
