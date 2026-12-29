// Een tik op de tent zelf hoort dezelfde info te openen als een tik op het icoon. Daarvoor zoeken we bij elk icoon de
// getekende vorm waar zijn wijspunt in ligt: de grondvorm plus de hoogte, zoals je hem op de kaart ziet.
import { kaderPad } from './icoon';
import { inRing, opp, kaderVan } from './meetkunde';

// Kleinste bolle omtrek rond een reeks punten.
export function omtrek(P) { const l = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); const kant = (r) => { const u = []; for (const p of r) { while (u.length > 1 && (u[u.length - 1][0] - u[u.length - 2][0]) * (p[1] - u[u.length - 2][1]) - (u[u.length - 1][1] - u[u.length - 2][1]) * (p[0] - u[u.length - 2][0]) <= 0) u.pop(); u.push(p); } u.pop(); return u; }; return [...kant(l), ...kant(l.slice().reverse())]; }
// vorm: { ring, v } zoals de tekening hem maakt. Hoe ver hij boven zijn grondvorm uitsteekt, lezen we van de getekende paden.
export function silhouet({ ring, v }) { const top = kaderVan([ring])[1]; const hoog = Math.max(0, top - Math.min(top, ...(v || []).filter((x) => x.d && !x.dekking).map((x) => kaderPad(x.d)[1]))); return omtrek(hoog > 0.05 ? [...ring, ...ring.map((p) => [p[0], p[1] - hoog])] : ring); }
// Per punt de kleinste vorm waar het in ligt.
export function raakVormen(punten, S) { const uit = new Set(); for (const p of punten) { let b = null; for (const s of S) if (inRing(p, s.r) && (!b || s.o < b.o)) b = s; if (b) uit.add(b.r); } return [...uit]; }
export const silhouetten = (vormen) => vormen.filter((x) => x.ring?.length > 2).map((x) => { const r = silhouet(x); return { r, o: Math.abs(opp(r)) }; });
