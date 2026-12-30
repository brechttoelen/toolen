// Vrij getekende lijnen en vlakken, om de kaart bij te werken. Ze hebben niets met het plan te maken.
// inst.tekening = [{ id, soort: 'lijn' | 'vlak', punten: [[lon, lat]], laag, glad, ...stijl }]; wat later in de lijst staat, ligt erboven.
import { lijnVormen, vlakVormen } from './lijnstijl';
import { dichtsteOp, inVlak, kaderVan, padRecht } from './meetkunde';
import { nieuwId } from './instellingen';

export const TEKENLAGEN = { onder: 'Op de grond', midden: 'Op gebouwen', boven: 'Bovenaan' };
export const PIJLEN = { geen: 'Geen', einde: 'Aan het einde', begin: 'Aan het begin', beide: 'Aan beide kanten' };
export const MIN = { lijn: 2, vlak: 3, gebouw: 3 };
// Een gebouw is een vlak met een hoogte (m). Zonder eigen kleur volgt het de andere gebouwen.
export const GEBOUW = { bouw: true, hoogte: 8, vul: null };
export const vorigeStijl = (lijst, tool) => (tool === 'gebouw' ? { ...GEBOUW, ...stijlUit(lijst.filter((q) => q.bouw).pop()) } : stijlUit(lijst.filter((q) => q.soort === tool && !q.bouw).pop()));
export const nieuweTekening = (soort, punten, stijl = {}) => ({ id: nieuwId(), soort, punten, aan: true, naam: { nl: '' }, laag: soort === 'lijn' ? 'midden' : 'onder', glad: false, dekking: 1, lijn: '#211e2e', lijnStijl: 'vol', dikte: soort === 'lijn' ? 0.8 : 0, rand: 0, randKleur: '#ffffff', pijl: 'geen', vul: '#b5dfbe', vlakStijl: 'effen', arceerKleur: '#da3649', legende: false, digitaal: true, ...stijl });
// De stijl van de vorige keer, zodat een tweede lijn er meteen hetzelfde uitziet.
export const stijlUit = (t) => { if (!t) return {}; const { id: _i, soort: _s, punten: _p, naam: _n, legende: _l, aan: _a, opKaart: _k, ...o } = t; return o; };
// Dubbele punten weg, die ontstaan bij een dubbelklik.
export const schoon = (P, min = 0.3) => P.filter((p, i) => !i || Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) > min);
// Een vloeiende lijn door alle punten (Catmull-Rom), zodat ze altijd loopt waar je klikte.
export function vloeiend(P, dicht = false, stap = 1) {
  if (P.length < 3) return P; const n = P.length; const op = (i) => (dicht ? P[(i + n) % n] : P[Math.max(0, Math.min(n - 1, i))]); const uit = [];
  for (let i = 0; i < (dicht ? n : n - 1); i++) { const [a, b, c, d] = [op(i - 1), op(i), op(i + 1), op(i + 2)]; const k = Math.max(2, Math.min(60, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / stap))); for (let j = 0; j < k; j++) { const t = j / k; uit.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t))); } }
  if (!dicht) uit.push(P[n - 1]); return uit;
}
export const vormVan = (t, naar) => { const P = t.punten.map(naar); return t.glad ? vloeiend(P, t.soort === 'vlak') : P; };
const punt = (a, b, d) => { const h = Math.atan2(b[1] - a[1], b[0] - a[0]); const L = 1.6 + d * 2.6; const w = L * 0.46; const c = Math.cos(h); const s = Math.sin(h); const q = (x, y) => [b[0] + x * c - y * s, b[1] + x * s + y * c]; return { P: [q(L * 0.45, 0), q(-L * 0.55, w), q(-L * 0.55, -w)], L }; };
// Een stuk van het uiteinde afknippen, anders steekt een dikke lijn door de pijlpunt.
const korter = (P, af) => { const R = P.slice(); let r = af; while (R.length > 1) { const a = R[R.length - 1]; const b = R[R.length - 2]; const l = Math.hypot(a[0] - b[0], a[1] - b[1]); if (l > r) { R[R.length - 1] = [a[0] + ((b[0] - a[0]) * r) / l, a[1] + ((b[1] - a[1]) * r) / l]; return R; } r -= l; R.pop(); } return P; };
export function tekenVormen(t, naar) {
  const P = vormVan(t, naar); const dek = Number(t.dekking ?? 1); const met = (l) => (dek < 1 ? l.map((v) => ({ ...v, dekking: (v.dekking ?? 1) * dek })) : l);
  if (t.soort === 'vlak') return vlakVormen([P], { stijl: t.vlakStijl, plank: t.plank, nerf: t.nerf, dwars: t.plankDwars, vul: t.vul, arceer: t.arceerKleur, baan: t.baan, baanDekking: t.baanDekking, dekking: dek, lijn: t.lijn, lijnStijl: t.lijnStijl, dikte: Number(t.dikte) || 0 });
  const d = Number(t.dikte) || 0.8; const uit = []; const R = Number(t.rand) || 0; let L = P; const koppen = []; const aan = (Q) => { const k = punt(Q[Q.length - 2], Q[Q.length - 1], d); koppen.push(k.P); return korter(Q, k.L * 0.4); };
  if (['einde', 'beide'].includes(t.pijl)) L = aan(L); if (['begin', 'beide'].includes(t.pijl)) L = aan(L.slice().reverse()).reverse();
  if (R > 0) { uit.push({ d: padRecht(L), lijn: t.randKleur, dikte: d + 2 * R, kap: 'round' }); for (const k of koppen) uit.push({ d: padRecht(k, true), vul: t.randKleur, lijn: t.randKleur, dikte: 2 * R }); }
  uit.push(...lijnVormen([L], { stijl: t.lijnStijl, kleur: t.lijn, dikte: d })); for (const k of koppen) uit.push({ d: padRecht(k, true), vul: t.lijn }); return met(uit);
}
// Welke tekening ligt onder dit punt? De bovenste eerst. marge in mm.
const RANG = { boven: 2, midden: 1, onder: 0 };
export function raakTekening(lijst, naar, p, marge) { return lijst.map((t, i) => ({ t, i })).sort((a, b) => (RANG[b.t.laag] ?? 0) - (RANG[a.t.laag] ?? 0) || b.i - a.i).map((x) => x.t).filter((t) => { if (t.aan === false) return false; const P = vormVan(t, naar); const k = kaderVan([P]); const m = marge + (Number(t.dikte) || 0) / 2; if (p[0] < k[0] - m || p[1] < k[1] - m || p[0] > k[2] + m || p[1] > k[3] + m) return false; if (t.soort === 'vlak' && t.vlakStijl !== 'rand' && inVlak(p, [P])) return true; const n = dichtsteOp(t.soort === 'vlak' ? [...P, P[0]] : P, p); return !!n && n.d <= m; }); }
// Met Shift loopt een stuk recht: per 45 graden. basis: de hoek van de eerste zijde, zodat een schuin gebouw toch rechte hoeken krijgt.
export function recht(van, p, basis = 0) { const l = Math.hypot(p[0] - van[0], p[1] - van[1]); const h = basis + Math.round((Math.atan2(p[1] - van[1], p[0] - van[0]) - basis) / (Math.PI / 4)) * (Math.PI / 4); const f = Math.cos(Math.atan2(p[1] - van[1], p[0] - van[0]) - h) * l; return [van[0] + Math.cos(h) * f, van[1] + Math.sin(h) * f]; }
export const rechtOp = (P, p) => recht(P[P.length - 1], p, P.length > 1 ? Math.atan2(P[1][1] - P[0][1], P[1][0] - P[0][0]) : 0);
export const verplaats = (lijst, id, stap) => { const i = lijst.findIndex((t) => t.id === id); const j = i + stap; if (i < 0 || j < 0 || j >= lijst.length) return lijst; const l = lijst.slice(); [l[i], l[j]] = [l[j], l[i]]; return l; };
