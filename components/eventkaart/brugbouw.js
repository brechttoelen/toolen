// Bruggen op de kaart zoals ze in de stellingbouwer staan: de echte lengte, hellingen, trappen en doorgangen. Bij een rennersbrug
// loopt het parcours erover en gaat het publiek eronderdoor (groene doorsteek). Bij een trap is het omgekeerd: het publiek gaat in
// het groen over het parcours. De breedte volgt de parcourslijn, en de hoogte is overdreven zodat de brug opvalt.
import { delenVan, stellingMaten, uitSleutel, hoogteOp, HOEKEN, isStellingBouw } from '../maps/stellingbouw';
import { dekStelsel } from '../maps/stellingdek';
import { unie, dichtsteOp, langs, lengteVan, padRecht as pad } from './meetkunde';

export const GROOT = 2; export const DOORZICHT = 60; const steekStijl = (z = DOORZICHT) => { const dekking = Math.round((1 - Math.max(0, Math.min(90, Number(z ?? DOORZICHT))) / 100) * 100) / 100; return { dekking, vol: dekking > 0.75 }; };
const GROEN = '#1c8a45'; const ST = 0.25; const DEK = new Set(['vloer', 'helling', 'bordes', 'trap']);
export const teken3d = (r) => !!r.brug && r.vorm === 'icoon' && r.teken3d !== false; export const zonderIcoon = (r) => teken3d(r) && !r.brugIcoon;

// De dekvlakken in mm op het blad, met de hoogte in meter op elke hoek.
export function dekVlakken(it, mm) {
  if (!isStellingBouw(it) || it.geometrie?.type !== 'LineString' || it.geometrie.coordinates.length < 2) return []; const S = dekStelsel(it); const uit = [];
  for (const d of delenVan(it.velden.stelling)) { const M = stellingMaten(d.d); for (const [s, v] of Object.entries(d.d.vakken || {})) { if (!DEK.has(v.soort)) continue; const [i, j] = uitSleutel(s);
    uit.push({ p: HOEKEN.map(([u, w]) => mm(S.naarWereld(d.T([M.x(i + u), M.y(j + w)])))), h: HOEKEN.map(([u, w]) => hoogteOp(v, u, w)), door: !!v.doorgang, wie: v.vrijF || null, trap: v.soort === 'trap' }); } }
  return uit;
}
// Een stelling die geen brug is (podium, platform, toren): de echte omtrek als vlak, en hoe hoog ze is met dak en portalen.
export function stellingVlak(it) {
  if (!isStellingBouw(it) || it.geometrie?.type !== 'LineString' || it.geometrie.coordinates.length < 2) return null; const S = dekStelsel(it); const Q = [];
  for (const d of delenVan(it.velden.stelling)) { const M = stellingMaten(d.d); for (const s of Object.keys(d.d.vakken || {})) { const [i, j] = uitSleutel(s); Q.push(HOEKEN.map(([u, w]) => d.T([M.x(i + u), M.y(j + w)]).map((x) => x * 100))); } }
  const R = unie(Q); if (!R.length) return null; return { ...it, geometrie: { type: 'MultiPolygon', coordinates: R.map((r) => { const g = r.map(([x, y]) => S.naarWereld([x / 100, y / 100])); return [[...g, g[0]]]; }) } };
}
export const stellingHoogte = (it) => { const st = it.velden?.stelling || {}; const h = Math.max(0, ...[st, ...(st.delen || [])].flatMap((d) => Object.values(d?.vakken || {}).map((v) => (Number(v.h) || 0) + (Number(v.portaal) || 0)))); return Math.round((h + (Number(st.dak?.pijl) || 0)) * 10) / 10; };
// Hoogte en doorgang op een punt; tot `speling` mm naast het dek telt nog mee (de lijn op het plan loopt zelden pal in het midden).
export function opDek(V, q, speling) {
  let b = null; for (const v of V) { const [a, e, , f] = v.p; const x = [e[0] - a[0], e[1] - a[1]]; const y = [f[0] - a[0], f[1] - a[1]]; const w = [q[0] - a[0], q[1] - a[1]]; const D = x[0] * y[1] - x[1] * y[0]; if (Math.abs(D) < 1e-9) continue; const u0 = (w[0] * y[1] - w[1] * y[0]) / D; const t0 = (x[0] * w[1] - x[1] * w[0]) / D; const u = Math.max(0, Math.min(1, u0)); const t = Math.max(0, Math.min(1, t0)); const af = Math.hypot((u0 - u) * x[0] + (t0 - t) * y[0], (u0 - u) * x[1] + (t0 - t) * y[1]);
    if (af <= speling && (!b || af < b.af)) b = { af, h: (1 - u) * (1 - t) * v.h[0] + u * (1 - t) * v.h[1] + u * t * v.h[2] + (1 - u) * t * v.h[3], door: v.door, wie: v.wie, trap: v.trap }; }
  return b;
}
// De as van een rennersbrug: van voet tot voet, met de echte hoeken. Lopen de hellingen haaks op elkaar, dan maakt de brug een hoek
// van 90°; bestaat ze uit delen, dan zit de knik tussen de delen.
const snij = ([a, b], [c, d]) => { const u = [b[0] - a[0], b[1] - a[1]]; const v = [d[0] - c[0], d[1] - c[1]]; const D = u[0] * v[1] - u[1] * v[0]; if (Math.abs(D) < 0.03 * Math.hypot(...u) * Math.hypot(...v)) return null; const t = ((c[0] - a[0]) * v[1] - (c[1] - a[1]) * v[0]) / D; return [a[0] + u[0] * t, a[1] + u[1] * t]; };
export function brugAs(it, mm) {
  if (!isStellingBouw(it) || it.geometrie?.type !== 'LineString' || it.geometrie.coordinates.length < 2) return null; const S = dekStelsel(it); let uit = [];
  for (const d of delenVan(it.velden.stelling)) {
    const M = stellingMaten(d.d); const V = Object.entries(d.d.vakken || {}).filter(([, v]) => DEK.has(v.soort)).map(([s, v]) => { const [i, j] = uitSleutel(s); return { x: [M.x(i), M.x(i + 1)], y: [M.y(j), M.y(j + 1)], r: v.soort === 'helling' || v.soort === 'trap' ? Number(v.r) || 0 : null }; }); if (!V.length) continue;
    const kader = (L) => [Math.min(...L.map((v) => v.x[0])), Math.min(...L.map((v) => v.y[0])), Math.max(...L.map((v) => v.x[1])), Math.max(...L.map((v) => v.y[1]))]; const alles = kader(V); const arm = [0, 1, 2, 3].map((r) => V.filter((v) => v.r === r)); const lijn = (r) => { const k = kader(arm[r]); return r % 2 ? [(k[0] + k[2]) / 2, r === 1 ? alles[1] : alles[3]] : [r === 0 ? alles[0] : alles[2], (k[1] + k[3]) / 2]; };
    const x = arm[0].length >= arm[2].length ? 0 : 2; const y = arm[1].length >= arm[3].length ? 1 : 3; let P; if (arm[x].length && arm[y].length) { const a = lijn(x); const b = lijn(y); P = [a, [b[0], a[1]], b]; } else if (arm[y].length) { const a = lijn(y)[0]; P = [[a, alles[1]], [a, alles[3]]]; } else { const b = arm[x].length ? lijn(x)[1] : (alles[1] + alles[3]) / 2; P = [[alles[0], b], [alles[2], b]]; }
    const Q = P.map((p) => mm(S.naarWereld(d.T(p)))); if (!uit.length) { uit = Q; continue; } const e = uit[uit.length - 1]; if (Math.hypot(Q[Q.length - 1][0] - e[0], Q[Q.length - 1][1] - e[1]) < Math.hypot(Q[0][0] - e[0], Q[0][1] - e[1])) Q.reverse(); const h = snij(uit.slice(-2), Q.slice(0, 2)); uit = [...uit.slice(0, -1), h || [(e[0] + Q[0][0]) / 2, (e[1] + Q[0][1]) / 2], ...Q.slice(1)];
  }
  return uit.length > 1 ? uit : null;
}
// Het parcours is vloeiend getekend, maar op een brug volgt het de brug. l en as in meter; ernaast sluit de bocht vanzelf aan.
export function overBrug(l, dicht, as) {
  const P = dicht ? [...l, l[0]] : l; const T = lengteVan(P); const stuk = ([p, q], x) => { const n = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1; return [p[0] + ((p[0] - q[0]) / n) * x, p[1] + ((p[1] - q[1]) / n) * x]; }; const plek = (q) => { let b = null; for (let s = 0; s <= T; s += 0.5) { const p = langs(P, s).p; const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (!b || d < b.d) b = { d, s }; } return b; }; // Voor en na de brug eerst nog 3 m rechtdoor.
  let a = [stuk(as.slice(0, 2), 3), ...as.slice(1, -1), stuk([as[as.length - 1], as[as.length - 2]], 3)]; const D = lengteVan(a); let v = plek(a[0]); let w = plek(a[a.length - 1]); if (v.d > 9 || w.d > 9) return l;
  let L = w.s - v.s; if (dicht) L = ((L + T * 1.5) % T) - T / 2; if (L < 0) { a = a.slice().reverse(); [v, w] = [w, v]; L = -L; } if (L < D * 0.6 || L > D * 1.6) return l;
  const fijn = []; for (let i = 0; i < a.length - 1; i++) { const [p, q] = [a[i], a[i + 1]]; const n = Math.hypot(q[0] - p[0], q[1] - p[1]); const S = [0, 0.05, 0.4]; for (let s = 2; s < n - 1; s += 2) S.push(s); S.push(n - 0.4, n - 0.05); for (const s of S) if (s >= 0 && s < n) fijn.push([p[0] + ((q[0] - p[0]) * s) / n, p[1] + ((q[1] - p[1]) * s) / n]); } fijn.push(a[a.length - 1]);
  for (const q of fijn) q.vast = true; const n = l.length; let som = 0; const s = l.map((p, i) => { if (i) som += Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]); return som; }); const om = (x) => (dicht ? ((x % T) + T) % T : x);
  // Buiten de brug sluit een vloeiende bocht aan, over hoogstens 14 m of tot de voet van de volgende brug.
  const na = (i, d) => { const q = (i + d + n) % n; return !dicht && (i + d < 0 || i + d >= n) ? -1 : q; }; const zoek = (van, d) => { let b = -1; let bs = Infinity; for (let i = 0; i < n; i++) { const x = dicht ? om((s[i] - van) * d) : (s[i] - van) * d; if (x >= 0 && x < bs) { bs = x; b = i; } } let i = b; let stap = 0; while (i >= 0 && stap++ < n) { const x = dicht ? om((s[i] - van) * d) : (s[i] - van) * d; if (x >= 14 || l[i].vast) return i; i = na(i, d); } return -1; };
  const i0 = zoek(v.s, -1); const i1 = zoek(om(v.s + L), 1); const eenh = (p, q) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / d, (q[1] - p[1]) / d]; };
  const bocht = (p, u, q, w) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); const m = Math.max(2, Math.round(d / 1.5)); return Array.from({ length: m - 1 }, (_, i) => { const t = (i + 1) / m; const a = (1 - t) ** 3; const b = 3 * t * (1 - t) ** 2; const c = 3 * t * t * (1 - t); const e = t ** 3; const k = d * 0.4; return [0, 1].map((x) => p[x] * (a + b) + u[x] * k * b + q[x] * (c + e) - w[x] * k * c); }); };
  const voor = i0 >= 0 && na(i0, -1) >= 0 ? bocht(l[i0], eenh(l[na(i0, -1)], l[i0]), fijn[0], eenh(fijn[0], fijn[1])) : []; const achter = i1 >= 0 && na(i1, 1) >= 0 ? bocht(fijn[fijn.length - 1], eenh(fijn[fijn.length - 2], fijn[fijn.length - 1]), l[i1], eenh(l[i1], l[na(i1, 1)])) : [];
  if (!dicht) return [...(i0 >= 0 ? l.slice(0, i0 + 1) : []), ...voor, ...fijn, ...achter, ...(i1 >= 0 ? l.slice(i1) : [])]; if (i0 < 0 || i1 < 0) return l; const rest = []; for (let i = i1; ; i = (i + 1) % n) { rest.push(l[i]); if (i === i0 || rest.length > n) break; } return [...fijn, ...achter, ...rest, ...voor];
}

// Vanaf 4 m telt de rest voor een derde, en hoger dan 4 mm wordt het nooit: anders verschuift het parcours te veel op het blad.
const til = (h) => (h <= 4 ? h : 4 + (h - 4) * 0.3);
// De as van een trap voor het publiek: recht door het midden van alle dekvlakken, in de lengte van de stelling.
function as(V) { const [a, b] = V[0].p; const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; const P = V.flatMap((v) => v.p); const s = P.map((p) => p[0] * u[0] + p[1] * u[1]); const d = P.map((p) => -p[0] * u[1] + p[1] * u[0]); const m = (Math.min(...d) + Math.max(...d)) / 2; return [Math.min(...s), Math.max(...s)].map((x) => [x * u[0] - m * u[1], x * u[1] + m * u[0]]); }

// Kruist deze as het parcours? Een podium of platform naast het parcours is geen trap erover.
const kruist = ([a, b], l) => { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); for (let i = 1; i < l.length; i++) { const [c, d] = [l[i - 1], l[i]]; if (o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0) return true; } return false; };

// pads: eigen doorsteken in meter vanaf het midden van de brug, of null voor wat uit de stelling komt.
export function brugBouw(it, mm, lijnen, { k = 0.5, dikte = 2.1, rand = 0.6, kleur = '#124c8c', randKleur = '#ffffff', pijlKleur = '#ffffff', groen = GROEN, groot = GROOT, publiek = false, pads = null, doorzicht = DOORZICHT } = {}) {
  const V = dekVlakken(it, mm); if (!V.length || (publiek && !lijnen.some((l) => kruist(as(V), l)))) return null; const g = Math.max(1, Math.min(3, Number(groot) || GROOT)); const op = k * 1.15 * g; const w = publiek ? dikte * 1.2 : dikte; const R = w / 2 + rand; const W = R + 0.1 * g; let best = null; const spel = 2.2 * k;
  const X = V.flatMap((v) => v.p); const doos = [0, 1].map((i) => Math.min(...X.map((p) => p[i])) - 3).concat([0, 1].map((i) => Math.max(...X.map((p) => p[i])) + 3));
  for (const l of publiek ? [as(V)] : lijnen) { const T = lengteVan(l); let r = null; const af = () => { if (r && (!best || r.length > best.S.length)) best = { l, T, S: r }; r = null; }; for (let s = 0; s <= T; s += ST) { const p = langs(l, s).p; const q = p[0] > doos[0] && p[1] > doos[1] && p[0] < doos[2] && p[1] < doos[3] ? opDek(V, p, spel) : null; if (q) (r = r || []).push({ s, h: q.h, door: q.door, wie: q.wie, trap: q.trap }); else af(); } af(); }
  if (!best || best.S.length < 8) return null; const { l, T } = best; const S = best.S; const mid = (S[0].s + S[S.length - 1].s) / 2; const c = it.geometrie.coordinates; const A = mm(c[0]); const B = mm(c[c.length - 1]);
  const n = S.length; // Niet hoger dan ruim de helft van de kortste helling, anders vouwt de achterste trap op het blad dubbel.
  const top = Math.max(...S.map((z) => z.h)); const kort = Math.min(publiek ? 6 : 12, n >> 2); // een heel korte helling begint wat vroeger, anders is het een muurtje
  const i0 = Math.max(kort, S.findIndex((z) => z.h > top - 0.3)); const i1 = Math.min(n - 1 - kort, S.findLastIndex((z) => z.h > top - 0.3)); const loopt = [i0, n - 1 - i1].filter((x) => x > 4); const knik = publiek ? 0 : (brugAs(it, mm) || []).reduce((t, p, i, a) => { if (!i || i === a.length - 1) return t; const u = [p[0] - a[i - 1][0], p[1] - a[i - 1][1]]; const v = [a[i + 1][0] - p[0], a[i + 1][1] - p[1]]; return Math.max(t, 1 - (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v))); }, 0);
  // Een brug met een echte hoek blijft lager: te hoog getild lijkt de hoek op het blad scheef.
  const hoogst = Math.min(knik > 0.4 ? 2.1 : 4, til(top) * op, loopt.length ? Math.min(...loopt) * ST * 0.62 : 4);
  // Gelijkmatig omhoog, vlak over het dek, en gelijkmatig naar beneden. Aan de voet precies nul, zodat het parcours aansluit.
  const H = S.map((_, i) => (i < i0 ? i / i0 : i > i1 ? (n - 1 - i) / (n - 1 - i1) : 1) * hoogst);
  // Echte hoeken van de brug: daar ligt een punt pal op de hoek, en de randen komen er scherp samen.
  const hoeken = []; if (!publiek) for (const q of (brugAs(it, mm) || []).slice(1, -1)) { if (dichtsteOp(l, q).d > 0.4) continue; let i = 0; let d = 9; S.forEach((z, j) => { const p = langs(l, z.s).p; const a = Math.hypot(p[0] - q[0], p[1] - q[1]); if (a < d) { d = a; i = j; } }); if (d < 0.4 && i > 3 && i < n - 4) { let s = S[i].s; for (let x = -ST; x <= ST; x += 0.01) { const p = langs(l, S[i].s + x).p; const a = Math.hypot(p[0] - q[0], p[1] - q[1]); if (a < d) { d = a; s = S[i].s + x; } } S[i] = { ...S[i], s }; hoeken.push({ i, s }); } }
  const N = S.map((z, i) => { const v = hoeken.filter((h) => h.i < i).at(-1)?.s ?? 0; const w = hoeken.find((h) => h.i >= i)?.s ?? T; const a = langs(l, Math.max(v, z.s - 1)).p; const b = langs(l, Math.min(w, z.s + 1)).p; const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; }); const P = S.map((z) => langs(l, z.s).p);
  for (const h of hoeken) { const a = N[h.i - 1]; const b = N[h.i + 1]; const c = 1 + a[0] * b[0] + a[1] * b[1]; h.m = c > 0.3 ? [(a[0] + b[0]) / c, (a[1] + b[1]) / c] : a; h.t = (b[0] * a[1] - b[1] * a[0]) / Math.max(0.3, c); }
  // Rand op x mm van het midden. Aan de binnenkant van een hoek stoppen de punten waar de twee randen elkaar kruisen.
  const breder = (i) => Math.min(1, H[i] / 0.8); const rand_ = (x) => P.map((p, i) => { for (const h of hoeken) { const d = Math.abs(S[i].s - h.s); if (i === h.i || (h.t * x < 0 && d < Math.abs(h.t * x)) ) return [P[h.i][0] + h.m[0] * x, P[h.i][1] + h.m[1] * x, H[h.i]]; } const y = Math.abs(x) > R ? Math.sign(x) * (R + (Math.abs(x) - R) * breder(i)) : x; return [p[0] + N[i][0] * y, p[1] + N[i][1] * y, H[i]]; }); const grond = (x) => rand_(x).map((p) => [p[0], p[1]]); const kant = (x, hoog = true) => rand_(x).map((p) => [p[0], p[1] - (hoog ? p[2] : 0)]); const uit = []; const u0 = [N[n >> 1][1], -N[n >> 1][0]]; const zin = u0[0] * (B[0] - A[0]) + u0[1] * (B[1] - A[1]) < 0 ? -1 : 1; const meter = (i) => ((S[i].s - mid) / k) * zin; const index = (m) => Math.max(0, Math.min(n - 1, Math.round((mid + m * zin * k - S[0].s) / ST)));
  // Openingen in de stelling. Hoge bruggen hebben er veel (weg, tram): vanzelf komt er één doorsteek, bij de voetgangers of de breedste.
  let D = []; for (let i = 0; i < n; i++) if (S[i].door) { const v = D[D.length - 1]; if (v && v.b === i - 1) v.b = i; else D.push({ a: i, b: i, wie: S[i].wie }); }
  const lang = (x) => (x.wie === 'voetgangers' ? 1000 : 0) + x.b - x.a; const loop = D.length ? D.reduce((a, x) => (lang(x) > lang(a) ? x : a)) : null; const half = Math.max(3, Math.round((1.15 + 0.2 * g) / ST));
  const auto = !loop || (loop.wie && loop.wie !== 'voetgangers') ? [] : [meter((loop.a + loop.b) / 2 | 0)]; const steken = publiek ? [] : (Array.isArray(pads) ? pads : auto).map((m, i) => ({ i, m, c: index(m) }));
  if (!publiek) D = [...D.filter((x) => x.wie && x.wie !== 'voetgangers'), ...(D.length > 2 ? D.filter((x) => x !== loop && (!x.wie || x.wie === 'voetgangers')) : []), ...steken.map((x) => ({ a: Math.max(0, x.c - half), b: Math.min(n - 1, x.c + half), steek: true }))];
  uit.push({ d: pad([...grond(W).map((p, i) => [p[0] + H[i] * 0.42, p[1] + H[i] * 0.3]), ...grond(-W).map((p, i) => [p[0] + H[i] * 0.42, p[1] + H[i] * 0.3]).reverse()], true), vul: '#000000', dekking: 0.14 });
  // Doorsteek onder de brug, met pijlen aan beide kanten. Doorzichtig: een zachte groene strook zonder rand, met groene pijlen.
  const sl = steekStijl(doorzicht); const breed = (1.55 + 0.35 * g) * (sl.vol ? 1 : 0.85); for (const x of steken) { const m = P[x.c]; const v = N[x.c]; const u = [v[1], -v[0]]; const Q = (a, b) => [m[0] + u[0] * a + v[0] * b, m[1] + u[1] * a + v[1] * b]; const L = (z) => W + 2.6 + 0.5 * g + (v[1] * z < 0 ? H[x.c] * Math.abs(v[1]) : 0); const d = pad([Q(0, -L(-1)), Q(0, L(1))], false); x.van = Q(0, -L(-1)); x.tot = Q(0, L(1)); x.p = [m[0], m[1]];
    if (sl.vol) uit.push({ d, lijn: randKleur, dikte: breed + 1, kap: 'round' }); uit.push({ d, lijn: groen, dikte: breed, kap: 'round', dekking: sl.dekking }); const a = breed * 0.3; for (const z of [-1, 1]) for (const i of [0, 1]) { const y = L(z) + 0.4 - i * breed * 0.52; uit.push({ d: pad([Q(-a, z * (y - a)), Q(0, z * y), Q(a, z * (y - a))], false), lijn: sl.vol ? '#ffffff' : groen, dikte: breed * (sl.vol ? 0.2 : 0.16), kap: 'round' }); } }
  // De zijkant die je ziet: stelling met staanders, met de openingen erin
  for (const z of [-1, 1]) { const t = kant(z * W); const o = kant(z * W, false); const zicht = (i) => N[i][1] * z > 0.06; for (let i = 0; i < n; i++) { if (!zicht(i)) continue; let e = i; while (e + 1 < n && zicht(e + 1)) e += 1; if (e > i) { uit.push({ d: pad([...t.slice(i, e + 1), ...o.slice(i, e + 1).reverse()], true), vul: '#c3c9d2' }); const stap = Math.max(3, Math.round((2.07 * k) / ST)); const L = []; for (let j = i; j <= e; j += stap) if (H[j] > 0.35) L.push(pad([t[j], o[j]], false)); const m = []; for (let j = i; j <= e; j++) if (H[j] > 0.9) m.push([(t[j][0] + o[j][0]) / 2, (t[j][1] + o[j][1]) / 2]); if (m.length > 2) L.push(pad(m, false)); if (L.length) uit.push({ d: L.join(''), lijn: '#8d96a3', dikte: 0.13 });
      for (const q of D) { const a = Math.max(i, q.a); const b = Math.min(e, q.b); if (b - a < 2) continue; uit.push({ d: pad([...t.slice(a, b + 1).map((p, x) => [p[0], p[1] + Math.min(0.32, H[a + x] * 0.2)]), ...o.slice(a, b + 1).reverse()], true), vul: publiek ? kleur : q.steek ? '#14532b' : '#3a4150' }); } } i = e; } }
  // Dek met leuningen, en in het midden de richting
  const vlak = publiek ? groen : kleur; uit.push({ d: pad([...kant(-W), ...kant(W).reverse()], true), vul: randKleur }, { d: pad([...kant(-w / 2), ...kant(w / 2).reverse()], true), vul: vlak, lijn: vlak, dikte: 0.12 });
  // Treden: bij een trap voor het publiek op beide hellingen, bij een rennersbrug waar de stelling een trap heeft
  { const a = kant(-w / 2); const b = kant(w / 2); const L = []; let vorig = null; for (let i = 1; i < n - 1; i += 1) if ((publiek ? Math.abs(H[i + 1] - H[i - 1]) > 0.05 : S[i].trap) && (!vorig || Math.hypot(a[i][0] - vorig[0], a[i][1] - vorig[1]) > 0.44) && (vorig = a[i])) L.push(pad([a[i], b[i]], false)); if (L.length) uit.push({ d: L.join(''), lijn: '#ffffff', dikte: 0.2 }); }
  for (const z of [-1, 1]) uit.push({ d: pad(kant(z * (W - 0.1)).slice(1, -1), false), lijn: '#2b3240', dikte: 0.18 + 0.05 * g, kap: 'round' });
  const pijl = (i, z) => { const u = [N[i][1] * z, -N[i][0] * z]; const p = [P[i][0], P[i][1] - H[i]]; const a = w * 0.24; uit.push({ d: pad([[p[0] - u[0] * a / 2 + N[i][0] * a, p[1] - u[1] * a / 2 + N[i][1] * a], [p[0] + u[0] * a / 2, p[1] + u[1] * a / 2], [p[0] - u[0] * a / 2 - N[i][0] * a, p[1] - u[1] * a / 2 - N[i][1] * a]], false), lijn: publiek ? '#ffffff' : pijlKleur, dikte: 0.42, kap: 'round' }); };
  if (publiek) { const e = Math.max(3, Math.round(1.1 / ST)); pijl((n >> 1) + e, 1); pijl((n >> 1) - e, -1); } else pijl(steken[0]?.c ?? n >> 1, 1);
  return { v: uit, item: it.id, publiek, bij: publiek ? null : l, van: S[0].s, tot: S[n - 1].s, steken: steken.map(({ i, m, van, tot, p }) => ({ i, m, van, tot, p })), lijn: P, dek: kant(0), R: W, breed, meters: S.map((_, i) => meter(i)), o: Math.max(...P.map((p) => p[1])) };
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
// Het gewone parcours stopt aan de voet van elke brug: anders komt het er aan de zijkant onderuit. Geeft de stukken ertussen.
export function zonderBrug(l, dicht, bruggen) {
  const B = bruggen.filter((b) => b.bij === l).map((b) => [b.van + 0.2, b.tot - 0.2]).sort((a, b) => a[0] - b[0]); if (!B.length) return [{ l: dicht ? l.slice(0, -1) : l, dicht }]; const T = lengteVan(l); let som = 0; const S = l.map((p, i) => { if (i) som += Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]); return som; });
  const stuk = (a, b) => [langs(l, a).p, ...l.filter((_, i) => S[i] > a + 0.05 && S[i] < b - 0.05), langs(l, b).p]; const uit = []; let a = 0; for (const [v, w] of B) { if (v > a + 0.1) uit.push([a, v]); a = Math.max(a, w); } if (a < T - 0.1) uit.push([a, T]);
  // Gesloten rondje: het laatste en het eerste stuk zijn er één.
  if (dicht && uit.length > 1 && uit[0][0] === 0 && uit[uit.length - 1][1] === T) { const e = uit.pop(); const k = uit.shift(); return [...uit.map(([x, y]) => ({ l: stuk(x, y), dicht: false })), { l: [...stuk(e[0], T).slice(0, -1), ...stuk(0, k[1])], dicht: false }]; } return uit.map(([x, y]) => ({ l: stuk(x, y), dicht: false }));
}
// Het tekentje in de legende: de brug in het klein.
export function brugTeken(cx, cy, m, { publiek, kleur, groen = GROEN, doorzicht = DOORZICHT }) { const sl = publiek ? { dekking: 1, vol: true } : steekStijl(doorzicht); const h = m * 0.4; const a = pad([[cx - h, cy], [cx + h, cy]], false); const b = pad([[cx, cy - h], [cx, cy + h]], false); const [onder, boven] = publiek ? [{ d: a, lijn: kleur }, { d: b, lijn: groen }] : [{ d: b, lijn: groen, dekking: sl.dekking }, { d: a, lijn: kleur }]; const w = m * 0.28; const uit = [{ ...onder, dikte: w, kap: 'round' }, { ...boven, lijn: '#ffffff', dikte: w + m * 0.14, kap: 'butt' }, { ...boven, dikte: w, kap: 'round' }]; const t = m * 0.09; for (const z of [-1, 1]) uit.push({ d: pad([[cx - t, cy + z * (h - t)], [cx, cy + z * h], [cx + t, cy + z * (h - t)]], false), lijn: sl.vol ? '#ffffff' : groen, dikte: m * 0.055, kap: 'round' }); return uit; }
// Waar komt een nieuwe doorsteek? Op de plek die het verst van de andere en van de uiteinden ligt.
export function vrijeSteek(b) { const n = b.lijn.length; let r = b.lijn[n >> 1]; let best = -1; b.lijn.forEach((p, i) => { const d = Math.min(i, n - 1 - i, ...b.steken.map((s) => { const j = b.meters.reduce((t, m, q) => (Math.abs(m - s.m) < Math.abs(b.meters[t] - s.m) ? q : t), 0); return Math.abs(j - i); })); if (d > best) { best = d; r = p; } }); return r; }
