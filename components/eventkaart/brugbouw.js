// Bruggen op de kaart zoals ze in de stellingbouwer staan: de echte lengte, hellingen, trappen en doorgangen. Bij een rennersbrug
// loopt het parcours erover en gaat het publiek eronderdoor (groene doorsteek). Bij een trap is het omgekeerd: het publiek gaat in
// het groen over het parcours. De breedte volgt de parcourslijn, en de hoogte is overdreven zodat de brug opvalt.
import { delenVan, stellingMaten, uitSleutel, hoogteOp, HOEKEN, isStellingBouw } from '../maps/stellingbouw';
import { dekStelsel } from '../maps/stellingdek';
import { dichtsteOp, langs, lengteVan, padRecht as pad } from './meetkunde';

export const GROOT = 2; const GROEN = '#1c8a45'; const ST = 0.25; const DEK = new Set(['vloer', 'helling', 'bordes', 'trap']);
export const teken3d = (r) => !!r.brug && r.vorm === 'icoon' && r.teken3d !== false; export const zonderIcoon = (r) => teken3d(r) && !r.brugIcoon;

// De dekvlakken in mm op het blad, met de hoogte in meter op elke hoek.
export function dekVlakken(it, mm) {
  if (!isStellingBouw(it) || it.geometrie?.type !== 'LineString' || it.geometrie.coordinates.length < 2) return []; const S = dekStelsel(it); const uit = [];
  for (const d of delenVan(it.velden.stelling)) { const M = stellingMaten(d.d); for (const [s, v] of Object.entries(d.d.vakken || {})) { if (!DEK.has(v.soort)) continue; const [i, j] = uitSleutel(s);
    uit.push({ p: HOEKEN.map(([u, w]) => mm(S.naarWereld(d.T([M.x(i + u), M.y(j + w)])))), h: HOEKEN.map(([u, w]) => hoogteOp(v, u, w)), door: !!v.doorgang, wie: v.vrijF || null }); } }
  return uit;
}
// Hoogte en doorgang op een punt; tot `speling` mm naast het dek telt nog mee (de lijn op het plan loopt zelden pal in het midden).
export function opDek(V, q, speling) {
  let b = null; for (const v of V) { const [a, e, , f] = v.p; const x = [e[0] - a[0], e[1] - a[1]]; const y = [f[0] - a[0], f[1] - a[1]]; const w = [q[0] - a[0], q[1] - a[1]]; const D = x[0] * y[1] - x[1] * y[0]; if (Math.abs(D) < 1e-9) continue; const u0 = (w[0] * y[1] - w[1] * y[0]) / D; const t0 = (x[0] * w[1] - x[1] * w[0]) / D; const u = Math.max(0, Math.min(1, u0)); const t = Math.max(0, Math.min(1, t0)); const af = Math.hypot((u0 - u) * x[0] + (t0 - t) * y[0], (u0 - u) * x[1] + (t0 - t) * y[1]);
    if (af <= speling && (!b || af < b.af)) b = { af, h: (1 - u) * (1 - t) * v.h[0] + u * (1 - t) * v.h[1] + u * t * v.h[2] + (1 - u) * t * v.h[3], door: v.door, wie: v.wie }; }
  return b;
}
// Vanaf 4 m telt de rest voor een derde, en hoger dan 4 mm wordt het nooit: anders verschuift het parcours te veel op het blad.
const til = (h) => (h <= 4 ? h : 4 + (h - 4) * 0.3);
// De as van een trap voor het publiek: recht door het midden van alle dekvlakken, in de lengte van de stelling.
function as(V) { const [a, b] = V[0].p; const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; const P = V.flatMap((v) => v.p); const s = P.map((p) => p[0] * u[0] + p[1] * u[1]); const d = P.map((p) => -p[0] * u[1] + p[1] * u[0]); const m = (Math.min(...d) + Math.max(...d)) / 2; return [Math.min(...s), Math.max(...s)].map((x) => [x * u[0] - m * u[1], x * u[1] + m * u[0]]); }

// pads: eigen doorsteken in meter vanaf het midden van de brug, of null voor wat uit de stelling komt.
export function brugBouw(it, mm, lijnen, { k = 0.5, dikte = 2.1, rand = 0.6, kleur = '#124c8c', randKleur = '#ffffff', pijlKleur = '#ffffff', groen = GROEN, groot = GROOT, publiek = false, pads = null } = {}) {
  const V = dekVlakken(it, mm); if (!V.length) return null; const g = Math.max(1, Math.min(3, Number(groot) || GROOT)); const op = k * 1.15 * g; const w = publiek ? dikte * 1.2 : dikte; const R = w / 2 + rand; const W = R + 0.1 * g; let best = null; const spel = 2.2 * k;
  const X = V.flatMap((v) => v.p); const doos = [0, 1].map((i) => Math.min(...X.map((p) => p[i])) - 3).concat([0, 1].map((i) => Math.max(...X.map((p) => p[i])) + 3));
  for (const l of publiek ? [as(V)] : lijnen) { const T = lengteVan(l); let r = null; const af = () => { if (r && (!best || r.length > best.S.length)) best = { l, T, S: r }; r = null; }; for (let s = 0; s <= T; s += ST) { const p = langs(l, s).p; const q = p[0] > doos[0] && p[1] > doos[1] && p[0] < doos[2] && p[1] < doos[3] ? opDek(V, p, spel) : null; if (q) (r = r || []).push({ s, h: q.h, door: q.door, wie: q.wie }); else af(); } af(); }
  if (!best || best.S.length < 8) return null; const { l, T } = best; let S = best.S; const mid = (S[0].s + S[S.length - 1].s) / 2; const c = it.geometrie.coordinates; const A = mm(c[0]); const B = mm(c[c.length - 1]);
  // Naar de grond aan beide uiteinden
  const voet = (z, kant) => { const n = Math.max(2, Math.ceil((z.h * k * (publiek ? 0.6 : 1.6)) / ST)); return Array.from({ length: n }, (_, i) => ({ s: z.s + kant * (i + 1) * ST, h: z.h * (1 - (i + 1) / n) })).filter((x) => x.s >= 0 && x.s <= T); };
  S = [...voet(S[0], -1).reverse(), ...S, ...voet(S[S.length - 1], 1)]; const n = S.length; // Niet hoger dan ruim de helft van de kortste helling, anders vouwt de achterste trap op het blad dubbel.
  const top = Math.max(...S.map((z) => z.h)); const i0 = S.findIndex((z) => z.h > top - 0.3); const i1 = S.findLastIndex((z) => z.h > top - 0.3); const loopt = [i0, n - 1 - i1].filter((x) => x > 4); const hoogst = Math.min(4, loopt.length ? Math.min(...loopt) * ST * 0.62 : 4); const f = Math.min(1, hoogst / (til(top) * op));
  const H = S.map((_, i) => { let t = 0; for (let j = -4; j <= 4; j++) t += til(S[i + j]?.h || 0); return (t / 9) * op * f; });
  const N = S.map((z) => { const a = langs(l, Math.max(0, z.s - 1)).p; const b = langs(l, Math.min(T, z.s + 1)).p; const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; }); const P = S.map((z) => langs(l, z.s).p);
  const kant = (x, hoog = true) => P.map((p, i) => [p[0] + N[i][0] * x, p[1] + N[i][1] * x - (hoog ? H[i] : 0)]); const uit = []; const u0 = [N[n >> 1][1], -N[n >> 1][0]]; const zin = u0[0] * (B[0] - A[0]) + u0[1] * (B[1] - A[1]) < 0 ? -1 : 1; const meter = (i) => ((S[i].s - mid) / k) * zin; const index = (m) => Math.max(0, Math.min(n - 1, Math.round((mid + m * zin * k - S[0].s) / ST)));
  // Openingen in de stelling. Hoge bruggen hebben er veel (weg, tram): vanzelf komt er één doorsteek, bij de voetgangers of de breedste.
  let D = []; for (let i = 0; i < n; i++) if (S[i].door) { const v = D[D.length - 1]; if (v && v.b === i - 1) v.b = i; else D.push({ a: i, b: i, wie: S[i].wie }); }
  const lang = (x) => (x.wie === 'voetgangers' ? 1000 : 0) + x.b - x.a; const loop = D.length ? D.reduce((a, x) => (lang(x) > lang(a) ? x : a)) : null; const half = Math.max(3, Math.round((1.15 + 0.2 * g) / ST));
  const auto = !loop || (loop.wie && loop.wie !== 'voetgangers') ? [] : [meter((loop.a + loop.b) / 2 | 0)]; const steken = publiek ? [] : (Array.isArray(pads) ? pads : auto).map((m, i) => ({ i, m, c: index(m) }));
  if (!publiek) D = [...D.filter((x) => x.wie && x.wie !== 'voetgangers'), ...(D.length > 2 ? D.filter((x) => x !== loop && (!x.wie || x.wie === 'voetgangers')) : []), ...steken.map((x) => ({ a: Math.max(0, x.c - half), b: Math.min(n - 1, x.c + half), steek: true }))];
  uit.push({ d: pad([...P.map((p, i) => [p[0] + N[i][0] * W + H[i] * 0.42, p[1] + N[i][1] * W + H[i] * 0.3]), ...P.map((p, i) => [p[0] - N[i][0] * W + H[i] * 0.42, p[1] - N[i][1] * W + H[i] * 0.3]).reverse()], true), vul: '#000000', dekking: 0.14 });
  // Doorsteek onder de brug, met pijlen aan beide kanten
  const breed = 1.55 + 0.35 * g; for (const x of steken) { const m = P[x.c]; const v = N[x.c]; const u = [v[1], -v[0]]; const Q = (a, b) => [m[0] + u[0] * a + v[0] * b, m[1] + u[1] * a + v[1] * b]; const L = (z) => W + 2.6 + 0.5 * g + (v[1] * z < 0 ? H[x.c] * Math.abs(v[1]) : 0); const d = pad([Q(0, -L(-1)), Q(0, L(1))], false); x.van = Q(0, -L(-1)); x.tot = Q(0, L(1)); x.p = [m[0], m[1]];
    uit.push({ d, lijn: randKleur, dikte: breed + 1, kap: 'round' }, { d, lijn: groen, dikte: breed, kap: 'round' }); const a = breed * 0.3; for (const z of [-1, 1]) for (const i of [0, 1]) { const y = L(z) + 0.4 - i * breed * 0.52; uit.push({ d: pad([Q(-a, z * (y - a)), Q(0, z * y), Q(a, z * (y - a))], false), lijn: '#ffffff', dikte: breed * 0.2, kap: 'round' }); } }
  // De zijkant die je ziet: stelling met staanders, met de openingen erin
  for (const z of [-1, 1]) { const t = kant(z * W); const o = kant(z * W, false); const zicht = (i) => N[i][1] * z > 0.06; for (let i = 0; i < n; i++) { if (!zicht(i)) continue; let e = i; while (e + 1 < n && zicht(e + 1)) e += 1; if (e > i) { uit.push({ d: pad([...t.slice(i, e + 1), ...o.slice(i, e + 1).reverse()], true), vul: '#c3c9d2' }); const stap = Math.max(3, Math.round((2.07 * k) / ST)); const L = []; for (let j = i; j <= e; j += stap) if (H[j] > 0.35) L.push(pad([t[j], o[j]], false)); const m = []; for (let j = i; j <= e; j++) if (H[j] > 0.9) m.push([(t[j][0] + o[j][0]) / 2, (t[j][1] + o[j][1]) / 2]); if (m.length > 2) L.push(pad(m, false)); if (L.length) uit.push({ d: L.join(''), lijn: '#8d96a3', dikte: 0.13 });
      for (const q of D) { const a = Math.max(i, q.a); const b = Math.min(e, q.b); if (b - a < 2) continue; uit.push({ d: pad([...t.slice(a, b + 1).map((p, x) => [p[0], p[1] + Math.min(0.32, H[a + x] * 0.2)]), ...o.slice(a, b + 1).reverse()], true), vul: publiek ? kleur : q.steek ? '#14532b' : '#3a4150' }); } } i = e; } }
  // Dek met leuningen, en in het midden de richting
  const vlak = publiek ? groen : kleur; uit.push({ d: pad([...kant(-W), ...kant(W).reverse()], true), vul: randKleur }, { d: pad([...kant(-w / 2), ...kant(w / 2).reverse()], true), vul: vlak, lijn: vlak, dikte: 0.12 });
  if (publiek) { const a = kant(-w / 2); const b = kant(w / 2); const L = []; for (let i = 2; i < n - 1; i += 2) if (Math.abs(H[i + 1] - H[i - 1]) > 0.09) L.push(pad([a[i], b[i]], false)); if (L.length) uit.push({ d: L.join(''), lijn: '#ffffff', dikte: 0.17 }); }
  const hoog = S.map((_, i) => i).filter((i) => H[i] > 0.3); if (hoog.length > 3) for (const z of [-1, 1]) { const t = kant(z * (W - 0.1)); uit.push({ d: pad(hoog.map((i) => t[i]), false), lijn: '#2b3240', dikte: 0.18 + 0.05 * g, kap: 'round' }); }
  const pijl = (i, z) => { const u = [N[i][1] * z, -N[i][0] * z]; const p = [P[i][0], P[i][1] - H[i]]; const a = w * 0.24; uit.push({ d: pad([[p[0] - u[0] * a / 2 + N[i][0] * a, p[1] - u[1] * a / 2 + N[i][1] * a], [p[0] + u[0] * a / 2, p[1] + u[1] * a / 2], [p[0] - u[0] * a / 2 - N[i][0] * a, p[1] - u[1] * a / 2 - N[i][1] * a]], false), lijn: publiek ? '#ffffff' : pijlKleur, dikte: 0.42, kap: 'round' }); };
  if (publiek) { const e = Math.max(3, Math.round(1.1 / ST)); pijl((n >> 1) + e, 1); pijl((n >> 1) - e, -1); } else pijl(steken[0]?.c ?? n >> 1, 1);
  return { v: uit, item: it.id, publiek, steken: steken.map(({ i, m, van, tot, p }) => ({ i, m, van, tot, p })), lijn: P, dek: kant(0), R: W, breed, meters: S.map((_, i) => meter(i)), o: Math.max(...P.map((p) => p[1])) };
}
// Van een punt op het blad naar meters op de brug, een halve meter nauwkeurig. De uiteinden zelf doen niet mee.
export function steekOp(b, p) { let r = 0; let d = Infinity; b.lijn.forEach((q, i) => { const a = Math.hypot(q[0] - p[0], q[1] - p[1]); if (a < d) { d = a; r = i; } }); const e = Math.min(6, b.lijn.length >> 2); const i = Math.max(e, Math.min(b.lijn.length - 1 - e, r)); return { m: Math.round(b.meters[i] * 2) / 2, p: b.lijn[i] }; }
// Wat ligt er onder de muis: een doorsteek, of de brug zelf.
export function raakBrug(bruggen, p, marge = 0) {
  for (const b of bruggen || []) for (const s of b.steken) if (dichtsteOp([s.van, s.tot], p).d < b.breed / 2 + 0.5 + marge && dichtsteOp(b.dek, p).d > b.R * 0.8) return { brug: b, steek: s };
  const b = (bruggen || []).find((x) => dichtsteOp(x.dek, p).d < x.R + marge); return b ? { brug: b, steek: null } : null;
}
// Doorsteken bewaren per brug. Zet je er een, dan ligt vanaf dan de hele rij vast; terugzetten volgt weer de stelling.
export const zetSteken = (inst, b, f) => ({ doorsteek: { ...(inst.doorsteek || {}), [b.item]: f(b.steken.map((s) => s.m)) } });
export const steekWeg = (inst, b, i) => zetSteken(inst, b, (l) => l.filter((_, j) => j !== i));
export const steekNaar = (inst, b, i, p) => zetSteken(inst, b, (l) => l.map((m, j) => (j === i ? steekOp(b, p).m : m)));
export const steekErbij = (inst, b, p) => zetSteken(inst, b, (l) => [...l, steekOp(b, p).m]);
// Het tekentje in de legende: de brug in het klein.
export function brugTeken(cx, cy, m, { publiek, kleur, groen = GROEN }) { const h = m * 0.4; const a = pad([[cx - h, cy], [cx + h, cy]], false); const b = pad([[cx, cy - h], [cx, cy + h]], false); const [onder, boven] = publiek ? [{ d: a, lijn: kleur }, { d: b, lijn: groen }] : [{ d: b, lijn: groen }, { d: a, lijn: kleur }]; const w = m * 0.28; const uit = [{ ...onder, dikte: w, kap: 'round' }, { ...boven, lijn: '#ffffff', dikte: w + m * 0.14, kap: 'butt' }, { ...boven, dikte: w, kap: 'round' }]; const t = m * 0.09; for (const z of [-1, 1]) uit.push({ d: pad([[cx - t, cy + z * (h - t)], [cx, cy + z * h], [cx + t, cy + z * (h - t)]], false), lijn: '#ffffff', dikte: m * 0.055, kap: 'round' }); return uit; }
