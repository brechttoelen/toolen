// Items uit het plan op het blad: hun vorm in mm, wat er al op de kaart staat, en wat er onder een tik ligt.
import { bruikbaar, itemsVanRegel } from './uitplan';

const delen = (g) => (g.type === 'Point' ? { p: [g.coordinates] } : g.type === 'MultiPoint' ? { p: g.coordinates } : g.type === 'LineString' ? { l: [g.coordinates] } : g.type === 'MultiLineString' ? { l: g.coordinates } : g.type === 'Polygon' ? { v: [g.coordinates] } : g.type === 'MultiPolygon' ? { v: g.coordinates } : {});
const af = (p, a, b) => { const dx = b[0] - a[0]; const dy = b[1] - a[1]; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
const inR = (p, r) => { let i = false; for (let a = 0, b = r.length - 1; a < r.length; b = a++) if ((r[a][1] > p[1]) !== (r[b][1] > p[1]) && p[0] < ((r[b][0] - r[a][0]) * (p[1] - r[a][1])) / (r[b][1] - r[a][1]) + r[a][0]) i = !i; return i; };
const oppR = (r) => { let s = 0; for (let a = 0, b = r.length - 1; a < r.length; b = a++) s += r[b][0] * r[a][1] - r[a][0] * r[b][1]; return Math.abs(s / 2); };

// Welke items staan er al op, en via welke regel?
export function opKaart(regels, items, parcours) { const M = new Map(); for (const r of regels) if (r.aan) for (const it of itemsVanRegel(r, items)) if (!M.has(it.id)) M.set(it.id, r); for (const id of parcours || []) if (!M.has(id)) M.set(id, 'parcours'); return M; }
export function planVormen(items, proj, laag) {
  const A = 0; const uit = []; for (const it of items) { if (!bruikbaar(it) || (laag && it.laag_id !== laag)) continue; const q = delen(it.geometrie); const mm = (l) => l.map((c) => proj.mm(c)); const v = { it, p: (q.p || []).map((c) => proj.mm(c)), l: (q.l || []).map(mm), v: (q.v || []).map((x) => x.map(mm)) }; const P = [...v.p, ...v.l.flat(), ...v.v.flat(2)]; if (!P.length) continue; const xs = P.map((c) => c[0]); const ys = P.map((c) => c[1]); v.k = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; if (v.k[2] < -A || v.k[3] < -A || v.k[0] > proj.b + A || v.k[1] > proj.h + A) continue; v.o = v.v.reduce((s, x) => s + oppR(x[0]), 0); uit.push(v); }
  return uit;
}
// Wat ligt er onder de vinger? Punten en lijnen eerst, dan het kleinste vlak.
export const randAfstand = (v, p) => { let d = Infinity; for (const c of v.p) d = Math.min(d, Math.hypot(c[0] - p[0], c[1] - p[1])); for (const l of [...v.l, ...v.v.flat()]) for (let i = 1; i < l.length; i++) d = Math.min(d, af(p, l[i - 1], l[i])); return d; };
export function raakPlan(vormen, p, z, hoogstens = 8) { const m = 9 / z; const uit = []; for (const v of vormen) { if (p[0] < v.k[0] - m || p[1] < v.k[1] - m || p[0] > v.k[2] + m || p[1] > v.k[3] + m) continue; let d = Infinity; for (const c of v.p) d = Math.min(d, Math.hypot(c[0] - p[0], c[1] - p[1])); for (const l of v.l) for (let i = 1; i < l.length; i++) d = Math.min(d, af(p, l[i - 1], l[i])); if (d < m) uit.push({ v, s: d / m }); else if (v.v.some((x) => inR(p, x[0]) && !x.slice(1).some((g) => inR(p, g)))) uit.push({ v, s: 1 + v.o }); else { for (const x of v.v) for (let i = 1; i < x[0].length; i++) d = Math.min(d, af(p, x[0][i - 1], x[0][i])); if (d < m * 0.6) uit.push({ v, s: 0.9 }); } } return uit.sort((a, b) => a.s - b.s).slice(0, hoogstens).map((x) => x.v.it); }
