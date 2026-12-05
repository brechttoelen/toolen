// Truss als vaste vorm (boog, wand, kubus, toren) met maten, zoals een stelling: rechtstreeks in het zijpaneel.
// De vorm wordt een raster (zie trussraster.js) en op dezelfde manier bewaard als in de trussbouwer.
// velden.truss.vorm = { s: 'boog'|'wand'|'kubus'|'toren', W, H, D, n } — weg zodra de truss vrij verbouwd wordt.
import { wandPunten } from './WandStudio';
import { anker, naarTrussOpslag, trussTypeVoor, trussTypeVan, TRUSS_LENGTES } from './trussbouw';
import { isRaster, rasterMaten, rasterStukken, rasterDoeken, vormPortaal, vormWand, vormKubus, vormToren } from './trussraster';

const r3 = (v) => Math.round(v * 1000) / 1000;
const eindVan = (s) => (s.op ? [s.a[0], s.a[1], s.a[2] + s.L] : [s.a[0] + Math.cos(s.r) * s.L, s.a[1] + Math.sin(s.r) * s.L, s.a[2]]);

export const VORMEN = [
  ['boog', 'Boog', 'Twee poten met een ligger erover'],
  ['wand', 'Wand', 'Meerdere vakken naast elkaar'],
  ['kubus', 'Kubus', 'Vier poten, liggers boven en onder'],
  ['toren', 'Toren', 'Eén poot'],
];
export const VORM_STD = { s: 'boog', W: 3, H: 2, D: 2, n: 2 };
export const trussLengtes = (el) => (el?.eigenschappen?.kabel_lengtes?.length ? el.eigenschappen.kabel_lengtes.map(Number).sort((a, b) => b - a) : TRUSS_LENGTES);

export function rasterVanVorm(v) {
  const W = Number(v.W) || 3; const H = Number(v.H) || 2; const D = Number(v.D) || 2; const n = Math.max(1, Math.round(Number(v.n) || 1));
  if (v.s === 'wand') return vormWand(n, W, H);
  if (v.s === 'kubus') return vormKubus(W, D, H);
  if (v.s === 'toren') return vormToren(H);
  return vormPortaal(W, H);
}

// Een raster bewaren op een item: stukken in wereldcoördinaten, ankerlijn eronder. Geeft { t, pts }.
export function rasterBewaren(it, el, R2, { doeken, type = null, extra = {} } = {}) {
  const t0 = it.velden?.truss || {};
  const B = type ? trussTypeVan(type).B : trussTypeVoor(el, t0).B; const lengtes = trussLengtes(el);
  const pts0 = wandPunten(it); const pts = pts0.length >= 2 ? pts0 : [[0, 0], [1, 0]]; const A = anker(pts);
  const R0 = isRaster(t0) && t0.raster.lijnen.length ? t0.raster : null; const o = R0?.o || R2.o || [0, 0];
  const naarW = (p) => { const w = A.naarWereld([o[0] + p[0], o[1] + p[1]]); return [w[0], w[1], p[2]]; };
  const W = rasterStukken(R2, B, lengtes).map((s, i) => ({ ...s, i, a: naarW(s.a), r: A.a0 + s.r }));
  // Ankerlijn onder de truss leggen (zelfde regel als in de trussbouwer).
  let np = pts;
  if (W.length) {
    const u = [Math.cos(A.a0), Math.sin(A.a0)]; const nn = [-Math.sin(A.a0), Math.cos(A.a0)]; const p0 = pts[0]; let s0 = Infinity; let s1 = -Infinity;
    for (const x of W) for (const q of [x.a, eindVan(x)]) { const sv = (q[0] - p0[0]) * u[0] + (q[1] - p0[1]) * u[1]; s0 = Math.min(s0, sv); s1 = Math.max(s1, sv); }
    const f = W.find((x) => !x.op) || W[0]; const w = (f.a[0] - p0[0]) * nn[0] + (f.a[1] - p0[1]) * nn[1]; if (s1 - s0 < 0.5) s1 = s0 + 0.5;
    const P = (sv) => [r3(p0[0] + u[0] * sv + nn[0] * w), r3(p0[1] + u[1] * sv + nn[1] * w)];
    np = [P(s0), P(s1)];
  }
  const o2 = anker(np).naarLokaal(A.naarWereld(o));
  const dl = doeken ?? t0.doeken ?? [];
  const t = { ...t0, ...(type ? { type } : {}), ...extra, raster: { ...R2, o: [r3(o2[0]), r3(o2[1])] }, stukken: naarTrussOpslag(np, W), doeken: rasterDoeken(R2, dl, B, lengtes) };
  return { t, pts: np };
}

// Buitenmaat van een vorm (truss + blokken): [breedte, diepte, hoogte].
export function vormBuiten(v, B) {
  const M = rasterMaten(rasterVanVorm(v), B);
  return [M.X[M.X.length - 1] + B, M.Y[M.Y.length - 1] + B, M.Z[M.Z.length - 1] + M.H].map(r3);
}

// Eén regel voor de leverancier, bv. "Trussboog H30V 3 × 2 m (zwart gelakt)".
const g = (v) => Number(v).toLocaleString('nl-BE', { maximumFractionDigits: 2 });
export function trussVormNaam(el, v, kort = 'H30V') {
  const extra = (/\(([^)]+)\)\s*$/.exec(el?.naam || '') || [])[1]; const x = extra ? ` (${extra})` : '';
  if (v.s === 'kubus') return `Truss-kubus ${kort} ${g(v.W)} × ${g(v.D)} × ${g(v.H)} m${x}`;
  if (v.s === 'toren') return `Trusstoren ${kort} h ${g(v.H)} m${x}`;
  if (v.s === 'wand') return `Trusswand ${kort} ${Math.round(Number(v.n) || 1)} vakken van ${g(v.W)} m, h ${g(v.H)} m${x}`;
  return `Trussboog ${kort} ${g(v.W)} × ${g(v.H)} m${x}`;
}

// Vrij gebouwde truss: één regel met de buitenmaat en de lengte truss, bv. "Trussconstructie H30V 6,58 × 3,58 × 3,29 m, 24 m truss (alu)".
export function trussVrijNaam(el, t, stukken, kort = 'H30V', B = 0.29) {
  const extra = (/\(([^)]+)\)\s*$/.exec(el?.naam || '') || [])[1]; const x = extra ? ` (${extra})` : '';
  let m;
  if (isRaster(t) && t.raster.lijnen.length) { const M = rasterMaten(t.raster, B); m = [M.X[M.X.length - 1] + B, M.Y[M.Y.length - 1] + B, M.Z[M.Z.length - 1] + M.H]; }
  else {
    const lo = [Infinity, Infinity, Infinity]; const hi = [-Infinity, -Infinity, -Infinity];
    for (const st of stukken) for (const q of [st.a, st.e || st.a]) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); }
    m = lo.map((v, k) => (Number.isFinite(v) ? hi[k] - v + (k === 2 ? B / 2 : B) : 0));
  }
  const L = stukken.reduce((a, st) => a + (Number(st.L) || 0), 0);
  return `Trussconstructie ${kort} ${m.map((v) => g(Math.round(v * 100) / 100)).join(' × ')} m, ${g(Math.round(L * 2) / 2)} m truss${x}`;
}
