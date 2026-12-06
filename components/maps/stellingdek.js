// Het dek van een stelling als binnenplan: wat je erop zet (Bematrix-wanden, truss, meubels, schermen …)
// staat op dekhoogte, komt mee in de 3D van de stelling en wordt nagekeken (dak, rand, trapopening, belasting).
// Coördinaten: het binnenplan van een stelling gebruikt het stelsel van de stelling zelf (meter, x langs de getekende
// lijn, vanaf het eerste punt). Zo valt een vak (i, j) op dezelfde plek in de stellingbouwer en in het binnenplan.
import { delenVan, stellingAfgeleid, stellingMaten, stellingAnker, boogZ, isStellingBouw, sleutel, RAND, HOEKEN, schuinVan, randKs, buurAan } from './stellingbouw';
import { naarMeterLijn, wandStukken, wandInst, isWand } from './framewand';
import { isTrussBouw, trussStukken, trussTypeVoor, trussTelling } from './trussbouw';

export const DEK_SOORTEN = new Set(['vloer', 'bordes']);
export const DEK_VERD = [{ id: 'g', naam: 'Dek' }];
export const BELASTING_STD = 500; // kg/m², gangbaar voor een podiumdek (± 5 kN/m²); per stelling aan te passen
// De portaalhoogte is de vrije hoogte van het dek tot onder de boog of ligger (Gigant Curved: 3,017 m op de rand).
const DAK_DIKTE = 0;
const RAND_MARGE = 0.06; // een wand die op de rand van het dek staat, staat nog op het dek
const TRAP_VRIJ = 1.0; // vrije zone op het dek voor een trapopening (m)

export const isDekHost = (it) => isStellingBouw(it) && it?.geometrie?.type === 'LineString' && (it.geometrie.coordinates || []).length >= 2;

// Binnenplan ↔ kaart: midden = eerste punt van de lijn, rot zo dat x langs de lijn ligt (zoals planTransform rekent).
export function dekStelsel(it) {
  const c = it.geometrie.coordinates; const { pts, terug } = naarMeterLijn(c); const A = stellingAnker(pts);
  return { midden: c[0], rot: Math.round((-(A.a0 * 180) / Math.PI) * 1e6) / 1e6, naarWereld: (p) => terug(A.naarWereld(p)) };
}

const binnenRing = (p, ring) => { let b = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i]; const [xj, yj] = ring[j]; if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) b = !b; } return b; };

// Alles wat het binnenplan en de controles nodig hebben, per stelling onthouden.
const _dek = new WeakMap();
export function dekVan(st) {
  if (!st) return null;
  if (_dek.has(st)) return _dek.get(st);
  const delen = delenVan(st); const cellen = []; const ringen = []; const leuningen = []; const trappen = []; const staanders = [];
  for (const dl of delen) {
    const d = dl.d; const M = stellingMaten(d); const af = stellingAfgeleid(d, { verbonden: dl.verbonden });
    const P = af.portaal; const B = P?.boog || null;
    const W = (gi, gj) => dl.T([M.x(gi), M.y(gj)]);
    const dek = new Map();
    for (const v of af.lijst) if (DEK_SOORTEN.has(v.soort)) dek.set(sleutel(v.i, v.j), v);
    for (const v of dek.values()) {
      const q = schuinVan(v); const ring = HOEKEN.filter((_, n) => n !== q).map(([u, w]) => W(v.i + u, v.j + w));
      cellen.push({ deel: dl.id, i: v.i, j: v.j, h: v.h, ring, m2: M.bx(v.i) * M.by(v.j) * (q == null ? 1 : 0.5), portaal: Number(v.portaal) || 0, dl, M, B });
    }
    // Omtrek: de randen van dekvakken zonder dekbuur, aan elkaar gehaakt tot ringen (tegen de klok in).
    const randen = new Map();
    for (const v of dek.values()) for (const k of randKs(v)) {
      const nb = buurAan(Object.fromEntries(dek), v.i, v.j, k); if (nb) continue;
      const [a, b] = RAND[k]; const A = [v.i + HOEKEN[a][0], v.j + HOEKEN[a][1]]; const Bp = [v.i + HOEKEN[b][0], v.j + HOEKEN[b][1]];
      randen.set(sleutel(...A), Bp);
    }
    while (randen.size) {
      const [start] = randen.keys(); const pad = []; let k = start;
      while (randen.has(k)) { const [gi, gj] = k.split(',').map(Number); pad.push([gi, gj]); const nx = randen.get(k); randen.delete(k); k = sleutel(...nx); }
      // Punten op een rechte lijn weglaten.
      const kort = pad.filter((p, n) => { const a = pad[(n - 1 + pad.length) % pad.length]; const b = pad[(n + 1) % pad.length]; return (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]) !== 0; });
      if (kort.length >= 3) { const r = kort.map(([gi, gj]) => W(gi, gj)); ringen.push([...r, r[0]]); }
    }
    for (const r of af.randen) {
      if (!dek.has(sleutel(r.i, r.j)) || !r.leuning) continue;
      const [a, b] = RAND[r.k]; const A = W(r.i + HOEKEN[a][0], r.j + HOEKEN[a][1]); const Bp = W(r.i + HOEKEN[b][0], r.j + HOEKEN[b][1]);
      const gat = r.trapGat; const L = (f) => [A[0] + (Bp[0] - A[0]) * f, A[1] + (Bp[1] - A[1]) * f];
      if (gat) { if (gat[0] > 0.01) leuningen.push([A, L(gat[0])]); if (gat[1] < 0.99) leuningen.push([L(gat[1]), Bp]); } else leuningen.push([A, Bp]);
    }
    for (const t of af.trappen || []) {
      const [a, b] = RAND[t.k]; const A = W(t.i + HOEKEN[a][0], t.j + HOEKEN[a][1]); const Bp = W(t.i + HOEKEN[b][0], t.j + HOEKEN[b][1]);
      const L = (f) => [A[0] + (Bp[0] - A[0]) * f, A[1] + (Bp[1] - A[1]) * f];
      const p0 = L(t.f0); const p1 = L(t.f1);
      // Naar binnen: loodrecht op de rand, tegen de richting van de buur in.
      const u = [p1[0] - p0[0], p1[1] - p0[1]]; const n = Math.hypot(...u) || 1; let inw = [-u[1] / n, u[0] / n];
      const mid = [(p0[0] + p1[0]) / 2 + inw[0] * 0.1, (p0[1] + p1[1]) / 2 + inw[1] * 0.1];
      if (!cellen.some((c) => c.deel === dl.id && binnenRing(mid, c.ring))) inw = [-inw[0], -inw[1]];
      const zone = [p0, p1, [p1[0] + inw[0] * TRAP_VRIJ, p1[1] + inw[1] * TRAP_VRIJ], [p0[0] + inw[0] * TRAP_VRIJ, p0[1] + inw[1] * TRAP_VRIJ]];
      trappen.push({ a: p0, b: p1, breed: t.breed, zone });
    }
    for (const p of P?.knopen?.values?.() || []) staanders.push(W(p.i, p.j));
  }
  const m2 = cellen.reduce((s, c) => s + c.m2, 0);
  const uit = { cellen, ringen, leuningen, trappen, staanders, m2, belasting: Number(st.belasting) > 0 ? Number(st.belasting) : BELASTING_STD, eigenBelasting: Number(st.belasting) > 0 };
  _dek.set(st, uit); return uit;
}

// Wat er op punt p (binnenplan) ligt: { h (loopvlak), dak (onderkant van het dak of null), cel } of null (naast het dek).
export function dekOp(dek, p) {
  const c = dek?.cellen.find((x) => binnenRing(p, x.ring)); if (!c) return null;
  if (!c.portaal) return { h: c.h, dak: null, cel: c };
  const { dl, M, B } = c;
  // Terug naar het stelsel van het deel (voor de plaats onder een boog).
  const dx = p[0] - (dl.ox || 0); const dy = p[1] - (dl.oy || 0); const a = -(dl.a || 0);
  const lx = dx * Math.cos(a) - dy * Math.sin(a); const ly = dx * Math.sin(a) + dy * Math.cos(a);
  let top = c.h + c.portaal;
  if (B && c.i >= B.i0 && c.i < B.i1 && c.j >= B.j0 && c.j < B.j1) {
    const X = B.as === 'x'; const s0 = X ? M.x(B.i0) : M.y(B.j0); const L = (X ? M.x(B.i1) : M.y(B.j1)) - s0;
    top = boogZ(B.T, B.pijl, L, Math.max(0, Math.min(1, ((X ? lx : ly) - s0) / L)));
  }
  return { h: c.h, dak: top - DAK_DIKTE, cel: c };
}

// ---------- De items op het dek ----------
const lokaal = (x) => x?.velden?.binnen?.lokaal?.geometrie || null;
const wandPunten = (x) => (lokaal(x)?.type === 'LineString' ? lokaal(x).coordinates : []);
const puntenVan = (g) => (!g ? [] : g.type === 'Point' ? [g.coordinates] : g.type === 'LineString' ? g.coordinates : g.type === 'Polygon' ? g.coordinates[0] : []);
const midden = (pts) => (pts.length ? [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length] : [0, 0]);
const r2 = (v) => Math.round(v * 100) / 100;
const f2 = (v) => Number(v).toLocaleString('nl-BE', { maximumFractionDigits: 2 });

export const opDek = (it, items = []) => (items || []).filter((x) => x.velden?.binnen?.host === it.id && !x.velden?.ruimte && !x.verborgen && lokaal(x));

// Eén item: voetafdruk (punten op het dek), hoogte boven het dek en gewicht (kg, een schatting).
function itemVorm(x, el) {
  const g = lokaal(x);
  if (el && isTrussBouw(x)) {
    const pts = wandPunten(x); const st = trussStukken(pts, x); const T = trussTypeVoor(el, x.velden?.truss);
    const voet = st.flatMap((s) => [s.a.slice(0, 2), s.e.slice(0, 2)]);
    const top = Math.max(0, ...st.map((s) => Math.max(s.a[2], s.e[2]))) + T.B;
    return { soort: 'truss', voet, top, kg: trussTelling(st, T).kg };
  }
  if (el && isWand(el)) {
    const pts = wandPunten(x); const fr = wandStukken(pts, x, el);
    const voet = fr.flatMap((f) => [f.a, [f.a[0] + Math.cos(f.r) * f.b, f.a[1] + Math.sin(f.r) * f.b]]);
    const top = Math.max(0, ...fr.map((f) => (f.z0 || 0) + f.h));
    const m2 = fr.reduce((s, f) => s + f.b * f.h, 0);
    return { soort: 'wand', voet, top, kg: Math.round(m2 * 6) }; // aluminium frame + doek ± 6 kg/m²
  }
  const e = el?.eigenschappen || {};
  const hoogte = Number(e.hoogte_m ?? e.hoogte) || (g?.type === 'Point' ? 1 : 0.75);
  const pts = puntenVan(g);
  return { soort: g?.type === 'Point' ? 'punt' : 'vorm', voet: pts, top: hoogte, kg: Number(e.gewicht_kg ?? e.gewicht) || 0 };
}

// Monsterpunten langs de voetafdruk (ook tussen de hoekpunten), om de rand en het dak goed te treffen.
function monsters(voet) {
  const uit = [...voet];
  for (let k = 0; k + 1 < voet.length; k++) { const a = voet[k]; const b = voet[k + 1]; const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.25); for (let q = 1; q < n; q++) uit.push([a[0] + ((b[0] - a[0]) * q) / n, a[1] + ((b[1] - a[1]) * q) / n]); }
  return uit;
}
const snijdt = (p1, p2, q1, q2) => { const o = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])); return o(p1, p2, q1) !== o(p1, p2, q2) && o(q1, q2, p1) !== o(q1, q2, p2); };

// Controles voor wat op het dek staat. Geeft [{ id, naam, soort: 'dak'|'rand'|'trap'|'last', tekst }].
export function dekControles(it, items, elementenMap) {
  const st = it?.velden?.stelling; const dek = dekVan(st); if (!dek) return [];
  const uit = []; const perCel = new Map();
  for (const x of opDek(it, items)) {
    const el = x.element_id ? elementenMap?.get(x.element_id) : null;
    const naam = x.naam || el?.naam || 'Item';
    let v; try { v = itemVorm(x, el); } catch { continue; }
    if (!v.voet.length) continue;
    const ms = monsters(v.voet);
    // Een punt op (of een paar cm naast) de rand telt als op het dek: daar staat een wand tegen de leuning.
    const opMarge = (p) => dekOp(dek, p) || [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => dekOp(dek, [p[0] + a * RAND_MARGE, p[1] + b * RAND_MARGE])).find(Boolean) || null;
    const op = ms.map(opMarge);
    // Rand: een deel van de voetafdruk ligt naast het dek.
    const naast = op.filter((o) => !o).length;
    if (naast) uit.push({ id: x.id, naam, soort: 'rand', tekst: naast === op.length ? `${naam} staat naast het dek.` : `${naam} steekt over de rand van het dek.` });
    // Dak: de bovenkant boven het dek tegenover de onderkant van het dak op die plek.
    let krap = null;
    for (const o of op) if (o?.dak != null) { const vrij = o.dak - o.h; if (v.top > vrij + 0.005 && (!krap || vrij < krap)) krap = vrij; }
    if (krap != null) uit.push({ id: x.id, naam, soort: 'dak', tekst: `${naam} is ${f2(r2(v.top))} m hoog, onder het dak is er daar ${f2(r2(krap))} m.` });
    // Trapopening: niets binnen 1 m voor de opening.
    for (const t of dek.trappen) {
      const z = [...t.zone, t.zone[0]];
      const raak = ms.some((p) => binnenRing(p, t.zone)) || v.voet.some((p, k) => k + 1 < v.voet.length && z.some((q, n) => n + 1 < z.length && snijdt(p, v.voet[k + 1], q, z[n + 1])));
      if (raak) { uit.push({ id: x.id, naam, soort: 'trap', tekst: `${naam} staat voor de trapopening (hou ${f2(TRAP_VRIJ)} m vrij).` }); break; }
    }
    // Belasting: het gewicht verdeeld over de vakken waar het item op staat.
    if (v.kg > 0) {
      const cs = op.filter(Boolean).map((o) => o.cel);
      for (const c of cs) perCel.set(c, (perCel.get(c) || 0) + v.kg / cs.length);
    }
  }
  for (const [c, kg] of perCel) {
    const per = kg / c.m2;
    if (per > dek.belasting) uit.push({ id: null, naam: `Vak ${c.i + 1},${c.j + 1}`, soort: 'last', tekst: `Vak ${c.i + 1},${c.j + 1}: ± ${Math.round(per)} kg/m², meer dan de ${dek.belasting} kg/m² die het dek mag dragen.` });
  }
  return uit;
}

// Totale last op het dek (kg) en gemiddeld per m², voor de samenvatting.
export function dekLast(it, items, elementenMap) {
  const dek = dekVan(it?.velden?.stelling); if (!dek) return null;
  let kg = 0;
  for (const x of opDek(it, items)) { const el = x.element_id ? elementenMap?.get(x.element_id) : null; try { kg += itemVorm(x, el).kg; } catch { /* niets */ } }
  return { kg: Math.round(kg), perM2: dek.m2 ? Math.round(kg / dek.m2) : 0, max: dek.belasting, eigen: dek.eigenBelasting };
}

// ---------- 3D: prims (zoals TentDrieGL) in het stelsel van de stelling, op dekhoogte ----------
const zOp = (P, dz) => P.map((p) => {
  const s = (q) => (Array.isArray(q) && q.length === 3 ? [q[0], q[1], q[2] + dz] : q);
  const n = { ...p };
  for (const k of ['a', 'b', 'p', 'A', 'B', 'C']) if (n[k]) n[k] = s(n[k]);
  if (n.w) n.w = n.w.map(s); if (n.omtrek) n.omtrek = n.omtrek.map(s); if (n.pos) n.pos = n.pos.map(s);
  if (n.plaats?.Q) { const Q = n.plaats.Q; n.plaats = { ...n.plaats, Q: (...a) => s(Q(...a)) }; }
  return n;
});

function wandPrims(x, el, doekMap, url) {
  const pts = wandPunten(x); const fr = wandStukken(pts, x, el); const d = wandInst(el).diepte / 2; const uit = [];
  for (const f of fr) {
    // Voorkant = rechts van de tekenrichting (zoals in de wandbouwer).
    const u = [Math.cos(f.r), Math.sin(f.r)]; const n = [u[1], -u[0]]; const z0 = f.z0 || 0; const z1 = z0 + f.h; const e = [f.a[0] + u[0] * f.b, f.a[1] + u[1] * f.b];
    const P = (q, off, z) => [q[0] + n[0] * off, q[1] + n[1] * off, z];
    for (const [kant, s] of [['voor', 1], ['achter', -1]]) {
      const ont = f[kant] ? doekMap.get(f[kant]) : null; const off = s * (d + 0.002);
      // Gezien van die kant: links → rechts.
      const [l, r] = s > 0 ? [f.a, e] : [e, f.a]; const ru = s > 0 ? u : [-u[0], -u[1]];
      const vlak = [P(l, off, z1), P(r, off, z1), P(r, off, z0), P(l, off, z0)];
      uit.push({ k: 'vlak', w: vlak, vul: ont?.eigenschappen?.kleur || '#F4F5F7', rand: null, op: 1 });
      if (!ont?.eigenschappen?.beeld || !url) continue;
      const o2 = off * 1.02; const ov = f[`${kant}Over`];
      if (ov && ov.b > 0 && ov.h > 0) {
        // Eén ontwerp over meerdere frames: dit frame toont het stuk u0–u1 (breedte) en v0–v1 (van boven).
        const A0 = [l[0] - ru[0] * ov.u0 * ov.b, l[1] - ru[1] * ov.u0 * ov.b];
        const zt = z1 + ov.v0 * ov.h;
        const A = P(A0, o2, zt); const B = P([A0[0] + ru[0] * ov.b, A0[1] + ru[1] * ov.b], o2, zt); const C = P(A0, o2, zt - ov.h);
        uit.push({ k: 'beeld', href: url(ont.eigenschappen.beeld), A, B, C, omtrek: vlak.map((q) => P([q[0] - n[0] * off, q[1] - n[1] * off], o2, q[2])) });
      } else uit.push({ k: 'beeld', href: url(ont.eigenschappen.beeld), A: P(l, o2, z1), B: P(r, o2, z1), C: P(l, o2, z0) });
    }
    // Aluminium kader rond het frame.
    for (const [a, b] of [[[f.a, z0], [e, z0]], [[f.a, z1], [e, z1]], [[f.a, z0], [f.a, z1]], [[e, z0], [e, z1]]]) uit.push({ k: 'balk', a: [a[0][0], a[0][1], a[1]], b: [b[0][0], b[0][1], b[1]], d: [d * 2 + 0.004, 0.03], kl: '#BCC2C9' });
  }
  return uit;
}

function blokPrims(x, el) {
  const g = lokaal(x); const e = el?.eigenschappen || {}; const kl = e.kleur || x.stijl?.kleur || '#9CA3AF';
  const H = Number(e.hoogte_m ?? e.hoogte) || (g?.type === 'Point' ? 1 : 0.75);
  let ring = g?.type === 'Polygon' ? g.coordinates[0].slice(0, -1) : null;
  if (!ring && g?.type === 'Point') { const [px, py] = g.coordinates; const h = 0.25; ring = [[px - h, py - h], [px + h, py - h], [px + h, py + h], [px - h, py + h]]; }
  if (!ring || ring.length < 3) return [];
  const uit = [{ k: 'vlak', w: ring.map((p) => [p[0], p[1], H]), vul: kl, rand: '#4B5563', op: 1 }];
  for (let k = 0; k < ring.length; k++) { const a = ring[k]; const b = ring[(k + 1) % ring.length]; uit.push({ k: 'vlak', w: [[a[0], a[1], H], [b[0], b[1], H], [b[0], b[1], 0], [a[0], a[1], 0]], vul: kl, rand: null, op: 1 }); }
  return uit;
}

// trussBouw = { trussPrims, zetTrussType } uit TrussStudio (daar wonen ze, naast de trussbouwer).
export function dekPrims(it, items, elementenMap, { trussBouw = null, url = null } = {}) {
  const dek = dekVan(it?.velden?.stelling); if (!dek) return [];
  const doekMap = new Map([...(elementenMap?.values?.() || [])].filter((d) => d.tekenwijze === 'doek').map((d) => [d.id, d]));
  const uit = [];
  for (const x of opDek(it, items)) {
    const el = x.element_id ? elementenMap?.get(x.element_id) : null;
    let P = [];
    try {
      if (el && isTrussBouw(x)) { if (!trussBouw) continue; trussBouw.zetTrussType(trussTypeVoor(el, x.velden?.truss)); P = trussBouw.trussPrims(trussStukken(wandPunten(x), x), x.velden?.truss?.doeken || [], doekMap, /zwart/i.test(el?.naam || '')); }
      else if (el && isWand(el)) P = wandPrims(x, el, doekMap, url);
      else if (lokaal(x)?.type !== 'LineString') P = blokPrims(x, el);
    } catch { P = []; }
    if (!P.length) continue;
    const o = dekOp(dek, midden(puntenVan(lokaal(x))));
    uit.push(...zOp(P, o ? o.h : 0));
  }
  return uit;
}
