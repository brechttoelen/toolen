// Routes over zelf getekende wandelwegen. Alles in meter. Wordt gebruikt in het tekenscherm én op de gsm van de bezoeker.
// weg: { l: [[x, y], ...], t: 0|1|2 } of { toegang: 'moeilijk'|'niet' }. 0 = gewoon, 1 = moeilijk toegankelijk, 2 = niet voor rolstoelen.
// Verder kan een weg hebben: v 'hoofd' of 'liever' (voorkeur), een 1 of -1 (eenrichting, volgens de tekenrichting), n naam, g ondergrond.
// De oude aanduiding `trap: true` telt als niet voor rolstoelen.
import { langs, lengteVan } from './lijn';

export const niveau = (w) => w.t ?? (w.toegang ? { moeilijk: 1, niet: 2 }[w.toegang] || 0 : w.trap ? 2 : 0);
const ZWAAR = 3; // een moeilijk stuk telt voor een rolstoel drie keer zo lang: een kleine omweg gaat voor
const VOORKEUR = { hoofd: 0.6, liever: 3 }; const DRUK = 2.5; // zo zwaar telt een meter mee bij het kiezen; de getoonde afstand blijft de echte
const TERUG = 15; // m: zo ver mag je op een eenrichtingsweg terug, want je plaats is nooit op de meter juist
const SNAP = 2; // m: uiteinden en kruisingen dichter dan dit horen bij elkaar
const af = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function opStuk(p, a, b) { const dx = b[0] - a[0]; const dy = b[1] - a[1]; const L = dx * dx + dy * dy || 1; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)); const q = [a[0] + t * dx, a[1] + t * dy]; return { t, q, d: af(p, q) }; }

export function maakNet(wegen) {
  const S = []; (wegen || []).forEach((w, wi) => { for (let i = 1; i < w.l.length; i++) if (af(w.l[i - 1], w.l[i]) > 0.01) S.push({ a: w.l[i - 1], b: w.l[i], trap: niveau(w), w: wi }); });
  const P = S.map((s) => [[0, s.a], [1, s.b]]);
  for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
    const { a: A, b: B } = S[i]; const { a: C, b: D } = S[j];
    if (Math.max(A[0], B[0]) + SNAP < Math.min(C[0], D[0]) || Math.max(C[0], D[0]) + SNAP < Math.min(A[0], B[0]) || Math.max(A[1], B[1]) + SNAP < Math.min(C[1], D[1]) || Math.max(C[1], D[1]) + SNAP < Math.min(A[1], B[1])) continue;
    const n = (B[0] - A[0]) * (D[1] - C[1]) - (B[1] - A[1]) * (D[0] - C[0]);
    if (Math.abs(n) > 1e-9) { const t = ((C[0] - A[0]) * (D[1] - C[1]) - (C[1] - A[1]) * (D[0] - C[0])) / n; const u = ((C[0] - A[0]) * (B[1] - A[1]) - (C[1] - A[1]) * (B[0] - A[0])) / n; if (t >= 0 && t <= 1 && u >= 0 && u <= 1) { const q = [A[0] + t * (B[0] - A[0]), A[1] + t * (B[1] - A[1])]; P[i].push([t, q]); P[j].push([u, q]); } }
    for (const e of [C, D]) { const w = opStuk(e, A, B); if (w.d < SNAP) P[i].push([w.t, e]); } for (const e of [A, B]) { const w = opStuk(e, C, D); if (w.d < SNAP) P[j].push([w.t, e]); }
  }
  const K = []; const bak = new Map(); const sl = (x, y) => `${x}|${y}`;
  const knoop = (p) => { const x = Math.floor(p[0] / SNAP); const y = Math.floor(p[1] / SNAP); let best = -1; let m = SNAP; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const k of bak.get(sl(x + i, y + j)) || []) { const d = af(K[k], p); if (d < m) { m = d; best = k; } } if (best >= 0) return best; K.push(p); const s = sl(x, y); if (!bak.has(s)) bak.set(s, []); bak.get(s).push(K.length - 1); return K.length - 1; };
  const R = []; const gezien = new Set();
  P.forEach((l, i) => { l.sort((a, b) => a[0] - b[0]); let vorig = knoop(l[0][1]); for (let k = 1; k < l.length; k++) { const nu = knoop(l[k][1]); if (nu === vorig) continue; const s = `${Math.min(nu, vorig)}-${Math.max(nu, vorig)}-${S[i].w}`; if (!gezien.has(s)) { gezien.add(s); R.push({ a: vorig, b: nu, d: af(K[vorig], K[nu]), trap: S[i].trap, w: S[i].w, v: VOORKEUR[wegen[S[i].w].v] || 1, een: wegen[S[i].w].een || 0 }); } vorig = nu; } });
  const B = K.map(() => []); R.forEach((r, i) => { B[r.a].push(i); B[r.b].push(i); });
  return { K, R, B, W: wegen || [] };
}
const kan = (r, zonderTrap) => !(zonderTrap && r.trap === 2);
export function dichtsteWeg(net, p, zonderTrap = false, ook = null) { let best = null; net.R.forEach((r, i) => { if (!kan(r, zonderTrap) || (ook && !ook(r))) return; const w = opStuk(p, net.K[r.a], net.K[r.b]); if (!best || w.d < best.d) best = { ...w, r: i }; }); return best; }

// Beste weg van een punt naar het dichtstbijzijnde doel. doelen: [{ p: [x, y], ... }]
// toestand(weg, meter): 0 open, 1 druk, 2 dicht; meter = hoe ver de weg van je vertrekpunt ligt.
export function zoekRoute(net, van, doelen, { zonderTrap = false, maxAf = Infinity, toestand = null } = {}) {
  if (!net?.R.length || !doelen.length) return null; const T0 = new Map(); const st = (r) => { if (!toestand) return 0; let v = T0.get(r); if (v == null) { v = toestand(net.W[r.w], opStuk(van, net.K[r.a], net.K[r.b]).d); T0.set(r, v); } return v; }; const open = (r) => st(r) < 2;
  // Sta je zelf op een weg die dicht is, dan mag je er nog af. Anders vertrek je op de dichtste open weg.
  let uitweg = -1; let s = dichtsteWeg(net, van, zonderTrap, open); if (toestand) { const z = dichtsteWeg(net, van, zonderTrap); if (z && (!s || s.d > z.d + 12)) { s = z; uitweg = net.R[z.r].w; } } if (!s || s.d > maxAf) return null;
  const mag = (r) => kan(r, zonderTrap) && (open(r) || r.w === uitweg); const kost = (r) => r.d * (zonderTrap && r.trap === 1 ? ZWAAR : 1) * r.v * (st(r) === 1 ? DRUK : st(r) === 2 ? 4 : 1); const heen = (r) => r.een >= 0 || r.w === uitweg; const weer = (r) => r.een <= 0 || r.w === uitweg;
  const n = net.K.length; const D = new Float64Array(n).fill(Infinity); const op = new Int32Array(n).fill(-1); const via = new Int32Array(n).fill(-1); const klaar = new Uint8Array(n); const rs = net.R[s.r]; if (weer(rs) || s.t * rs.d <= TERUG) D[rs.a] = kost(rs) * s.t; if (heen(rs) || (1 - s.t) * rs.d <= TERUG) D[rs.b] = kost(rs) * (1 - s.t);
  const hoop = [[D[rs.a], rs.a], [D[rs.b], rs.b]].filter((x) => Number.isFinite(x[0])); const duw = (x) => { hoop.push(x); let i = hoop.length - 1; while (i) { const o = (i - 1) >> 1; if (hoop[o][0] <= hoop[i][0]) break; [hoop[o], hoop[i]] = [hoop[i], hoop[o]]; i = o; } }; if (hoop.length > 1 && hoop[0][0] > hoop[1][0]) hoop.reverse();
  const pak = () => { const t = hoop[0]; const l = hoop.pop(); if (hoop.length) { hoop[0] = l; let i = 0; for (;;) { const a = 2 * i + 1; const b = a + 1; let k = i; if (a < hoop.length && hoop[a][0] < hoop[k][0]) k = a; if (b < hoop.length && hoop[b][0] < hoop[k][0]) k = b; if (k === i) break; [hoop[k], hoop[i]] = [hoop[i], hoop[k]]; i = k; } } return t; };
  while (hoop.length) { const [d, c] = pak(); if (klaar[c]) continue; klaar[c] = 1; for (const i of net.B[c]) { const r = net.R[i]; if (!mag(r) || !(r.a === c ? heen(r) : weer(r))) continue; const q = r.a === c ? r.b : r.a; const w = kost(r); if (d + w < D[q] - 1e-9) { D[q] = d + w; op[q] = c; via[q] = i; duw([D[q], q]); } } }
  let best = null; for (const doel of doelen) {
    const e = dichtsteWeg(net, doel.p, zonderTrap, (r) => mag(r)); if (!e) continue; if (toestand) { const z = dichtsteWeg(net, doel.p, zonderTrap); if (z && e.d > z.d + 12) continue; } // enkel te bereiken langs een weg die dicht is
    const r = net.R[e.r]; const rd = kost(r); const opt = []; if (e.r === s.r && ((e.t >= s.t ? heen(r) : weer(r)) || Math.abs(e.t - s.t) * r.d <= TERUG)) opt.push({ m: Math.abs(e.t - s.t) * rd, k: -1 }); if (heen(r) || e.t * r.d <= TERUG) opt.push({ m: D[r.a] + e.t * rd, k: r.a }); if (weer(r) || (1 - e.t) * r.d <= TERUG) opt.push({ m: D[r.b] + (1 - e.t) * rd, k: r.b });
    for (const o of opt) { const m = o.m + e.d; if (Number.isFinite(m) && (!best || m < best.m)) best = { m, k: o.k, e, doel }; }
  }
  if (!best) return null; const knopen = []; const via_ = []; const eind = net.R[best.e.r]; if (best.k >= 0) for (let c = best.k; c >= 0; c = op[c]) { knopen.unshift(c); if (via[c] >= 0) via_.unshift(net.R[via[c]]); }
  const punten = [van, s.q, ...knopen.map((k) => net.K[k]), best.e.q, best.doel.p]; const stuk = [null, ...(knopen.length ? [rs, ...via_, eind] : [rs]), null]; const uit = [punten[0]]; const T = []; const W = [];
  for (let i = 1; i < punten.length; i++) if (af(punten[i], uit[uit.length - 1]) > 0.05) { uit.push(punten[i]); T.push(stuk[i - 1]?.trap || 0); W.push(stuk[i - 1]?.w ?? -1); }
  if (uit.length < 2) { uit.push(best.doel.p.slice()); T.push(0); W.push(-1); } return { punten: uit, trap: T, weg: W, meter: lengteVan(uit), doel: best.doel, loopt: s.d };
}

const hoekVan = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]); const verschilHoek = (a) => ((((a * 180) / Math.PI) % 360) + 540) % 360 - 180;
// Aanwijzingen: bochten, moeilijke stukken en bruggen, met een herkenbare plek in de looprichting. y loopt naar beneden: positief = rechts.
// Met de wegen erbij volgen ook de naam van de weg na een bocht (op) en los zand of modder (grond).
export function maakStappen(route, { bruggen = [], herken = [], wegen = null } = {}) {
  const L = route.punten; const tot = lengteVan(L); const S = []; const h = (d, e) => hoekVan(langs(L, Math.max(0, d)).p, langs(L, Math.min(tot, e)).p); const V = 16;
  for (const b of bruggen) { let m = 10; let w = 0; for (let d = 0; d <= tot; d += 2) { const q = af(langs(L, d).p, b); if (q < m) { m = q; w = d; } } if (m < 10) S.push({ d: w, soort: b[2] || 'brug' }); }
  let d0 = 0; route.trap.forEach((t, i) => { const l = af(L[i], L[i + 1]); if (t && !(i && route.trap[i - 1] === t) && !S.some((s) => Math.abs(s.d - d0) < 14)) S.push({ d: d0, soort: Number(t) === 1 ? 'moeilijk' : 'niettoe' }); d0 += l; });
  const bocht = (d) => verschilHoek(h(d, d + V) - h(d - V, d));
  for (let d = 8; d < tot - 12; d += 2) { if (Math.abs(bocht(d)) < 38 || S.some((s) => Math.abs(s.d - d) < 20)) continue; let e = d; for (let k = d; k < d + 14 && k < tot - 6; k += 2) if (Math.abs(bocht(k)) > Math.abs(bocht(e))) e = k; if (S.some((s) => Math.abs(s.d - e) < 20)) { d = e; continue; } const p = langs(L, e).p; const r = h(e, e + 22); let naar = null; let m = 0.62; for (const t of herken) { const l = af(t.p, p); const v = Math.abs((verschilHoek(hoekVan(p, t.p) - r) * Math.PI) / 180); if (l > 14 && l < 300 && v < m) { m = v; naar = t.id; } } S.push({ d: e, soort: bocht(e) > 0 ? 'rechts' : 'links', scherp: Math.abs(bocht(e)) > 115, naar }); d = e + 6; }
  if (wegen && route.weg) {
    const R = []; let d = 0; route.weg.forEach((i, j) => { const l = af(L[j], L[j + 1]); const w = wegen[i]; const naam = w?.n && Object.values(w.n).some(Boolean) ? w.n : null; const sl = naam ? JSON.stringify(naam) : ''; const g = w?.g === 'zand' || w?.g === 'modder' ? w.g : ''; R.push({ a: d, b: d + l, naam, sl, g }); d += l; });
    const bij = (x) => R.find((r) => x >= r.a && x < r.b) || R[R.length - 1]; const lang = (i, k) => { let b = R[i].b; for (let j = i + 1; j < R.length && R[j][k] === R[i][k]; j++) b = R[j].b; return b - R[i].a; };
    for (const s of S) if (s.soort === 'links' || s.soort === 'rechts') { const r = bij(s.d + 7); if (r.naam) s.op = r.naam; }
    R.forEach((r, i) => { const v = R[i - 1]; if (r.g && r.g !== v?.g && lang(i, 'g') > 8) { const s = S.find((x) => Math.abs(x.d - r.a) < 14); if (s) s.grond = r.g; else S.push({ d: r.a, soort: r.g, grond: r.g }); } });
    R.forEach((r, i) => { if (i && r.sl && r.sl !== R[i - 1].sl && lang(i, 'sl') > 25 && r.a > 20 && !S.some((x) => Math.abs(x.d - r.a) < 20)) S.push({ d: r.a, soort: 'rechtdoor', op: r.naam }); });
  }
  return S.sort((a, b) => a.d - b.d).concat({ d: tot, soort: 'er' });
}
// Waar op de route? Zoekt eerst rond de vorige plaats, zodat je niet verspringt waar de route zichzelf kruist.
export function opRoute(punten, p, vorige = null) { let L = 0; let best = null; for (let i = 1; i < punten.length; i++) { const w = opStuk(p, punten[i - 1], punten[i]); const l = af(punten[i - 1], punten[i]); const d = L + w.t * l; const straf = vorige == null ? 0 : Math.max(0, Math.abs(d - vorige) - 40) * 0.15; if (!best || w.d + straf < best.s) best = { s: w.d + straf, d, af: w.d, q: w.q }; L += l; } return best; }
// Controle tijdens het tekenen: losse eilandjes en plekken waar geen weg langs komt.
export function eilanden(net) { const nr = new Int32Array(net.K.length).fill(-1); let n = 0; const maten = []; for (let i = 0; i < nr.length; i++) { if (nr[i] >= 0) continue; const st = [i]; nr[i] = n; let l = 0; while (st.length) { const c = st.pop(); for (const r of net.B[c]) { const q = net.R[r].a === c ? net.R[r].b : net.R[r].a; l += net.R[r].d / 2; if (nr[q] < 0) { nr[q] = n; st.push(q); } } } maten.push(l); n += 1; } return { nr, aantal: n, maten }; }
