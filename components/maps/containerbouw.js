// Containerbouwer: units die op het plan naast, achter of op elkaar staan, als één opstelling.
// Elke unit blijft een eigen item (stuklijst, leverancier, stroom en binnenplan per unit); de bouwer zoekt
// de units die elkaar raken (zelfde draaiing per 90°) en werkt met hun kaders in het assenstelsel van de eerste unit.
//   item.parameters: midden [lng, lat], breedte (langs x), diepte (langs y), rot (graden, met de klok mee)
//   item.velden.verdieping: 0 = op de grond, 1 = erbovenop, …
// Ramen en deuren liggen vast per unit (zoals de leverancier ze levert): de bouwer verandert er niets aan.
const M_LAT = 110574; const mLng = (lat) => 111320 * Math.cos((lat * Math.PI) / 180);
const rad = (g) => (g * Math.PI) / 180;
// Units staan op houten blokken (± 15 cm); de vloer ligt ± 20 cm boven de onderkant van de unit.
const OPLEG = 0.15; const VLOER = 0.2;

export const isTrapEl = (el) => !!el && /trap/i.test(el.naam || '') && el.categorie === 'Units en containers';
// Cateringcontainers (Bevers) zijn kant-en-klare standen: geen unit, dus geen 3D, stapelen of containerbouwer.
// Voertuig (bv. een Leapmotor): staat op een dak of in een glazen container; geen unit.
export const isAutoEl = (el) => !!el && el.categorie === 'Units en containers' && !!el.eigenschappen?.voertuig && el.tekenwijze === 'schaal';
export const isUnitEl = (el) => !!el && !isTrapEl(el) && !isAutoEl(el) && (el.categorie === 'Units en containers' || (el.categorie === 'Toiletten' && /container|unit/i.test(el.naam || '')))
  && el.tekenwijze === 'schaal' && Number(el.breedte_m) > 1.5 && Number(el.diepte_m) > 1.5;
export const isContainerDeel = (el) => isUnitEl(el) || isTrapEl(el) || isAutoEl(el);
export const heeftGlas = (g) => (g?.it?.velden?.gevel || g?.el?.eigenschappen?.gevel || []).some((o) => o.soort === 'glas');

// Schakelunits (Warsco BU-06-CD / CE / CF): D = eindunit open aan de rechterkant (+x), E = midden (beide open),
// F = eindunit open aan de linkerkant (−x). Naast elkaar: D · E · E · F = één grote ruimte.
export function schakelVan(el) {
  const n = String(el?.naam || '');
  const r = /(BU-\d+-C)([DEF])\b/.exec(n); if (r) return { fam: `${el.leverancier || ''}|${r[1]}`, rol: r[2] };
  // Rob Units: 6500 (eind, open rechts) · 6600 (midden) · 6550 (eind, open links).
  const rob = /\(Rob (6500|6600|6550)\)/.exec(n); if (rob) return { fam: 'Rob Units|65', rol: { 6500: 'D', 6600: 'E', 6550: 'F' }[rob[1]] };
  // Algeco Advance: 3 buitenwanden = eindunit (open rechts; de andere eindunit is dezelfde, gedraaid), 2 buitenwanden = midden.
  if (/algeco/i.test(el?.leverancier || '') && /advance/i.test(n)) { if (/3 buitenwanden/.test(n)) return { fam: 'Algeco|Advance', rol: 'D', draaibaar: true }; if (/2 buitenwanden/.test(n)) return { fam: 'Algeco|Advance', rol: 'E' }; }
  // Rob 6650 + 6700: koppel met gang (6 × 6 m), zonder middenstuk.
  const paar = /\(Rob (6650|6700)\)/.exec(n); if (paar) return { fam: 'Rob Units|66', rol: paar[1] === '6650' ? 'D' : 'F' };
  return null;
}
export const openZijden = (rol) => (rol === 'D' ? ['R'] : rol === 'F' ? ['L'] : rol === 'E' ? ['L', 'R'] : []);

export const unitHoogte = (el) => Number(el?.hoogte_m) > 0 ? Number(el.hoogte_m) : 2.8;
export const stapelMax = (el) => Number(el?.eigenschappen?.stapelbaar) || 1;

// Assenstelsel van een item: lokale meters (x langs de breedte, y langs de diepte, oorsprong in een hoek).
export function unitAssen(it) {
  const p = it?.parameters || {}; if (!p.midden) return null;
  const L = Number(p.breedte) || 1; const B = Number(p.diepte) || 1;
  const r = rad(Number(p.rot) || 0); const c = Math.cos(r); const s = Math.sin(r); const ml = mLng(p.midden[1]);
  return {
    L, B, rot: Number(p.rot) || 0,
    naarGeo: ([x, y]) => { const xc = x - L / 2; const yc = y - B / 2; return [p.midden[0] + (xc * c + yc * s) / ml, p.midden[1] + (-xc * s + yc * c) / M_LAT]; },
    vanGeo: ([lng, lat]) => { const E = (lng - p.midden[0]) * ml; const N = (lat - p.midden[1]) * M_LAT; return [E * c - N * s + L / 2, E * s + N * c + B / 2]; },
  };
}

// Kleinste afstand tussen twee convexe veelhoeken (0 als ze overlappen).
const puntSeg = (p, a, b) => { const dx = b[0] - a[0]; const dy = b[1] - a[1]; const l2 = dx * dx + dy * dy || 1; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
const binnen = (p, ring) => { let i = false; for (let k = 0, j = ring.length - 1; k < ring.length; j = k++) { const [xi, yi] = ring[k]; const [xj, yj] = ring[j]; if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) i = !i; } return i; };
// Overlappen twee convexe veelhoeken echt (meer dan `marge` meter)? Scheidende-as-test.
// Kader van een unit: lokaal (0..Lu × 0..Bu) naar het kader van de groep en terug (affien).
export function unitLokaal(g) {
  const T = g.T || ((q) => [g.x0 + q[0], g.y0 + q[1]]); const o = T([0, 0]); const ex = T([1, 0]).map((v, i) => v - o[i]); const ey = T([0, 1]).map((v, i) => v - o[i]);
  const det = ex[0] * ey[1] - ex[1] * ey[0] || 1;
  const terug = (p) => { const dx = p[0] - o[0]; const dy = p[1] - o[1]; return [(dx * ey[1] - dy * ey[0]) / det, (ex[0] * dy - ex[1] * dx) / det]; };
  return { T, terug, Lu: g.Lu || g.x1 - g.x0, Bu: g.Bu || g.y1 - g.y0 };
}
// Welk deel van het dak van g is bedekt door units op de verdieping erboven (0–1).
export function dakDekking(g, groep) {
  const { T, Lu, Bu } = unitLokaal(g); const boven = groep.filter((o) => o.v === g.v + 1 && !o.trap && !o.auto && o.hk); if (!boven.length) return 0;
  let n = 0; let in_ = 0;
  for (let i = 0; i < 12; i++) for (let j = 0; j < 5; j++) { n++; const p = T([((i + 0.5) / 12) * Lu, ((j + 0.5) / 5) * Bu]); if (boven.some((o) => binnen(p, o.hk))) in_++; }
  return in_ / n;
}
export function veelhoekenOverlap(A, B, marge = 0.05) {
  if (!A || !B) return false;
  for (const P of [A, B]) for (let k = 0; k < P.length; k++) {
    const a = P[k]; const b = P[(k + 1) % P.length]; const n = [b[1] - a[1], a[0] - b[0]]; const l = Math.hypot(...n) || 1;
    const pr = (Q) => Q.map((q) => (q[0] * n[0] + q[1] * n[1]) / l);
    const pa = pr(A); const pb = pr(B);
    if (Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb)) < marge) return false;
  }
  return true;
}
export function veelhoekAfstand(A, B) {
  if (!A || !B) return Infinity;
  if (A.some((p) => binnen(p, B)) || B.some((p) => binnen(p, A))) return 0;
  let d = Infinity;
  for (const [P, Q] of [[A, B], [B, A]]) for (const p of P) for (let k = 0; k < Q.length; k++) d = Math.min(d, puntSeg(p, Q[k], Q[(k + 1) % Q.length]));
  return d;
}

// De opstelling rond een unit: alle units en trappen die (via elkaar) raken of op elkaar staan.
// Geeft [{ it, el, x0, y0, x1, y1, v, rot (verschil met de eerste unit: 0/90/180/270), H }] in het kader van de eerste unit.
// kader (optioneel): { midden, rot, breedte, diepte } — een vast assenstelsel, zodat de opstelling niet
// meedraait als je de unit draait waarop de bouwer geopend werd.
// Units onder een vrije hoek (geen veelvoud van 90°) horen er ook bij: vrij = true, met hun omhullende rechthoek.
export function unitGroep(it, el, items = [], elementenMap = new Map(), kader0 = null, extra = null) {
  const A = kader0?.midden ? unitAssen({ parameters: kader0 }) : unitAssen(it); if (!A) return [];
  const leden = [];
  const kand = (items || []).filter((x) => x && !x.verborgen && x.parameters?.midden && isContainerDeel(elementenMap.get(x.element_id)));
  if (!kand.some((x) => x.id === it.id)) kand.unshift(it);
  const kader = (x) => {
    const e = x.id === it.id ? el : elementenMap.get(x.element_id); const B2 = unitAssen(x); if (!B2) return null;
    const d = ((((B2.rot - A.rot) % 360) + 360) % 360); const vrij = Math.abs(d - Math.round(d / 90) * 90) > 3; const q = vrij ? Math.round(d * 10) / 10 : Math.round(d / 90) * 90 % 360;
    const hk = [[0, 0], [B2.L, 0], [B2.L, B2.B], [0, B2.B]].map((h) => A.vanGeo(B2.naarGeo(h)));
    const xs = hk.map((h) => h[0]); const ys = hk.map((h) => h[1]);
    return { it: x, el: e, T: (q) => A.vanGeo(B2.naarGeo(q)), Lu: B2.L, Bu: B2.B, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), v: Number(x.velden?.verdieping) || 0, rot: q, vrij, hk, H: unitHoogte(e), trap: isTrapEl(e), auto: isAutoEl(e) };
  };
  const alle = kand.map(kader).filter(Boolean);
  const eerste = alle.find((k) => k.it.id === it.id); if (!eerste) return [];
  const raak = (a, b) => {
    // Schuin (vrije hoek): de echte omtrekken tot op een halve meter, niet de omhullende rechthoeken.
    if ((a.vrij || b.vrij) && a.v === b.v) return veelhoekAfstand(a.hk, b.hk) < 0.5;
    const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0); const oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
    if (a.v === b.v) return (ox > -0.15 && oy > 0.3) || (oy > -0.15 && ox > 0.3); // naast elkaar (gedeelde zijde)
    if (Math.abs(a.v - b.v) === 1) return ox > 0.3 && oy > 0.3; // op elkaar
    return false;
  };
  // Wat al samen in een groep zit (de opstelling op het plan), hoort er altijd bij, ook als het niet (meer) raakt:
  // zo verdwijnt een unit niet uit de bouwer als je hem draait of verschuift.
  const groep = [eerste]; const in_ = new Set([eerste.it.id]);
  if (it.groep_id) for (const c of alle) if (!in_.has(c.it.id) && c.it.groep_id === it.groep_id) { groep.push(c); in_.add(c.it.id); }
  // In de bouwer geplaatst (ook los van de rest): hoort erbij.
  if (extra?.length) for (const c of alle) if (!in_.has(c.it.id) && extra.includes(c.it.id)) { groep.push(c); in_.add(c.it.id); }
  for (let k = 0; k < groep.length && groep.length < 40; k++) for (const c of alle) if (!in_.has(c.it.id) && raak(groep[k], c)) { groep.push(c); in_.add(c.it.id); }
  // Hoogte van elk lid: bovenop de hoogste unit eronder.
  const perV = [...groep].sort((a, b) => a.v - b.v);
  for (const g of perV) {
    const ov = (o) => Math.min(o.x1, g.x1) - Math.max(o.x0, g.x0) > 0.3 && Math.min(o.y1, g.y1) - Math.max(o.y0, g.y0) > 0.3;
    // Een wagen op de grond in een (glazen) container staat op de containervloer.
    if (!g.v && g.auto) { const in_ = perV.find((o) => !o.v && !o.trap && !o.auto && ov(o)); g.z0 = in_ ? in_.z0 + VLOER : 0; continue; }
    if (!g.v) { g.z0 = g.trap ? 0 : OPLEG; continue; }
    const onder = perV.filter((o) => o.v === g.v - 1 && !o.trap && !o.auto && Math.min(o.x1, g.x1) - Math.max(o.x0, g.x0) > 0.3 && Math.min(o.y1, g.y1) - Math.max(o.y0, g.y0) > 0.3);
    g.z0 = onder.length ? Math.max(...onder.map((o) => o.z0 + o.H)) : g.v * 2.8;
  }
  // Trap: het bordes ligt op vloerhoogte van de unit(s) erboven die ertegen staan.
  for (const t of groep.filter((x) => x.trap)) {
    const boven = groep.filter((o) => { if (o.trap || o.auto || o.v !== t.v + 1) return false; if ((t.vrij || o.vrij) && t.hk && o.hk) return veelhoekAfstand(t.hk, o.hk) < 0.35; const ox = Math.min(o.x1, t.x1) - Math.max(o.x0, t.x0); const oy = Math.min(o.y1, t.y1) - Math.max(o.y0, t.y0); return (ox > 0.3 && oy > -0.3) || (oy > 0.3 && ox > -0.3); });
    const terras = groep.filter((o) => !o.trap && !o.auto && o.v === t.v && o.it?.velden?.dakterras && trapBij(t, o));
    t.H = boven.length ? Math.min(...boven.map((o) => o.z0)) + VLOER - t.z0 : terras.length ? Math.max(...terras.map((o) => o.z0 + o.H)) - t.z0 : t.z0 + OPLEG + 3 + VLOER - t.z0;
  }
  for (const g of groep) { if (leden.length < 40) leden.push(g); }
  return leden;
}

// Welke schakelunit hoort op welke plek: per rij (zelfde verdieping, zelfde diepte, naast elkaar langs x) D … E … F.
// Geeft [{ id, rol }] voor de units waarvan het type moet wisselen.
export function schakelPlan(groep) {
  const uit = [];
  const sch = groep.filter((g) => !g.trap && schakelVan(g.el) && (g.rot === 0 || g.rot === 180));
  const gezien = new Set();
  for (const g of sch) {
    if (gezien.has(g.it.id)) continue;
    const fam = schakelVan(g.el).fam;
    const rij = sch.filter((o) => o.v === g.v && schakelVan(o.el).fam === fam && Math.abs(o.y0 - g.y0) < 0.15 && Math.abs(o.y1 - g.y1) < 0.15).sort((a, b) => a.x0 - b.x0);
    // Aaneengesloten stukken in die rij.
    let stuk = [];
    const sluit = () => {
      if (stuk.length >= 2) stuk.forEach((o, k) => {
        const rolPlan = k === 0 ? 'D' : k === stuk.length - 1 ? 'F' : 'E';
        const rol = o.rot === 180 ? ({ D: 'F', F: 'D', E: 'E' })[rolPlan] : rolPlan; // gedraaid: links en rechts wisselen
        if (schakelVan(o.el).rol !== rol) uit.push({ id: o.it.id, rol, fam });
      });
      for (const o of stuk) gezien.add(o.it.id); stuk = [];
    };
    for (const o of rij) { if (stuk.length && o.x0 - stuk[stuk.length - 1].x1 > 0.15) sluit(); stuk.push(o); }
    sluit();
  }
  return uit;
}
export function schakelElement(elementen, fam, rol) {
  const l = (elementen || []).filter((e) => e.actief !== false && !e.plan_id && schakelVan(e)?.fam === fam);
  return l.find((e) => schakelVan(e).rol === rol) || null;
}
// Geen aparte eindunit voor de andere kant (Algeco): dezelfde eindunit, 180° gedraaid.
export function schakelGedraaid(elementen, fam, rol) {
  if (rol !== 'D' && rol !== 'F') return null;
  const ander = schakelElement(elementen, fam, rol === 'D' ? 'F' : 'D');
  return ander && schakelVan(ander).draaibaar ? ander : null;
}

// Open zijden van een lid in het kader van de groep (L = −x, R = +x).
export function openInGroep(g) {
  const s = schakelVan(g.el); if (!s) return [];
  const eigen = openZijden(s.rol);
  return g.rot === 180 ? eigen.map((z) => (z === 'L' ? 'R' : 'L')) : g.rot === 0 ? eigen : [];
}

// Staat een trap tegen een unit (ernaast, niet eronder)? Schuin: met de echte omtrekken.
const trapBij = (t, g) => {
  if ((t.vrij || g.vrij) && t.hk && g.hk) return veelhoekAfstand(t.hk, g.hk) < 0.35 && !veelhoekenOverlap(t.hk, g.hk, 0.3);
  const ov = Math.min(t.x1, g.x1) - Math.max(t.x0, g.x0) > 0.3 && Math.min(t.y1, g.y1) - Math.max(t.y0, g.y0) > 0.3;
  // Ertegen: langs een zijde (minstens 30 cm gedeeld) met hoogstens 25 cm speling, aan eender welke kant.
  const ox = Math.min(t.x1, g.x1) - Math.max(t.x0, g.x0); const oy = Math.min(t.y1, g.y1) - Math.max(t.y0, g.y0);
  return !ov && ((ox > 0.3 && oy > -0.25) || (oy > 0.3 && ox > -0.25));
};
const puntBij = (p, hk) => (binnen(p, hk) ? 0 : Math.min(...hk.map((a, i) => puntSeg(p, a, hk[(i + 1) % hk.length]))));

// Wat je best nakijkt in de opstelling.
export function containerMeldingen(groep) {
  const uit = [];
  const units = groep.filter((g) => !g.trap && !g.auto); const traps = groep.filter((g) => g.trap);
  const naam = (g) => g.it.naam || (/\(([^)]*[A-Z]{2,}[^)]*\d[^)]*)\)\s*$/.exec(g.el?.naam || '') || [])[1] || g.el?.naam || 'Unit';
  const overlap = (a, b) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.3 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.3;
  for (const g of units) {
    if (g.v > 0) {
      const onder = units.filter((o) => o.v === g.v - 1 && overlap(o, g));
      const opp = (g.x1 - g.x0) * (g.y1 - g.y0); const gedekt = onder.reduce((a, o) => a + Math.max(0, Math.min(o.x1, g.x1) - Math.max(o.x0, g.x0)) * Math.max(0, Math.min(o.y1, g.y1) - Math.max(o.y0, g.y0)), 0);
      if (gedekt < opp * 0.97) uit.push({ soort: 'let-op', ids: [g.it.id], tekst: `${naam(g)}: rust niet volledig op de units eronder (overbrugt of kraagt uit): laat dit nakijken door de verhuurder.` });
      const max = Math.min(stapelMax(g.el), ...onder.map((o) => stapelMax(o.el)));
      if (g.v + 1 > max) uit.push({ soort: 'fout', ids: [g.it.id, ...onder.map((o) => o.it.id)], tekst: `${naam(g)}: ${g.v + 1} hoog, maximaal ${max}.` });
    }
    const s = schakelVan(g.el);
    if (s) for (const z of openInGroep(g)) {
      const buur = units.some((o) => o !== g && o.v === g.v && schakelVan(o.el) && Math.abs(o.y0 - g.y0) < 0.15 && (z === 'R' ? Math.abs(o.x0 - g.x1) < 0.15 : Math.abs(o.x1 - g.x0) < 0.15));
      if (!buur) uit.push({ soort: 'fout', ids: [g.it.id], tekst: `${naam(g)}: open aan de ${z === 'R' ? 'rechter' : 'linker'}kant zonder buur.` });
    }
  }
  // Elke bovenverdieping heeft een trap nodig (een trap op verdieping v reikt tot verdieping v + 1).
  const hoogsteV = Math.max(0, ...units.map((g) => g.v));
  for (let v = 1; v <= hoogsteV; v++) {
    const boven = units.filter((g) => g.v === v); if (!boven.length) continue;
    const ok = traps.some((t) => t.v === v - 1 && boven.some((g) => trapBij(t, g)));
    // Of bereikbaar via een dakterras eronder dat zelf een trap heeft.
    const viaTerras = boven.some((g) => units.some((o) => o.v === v - 1 && o.it?.velden?.dakterras && overlap(o, g) && traps.some((t) => t.v === o.v && trapBij(t, o))));
    if (!ok && !viaTerras) uit.push({ soort: 'fout', ids: boven.map((g) => g.it.id), tekst: `Verdieping ${v}: geen trap.` });
  }
  const naast = (t, g) => trapBij(t, g);
  const terrassen = units.filter((g) => g.it?.velden?.dakterras);
  for (const g of terrassen) {
    if (dakDekking(g, groep) > 0.9) uit.push({ soort: 'fout', ids: [g.it.id], tekst: `${naam(g)}: dakterras, maar het dak is volledig bebouwd.` });
    else if (!traps.some((t) => t.v === g.v && naast(t, g))) uit.push({ soort: 'fout', ids: [g.it.id], tekst: `${naam(g)}: dakterras zonder trap.` });
  }
  if (traps.length && !hoogsteV && !terrassen.length) uit.push({ soort: 'let-op', ids: traps.map((t) => t.it.id), tekst: 'Trap zonder unit erboven.' });
  return uit;
}

// Nieuwe plek naast een lid (in het kader van de groep), even diep of even breed als de nieuwe unit.
// zijde: L (−x), R (+x), V (−y), A (+y), O (erbovenop). Geeft { x0, y0, L, B, v } (L langs x, B langs y).
export function plekNaast(g, el2, zijde, rot = 0) {
  const b = Number(el2.breedte_m) || 3; const d = Number(el2.diepte_m) || 6;
  const [L, B] = rot === 90 || rot === 270 ? [d, b] : [b, d];
  if (zijde === 'O') return { x0: g.x0, y0: g.y0, L, B, v: g.v + 1 };
  if (zijde === 'R') return { x0: g.x1, y0: g.y0, L, B, v: g.v };
  if (zijde === 'L') return { x0: g.x0 - L, y0: g.y0, L, B, v: g.v };
  if (zijde === 'A') return { x0: g.x0, y0: g.y1, L, B, v: g.v };
  return { x0: g.x0, y0: g.y0 - B, L, B, v: g.v };
}
// Trap tegen een bovenste unit: op de verdieping eronder, langs de lange zijde (V of A), tegen het linker- of rechtereinde.
// Zijde V/A: langs de lange zijde, kant L/R = waar het bordes komt. Zijde L/R (kopse kant): de trap staat dwars, kant V/A = waar het bordes komt.
// Een dakterras (unit zonder verdieping erboven) krijgt een trap op dezelfde verdieping; anders reikt de trap tot de unit.
export function plekTrap(g, trapEl, zijde = 'V', kant = 'L') {
  // Unit die in het kader langs y ligt: rekenen in gespiegelde assen en terug omzetten.
  if (g.y1 - g.y0 > g.x1 - g.x0 + 0.01) {
    const p = plekTrap({ ...g, x0: g.y0, x1: g.y1, y0: g.x0, y1: g.x1 }, trapEl, zijde, kant);
    return { x0: p.y0, y0: p.x0, L: p.B, B: p.L, v: p.v, q: { 0: 270, 180: 90, 270: 0, 90: 180 }[p.q] };
  }
  const lang = Number(trapEl.breedte_m) || 5.6; const diep = Number(trapEl.diepte_m) || 1.4;
  const v = g.it?.velden?.dakterras ? g.v : Math.max(0, g.v - 1);
  if (zijde === 'L' || zijde === 'R') {
    const x0 = zijde === 'L' ? g.x0 - diep : g.x1;
    const y0 = kant === 'A' ? g.y1 - lang : g.y0;
    // Draaiing t.o.v. het kader (met de klok mee): 270° = klimt naar +y (bordes achter), 90° = naar −y (bordes voor).
    return { x0, y0, L: diep, B: lang, v, q: kant === 'A' ? 270 : 90 };
  }
  const x0 = kant === 'L' ? g.x0 : g.x1 - lang;
  return { x0, y0: zijde === 'V' ? g.y0 - diep : g.y1, L: lang, B: diep, v, q: kant === 'L' ? 180 : 0 };
}

// Deuren en ramen liggen vast per unit (eigenschappen.gevel), zoals de leverancier ze levert:
//   [{ zijde: V|A|L|R, soort: deur|deur2|raam, van: m vanaf de linkerhoek (van buiten bekeken), breedte, hoogte, onder }]
// V = voorkant (y = 0), A = achterkant (y = diepte), L = links (x = 0), R = rechts (x = breedte).
export const GEVEL_SOORTEN = { deur: { naam: 'Deur', b: 0.9, h: 2.0, o: 0 }, deur2: { naam: 'Dubbele deur', b: 1.8, h: 2.0, o: 0 }, raam: { naam: 'Raam', b: 1.2, h: 1.0, o: 1.0 }, glas: { naam: 'Glazen wand', b: 2.4, h: 2.3, o: 0 }, klep: { naam: 'Klep (bar)', b: 4.0, h: 1.1, o: 1.05 }, open: { naam: 'Open zijde (vouwdeuren)', b: 5.8, h: 2.3, o: 0 }, neerklap: { naam: 'Neerklapbare wand (terras)', b: 5.8, h: 2.3, o: 0 } };
export const gevelZijdeLengte = (z, L, B) => (z === 'V' || z === 'A' ? L : B);
// Van een opening: begin- en eindpunt op de wand (unit-lokaal) en de normaal naar buiten.
export function gevelLijn(o, L, B) {
  const S = GEVEL_SOORTEN[o.soort] || GEVEL_SOORTEN.raam; const b = Number(o.breedte) > 0 ? Number(o.breedte) : S.b; const v = Math.max(0, Number(o.van) || 0);
  if (o.zijde === 'A') return { a: [L - v, B], e: [L - v - b, B], n: [0, 1] };
  if (o.zijde === 'L') return { a: [0, B - v], e: [0, B - v - b], n: [-1, 0] };
  if (o.zijde === 'R') return { a: [L, v], e: [L, v + b], n: [1, 0] };
  return { a: [v, 0], e: [v + b, 0], n: [0, -1] };
}
export const gevelHoogte = (o) => { const S = GEVEL_SOORTEN[o.soort] || GEVEL_SOORTEN.raam; return [Number(o.onder) >= 0 && o.onder !== '' && o.onder != null ? Number(o.onder) : S.o, Number(o.hoogte) > 0 ? Number(o.hoogte) : S.h]; };

// Stuklijst van de opstelling: per element het aantal, stroom per unit.
export function containerTelling(groep) {
  const m = new Map();
  for (const g of groep) { const k = g.el?.id || g.it.id; const r = m.get(k) || { naam: g.el?.naam || 'Unit', leverancier: g.el?.leverancier || '', aantal: 0, kw: 0, aans: 0 }; r.aantal += 1; for (const a of g.el?.eigenschappen?.aansluitingen || []) { r.kw += Number(a.kw) || 0; r.aans += 1; } m.set(k, r); }
  return [...m.values()].sort((a, b) => a.naam.localeCompare(b.naam, 'nl'));
}

// 3D: elke unit een doos met hoekstijlen en een dak; open zijden van schakelunits zonder wand; trappen met bordes.
// Uitzicht per leverancier: Rob Units = blauw kader en crème golfplaat, Warsco = antraciet kader en lichte sandwichpanelen.
// Zeecontainer: gegolfde stalen wanden (ribben om de 28 cm), het frame in dezelfde kleur, hoekstukken en aan de kopse
// kant de deuren met vier sluitstangen. Kleur: eigenschappen.kleur van het element, zwart als de naam dat zegt, anders blauw.
export const isZeeEl = (el) => /zeecontainer|shipping ?container|dry ?van/i.test(el?.naam || '');
const donkerder = (hex, f = 0.72) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return '#2B2F33'; const n = parseInt(m[1], 16); const c = (v) => Math.round(v * f).toString(16).padStart(2, '0'); return `#${c((n >> 16) & 255)}${c((n >> 8) & 255)}${c(n & 255)}`; };
export function unitStijl(el, eigenKleur = null) {
  if (isZeeEl(el)) { const kl = eigenKleur || el?.eigenschappen?.kleur || (/zwart|black/i.test(el?.naam || '') ? '#25282C' : '#2457A6'); return { zee: true, kader: donkerder(kl, 0.8), paneel: kl, naad: kl, naadAf: 0.28 }; }
  if (/algeco/i.test(el?.leverancier || '')) return { kader: '#AEB3B8', boven: '#C8102E', paneel: '#F0F1EF', naad: '#D3D6D9', naadAf: 1.0 };
  if (/rob/i.test(el?.leverancier || '')) return { kader: '#1F5FB8', paneel: '#ECE6D3', naad: '#D6CFB9', naadAf: 0.12 };
  return { kader: '#3A4046', paneel: '#E4E3DD', naad: '#C9C8C1', naadAf: 1.1 };
}
// opties: { weg: id dat verborgen is (wordt versleept), spook: { x0, y0, x1, y1, z0, H, ok } voorbeeld van de plek }
export function containerPrims(groep, gekozen = null, opties = {}) {
  const prims = [];
  // Een unit onder een vrije hoek wordt in zijn eigen kader getekend en daarna in het kader van de groep gezet.
  let naar = null; const mp = (p) => (naar ? naar(p) : p);
  const vlak = (w, vul, op = 1, data = null, rand = 'vul') => prims.push({ k: 'vlak', w: w.map(mp), vul, op, rand, data });
  const net = (pos, idx, kl, soort, data = null) => prims.push({ k: 'net', pos: pos.map(mp), idx, kl, soort, data });
  const balk = (a, b, d, kl, extra = {}) => prims.push({ k: 'balk', a: mp(a), b: mp(b), d, kl, ...extra });
  const KADER = '#3A4046'; const PANEEL = '#E4E3DD'; const NAAD = '#C9C8C1'; const DAK = '#8E9399'; const WIT = '#F4F5F3'; const GALVA = '#8F959A'; const ROOSTER = '#757B81'; // verzinkt staal: donker genoeg om naast de units niet weg te vallen
  const sp = opties.spook;
  if (sp) {
    const k = sp.ok ? '#3B82F6' : '#DC2626'; const z0 = sp.z0 || 0; const z1 = z0 + (sp.H || 2.8);
    const hk = [[sp.x0, sp.y0], [sp.x1, sp.y0], [sp.x1, sp.y1], [sp.x0, sp.y1]];
    for (let i = 0; i < 4; i++) { const a = hk[i]; const b = hk[(i + 1) % 4]; vlak([[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]], k, 0.35); }
    vlak(hk.map(([x, y]) => [x, y, z1]), k, 0.45); vlak(hk.map(([x, y]) => [x, y, Math.max(0.01, z0)]), k, 0.25);
  }
  for (const g0 of groep) {
    if (opties.weg && g0.it.id === opties.weg) continue;
    if (g0.trap && g0.vrij && g0.T) {
      // Trap onder een vrije hoek: in zijn eigen kader (klimt naar +x), geen leuning aan de kant waar een unit tegen staat.
      naar = ([x, y, z]) => { const q = g0.T([x, y]); return [q[0], q[1], z]; };
      const tegenFn = (y, k) => { const m = g0.T([g0.Lu / 2, k ? g0.Bu + 0.1 : -0.1]); return groep.some((o) => !o.trap && !o.auto && o.hk && puntBij(m, o.hk) < 0.2); };
      const kop = g0.T([g0.Lu + 0.1, g0.Bu / 2]); const kopTegen = groep.some((o) => !o.trap && !o.auto && o.hk && puntBij(kop, o.hk) < 0.2);
      trapPrims({ ...g0, x0: 0, y0: 0, x1: g0.Lu, y1: g0.Bu }, { vlak, balk, GALVA, ROOSTER, data: { unit: g0.it.id, sleep: true }, tegenFn, kopTegen });
      continue;
    }
    const vrij = g0.vrij && !g0.trap && g0.T;
    naar = vrij ? ([x, y, z]) => { const q = g0.T([x, y]); return [q[0], q[1], z]; } : null;
    const g = vrij ? { ...g0, x0: 0, y0: 0, x1: g0.Lu, y1: g0.Bu, T: (q) => q } : g0;
    const { x0, y0, x1, y1 } = g; const z0 = g.z0 || 0; const data = { unit: g.it.id, sleep: true }; const dataDak = { unit: g.it.id, sleep: true, boven: true };
    if (g.auto) { autoPrims(g, { net, data, aan: gekozen === g.it.id }); continue; }
    if (g.trap) {
      // De trap klimt langs de lange zijde, in de richting van de draaiing (0° = naar +x); andere richtingen via een spiegeling van de assen.
      const langY = y1 - y0 > x1 - x0; const terug = langY ? g.rot === 90 : g.rot === 180; // 90° (met de klok mee) = de trap klimt naar −y, zoals op het plan
      // De trap wordt langs zijn lange as getekend (u van laag naar bordes, w dwars) en daarna in het kader gezet.
      const M = ([u, w, z]) => { const u2 = terug ? (langY ? y0 + y1 : x0 + x1) - u : u; return langY ? [w, u2, z] : [u2, w, z]; };
      const g2 = langY ? { ...g, x0: y0, x1: y1, y0: x0, y1: x1 } : g;
      // Kop van het bordes in het echte kader: staat daar een unit tegen, dan is dat de doorgang (geen leuning).
      const kopTegen = groep.some((o) => { if (o.trap || o.auto) return false; if (langY) { const yk = terug ? y0 : y1; return Math.abs((terug ? o.y1 : o.y0) - yk) < 0.12 && Math.min(o.x1, x1) - Math.max(o.x0, x0) > 0.3; } const xk = terug ? x0 : x1; return Math.abs((terug ? o.x1 : o.x0) - xk) < 0.12 && Math.min(o.y1, y1) - Math.max(o.y0, y0) > 0.3; });
      trapPrims(g2, { vlak: (w, ...r) => vlak(w.map(M), ...r), balk: (a, b, ...r) => balk(M(a), M(b), ...r), GALVA, ROOSTER, data, groep: langY ? groep.map((u) => ({ ...u, x0: u.y0, x1: u.y1, y0: u.x0, y1: u.x1 })) : groep, kopTegen });
      continue;
    }
    const H = g.H; const z1 = z0 + H; const aan = gekozen === g.it.id; const st = unitStijl(g.el, g.it?.velden?.branding?.kleur);
    // Eigen kleur van de unit: wanden, kader, hoekstijlen en dak (bij een zeecontainer het kader een tint donkerder, zoals echt).
    const eigenKl = g.it?.velden?.branding?.kleur || null;
    const pan = aan ? '#D3E2F5' : st.paneel; const KADER2 = eigenKl ? (st.zee ? donkerder(eigenKl, 0.85) : eigenKl) : st.kader; const DAK2 = eigenKl || (st.zee ? st.kader : DAK);
    const open = new Set(vrij ? [] : openInGroep(g));
    const P = 0.16; const h = P / 2; // hoekstijl 16 × 16 cm
    const ONDER = 0.2; const BOVEN = 0.24; // onder- en bovenframe
    // Houten blokken onder de hoeken en in het midden van de lange zijden (enkel op de grond).
    if (!g.v) for (const [x, y] of [[x0 + 0.2, y0 + 0.2], [x1 - 0.2, y0 + 0.2], [x1 - 0.2, y1 - 0.2], [x0 + 0.2, y1 - 0.2], [(x0 + x1) / 2, y0 + 0.2], [(x0 + x1) / 2, y1 - 0.2]]) balk([x, y, 0], [x, y, z0], [0.3, 0.3], '#8B6E4E', { mat: 'hout' });
    // Hoekstijlen.
    for (const [x, y] of [[x0 + h, y0 + h], [x1 - h, y0 + h], [x1 - h, y1 - h], [x0 + h, y1 - h]]) balk([x, y, z0], [x, y, z1], [P, P], KADER2);
    // Onder- en bovenframe rondom (bij een open schakelzijde ook: het frame blijft).
    const rand = [[[x0, y0 + h], [x1, y0 + h], 'V'], [[x1 - h, y0], [x1 - h, y1], 'R'], [[x1, y1 - h], [x0, y1 - h], 'A'], [[x0 + h, y1], [x0 + h, y0], 'L']];
    for (const [a, b] of rand) { balk([a[0], a[1], z0 + ONDER / 2], [b[0], b[1], z0 + ONDER / 2], [P, ONDER], KADER2); balk([a[0], a[1], z1 - BOVEN / 2], [b[0], b[1], z1 - BOVEN / 2], [P, BOVEN], eigenKl ? KADER2 : st.boven || KADER2); }
    // Dak: iets onder de bovenrand, met een lichte goot.
    vlak([[x0 + P, y0 + P, z1 - 0.06], [x1 - P, y0 + P, z1 - 0.06], [x1 - P, y1 - P, z1 - 0.06], [x0 + P, y1 - P, z1 - 0.06]], DAK2, 1, dataDak);
    // Vloer binnen (zichtbaar bij open zijden).
    vlak([[x0 + P, y0 + P, z0 + ONDER], [x1 - P, y0 + P, z0 + ONDER], [x1 - P, y1 - P, z0 + ONDER], [x0 + P, y1 - P, z0 + ONDER]], '#7C7A73', 1, data);
    // Wandpanelen tussen de frames, met de verticale naden van de sandwichpanelen (± 1,1 m).
    const W = { V: [[x0 + P, y0], [x1 - P, y0], [0, -1]], R: [[x1, y0 + P], [x1, y1 - P], [1, 0]], A: [[x1 - P, y1], [x0 + P, y1], [0, 1]], L: [[x0, y1 - P], [x0, y0 + P], [-1, 0]] };
    const za = z0 + ONDER; const zb = z1 - BOVEN;
    // Zijden met een glazen wand: geen paneel erachter (het glas komt bij de gevel).
    const glasZ = new Set();
    if (g.T) for (const o of g.it?.velden?.gevel || g.el?.eigenschappen?.gevel || []) {
      if (!['glas', 'open', 'neerklap'].includes(o.soort)) continue;
      const { a, e } = gevelLijn(o, g.Lu, g.Bu); const m = g.T([(a[0] + e[0]) / 2, (a[1] + e[1]) / 2]);
      const af = { V: Math.abs(m[1] - y0), A: Math.abs(m[1] - y1), L: Math.abs(m[0] - x0), R: Math.abs(m[0] - x1) };
      glasZ.add(Object.entries(af).sort((p, q) => p[1] - q[1])[0][0]);
    }
    // Branding: een kleur voor alle wanden en per zijde een doek (ontwerp uit de bibliotheek).
    const br = g.it?.velden?.branding || {}; const zijdeVan = {};
    if (g.T) for (const [zl, m0] of [['V', [g.Lu / 2, 0]], ['A', [g.Lu / 2, g.Bu]], ['L', [0, g.Bu / 2]], ['R', [g.Lu, g.Bu / 2]]]) {
      const m = g.T(m0); const af = { V: Math.abs(m[1] - y0), A: Math.abs(m[1] - y1), L: Math.abs(m[0] - x0), R: Math.abs(m[0] - x1) };
      zijdeVan[Object.entries(af).sort((p, q) => p[1] - q[1])[0][0]] = zl;
    }
    const pan2 = br.kleur || pan; // de gekozen kleur blijft zichtbaar, ook als de unit geselecteerd is
    for (const [z, [a0, b0, n]] of Object.entries(W)) {
      if (open.has(z) || glasZ.has(z)) continue;
      const ont = br[zijdeVan[z]] ? opties.doekMap?.get(br[zijdeVan[z]]) : null;
      if (ont) {
        const d = 0.012; const P3 = (q, zz) => [q[0] + n[0] * d, q[1] + n[1] * d, zz]; const kl = ont.eigenschappen?.kleur || '#0F766E';
        vlak([P3(a0, za), P3(b0, za), P3(b0, zb), P3(a0, zb)], kl, 1, { ...data, zijde: zijdeVan[z] || z });
        const src = ont.eigenschappen?.beeld && opties.url ? opties.url(ont.eigenschappen.beeld) : null;
        if (src) { const Wd = Math.hypot(b0[0] - a0[0], b0[1] - a0[1]); const ux = (b0[0] - a0[0]) / Wd; const uy = (b0[1] - a0[1]) / Wd; const d2 = d + 0.004;
          const Q = (x, y) => [a0[0] + ux * x + n[0] * d2, a0[1] + uy * x + n[1] * d2, zb - y];
          prims.push({ k: 'beeld', A: mp(Q(0, 0)), B: mp(Q(Wd, 0)), C: mp(Q(0, zb - za)), href: src, plaats: { W: Wd, H: zb - za, Q: (x, y) => mp(Q(x, y)), wijze: br.plaatsing || 'vullen', start: 'links', rv: Number(ont.eigenschappen?.verhouding) || 0 } }); }
      }
      const a = [a0[0] - n[0] * 0.03, a0[1] - n[1] * 0.03]; const b = [b0[0] - n[0] * 0.03, b0[1] - n[1] * 0.03];
      vlak([[a[0], a[1], za], [b[0], b[1], za], [b[0], b[1], zb], [a[0], a[1], zb]], pan2, 1, { ...data, zijde: zijdeVan[z] || z }); // zijde: voor branding door op de wand te klikken
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]); const nr = Math.max(1, Math.round(l / st.naadAf));
      if (st.zee) {
        // Gegolfde wand: ribben van 13 cm breed en 4 cm diep, om de 28 cm, in de kleur van de wand (het licht maakt het reliëf).
        const langsX = Math.abs(n[1]) > 0.5; const dRib = langsX ? [0.13, 0.04] : [0.04, 0.13]; const kl = br.kleur || pan;
        for (let k = 0; k < nr; k++) { const f = (k + 0.5) / nr; const q = [a[0] + (b[0] - a[0]) * f + n[0] * 0.02, a[1] + (b[1] - a[1]) * f + n[1] * 0.02]; balk([q[0], q[1], za + 0.02], [q[0], q[1], zb - 0.02], dRib, kl); }
        continue;
      }
      for (let k = 1; k < nr; k++) { const f = k / nr; const q = [a[0] + (b[0] - a[0]) * f + n[0] * 0.005, a[1] + (b[1] - a[1]) * f + n[1] * 0.005]; balk([q[0], q[1], za], [q[0], q[1], zb], [st.naadAf < 0.5 ? 0.035 : 0.02, st.naadAf < 0.5 ? 0.02 : 0.012], st.naad, { mat: 'mat' }); }
    }
    if (st.zee) {
      // Hoekstukken (corner castings) en de deuren aan de kopse kant: middennaad en vier verzinkte sluitstangen met hendels.
      for (const [x, y] of [[x0 + h, y0 + h], [x1 - h, y0 + h], [x1 - h, y1 - h], [x0 + h, y1 - h]]) for (const zz of [z0 + 0.09, z1 - 0.09]) prims.push({ k: 'doos', p: mp([x, y, zz]), s: [0.19, 0.19, 0.18], kl: '#2B2F33' });
      const langX = x1 - x0 >= y1 - y0; const dz = langX ? 'R' : 'A';
      if (!open.has(dz) && !glasZ.has(dz)) {
        const [a0, b0, n] = W[dz]; const Wd = Math.hypot(b0[0] - a0[0], b0[1] - a0[1]); const u = [(b0[0] - a0[0]) / Wd, (b0[1] - a0[1]) / Wd];
        const Pt = (f, uit) => [a0[0] + u[0] * Wd * f + n[0] * uit, a0[1] + u[1] * Wd * f + n[1] * uit];
        const dS = langX ? [0.035, 0.035] : [0.035, 0.035];
        const m = Pt(0.5, 0.05); balk([m[0], m[1], za], [m[0], m[1], zb], langX ? [0.05, 0.03] : [0.03, 0.05], '#1F2226');
        for (const f of [0.14, 0.34, 0.66, 0.86]) {
          const q = Pt(f, 0.08); balk([q[0], q[1], za + 0.04], [q[0], q[1], zb - 0.04], dS, '#C9CDD2');
          const hz = za + 0.95; const q2 = Pt(f + (f < 0.5 ? 0.06 : -0.06), 0.1); balk([q[0], q[1], hz], [q2[0], q2[1], hz], [0.03, 0.03], '#C9CDD2');
        }
      }
    }
    // Deuren en ramen (vast per unit, zoals de leverancier ze levert).
    if (g.T) for (const o of g.it?.velden?.gevel || g.el?.eigenschappen?.gevel || []) {
      const { a, e, n } = gevelLijn(o, g.Lu, g.Bu); const [onder, hoog] = gevelHoogte(o);
      const zo = za + (['raam', 'klep'].includes(o.soort) ? onder - VLOER : 0); const zt = Math.min(zb - 0.02, zo + hoog);
      const Q = (q, d) => g.T([q[0] + n[0] * d, q[1] + n[1] * d]);
      const lang = [e[0] - a[0], e[1] - a[1]]; const ll = Math.hypot(...lang) || 1; const u = [lang[0] / ll, lang[1] / ll];
      const L2 = (f, d) => Q([a[0] + u[0] * f, a[1] + u[1] * f], d);
      const K = 0.06; // kaderbreedte
      if (o.soort === 'open') {
        // Open zijde: de vouwdeuren staan opengeklapt tegen de kopse kanten (twee panelen per kant).
        const zt2 = zb - 0.06;
        for (const f of [0, ll]) {
          const d0 = Q([a[0] + u[0] * f, a[1] + u[1] * f], 0.02); const d1 = Q([a[0] + u[0] * f, a[1] + u[1] * f], Math.min(1.4, ll / 4));
          vlak([[d0[0], d0[1], zo], [d1[0], d1[1], zo], [d1[0], d1[1], zt2], [d0[0], d0[1], zt2]], '#9CA3AF', 1, data);
        }
      } else if (o.soort === 'neerklap') {
        // Neergeklapte wand: een vloer (terras of podium) op vloerhoogte voor de opening, met kettingen naar de bovenrand.
        const diep = Number(o.diep) > 0 ? Number(o.diep) : 2.3; const zv = za + 0.02;
        const v0 = L2(0, 0.02); const v1 = L2(ll, 0.02); const w1 = L2(ll, diep); const w0 = L2(0, diep);
        vlak([[v0[0], v0[1], zv], [v1[0], v1[1], zv], [w1[0], w1[1], zv], [w0[0], w0[1], zv]], '#B08968', 1, data);
        balk([w0[0], w0[1], zv], [w1[0], w1[1], zv], [0.06, 0.12], '#6B7280');
        for (const f of [0.05, ll - 0.05]) { const k0 = L2(f, diep - 0.05); const k1 = L2(f, 0.02); balk([k0[0], k0[1], zv], [k1[0], k1[1], zb], [0.02, 0.02], '#374151'); }
        for (const f of [0.3, ll / 2, ll - 0.3]) { const q = L2(f, diep - 0.15); balk([q[0], q[1], z0], [q[0], q[1], zv], [0.08, 0.08], '#6B7280'); } // steunpoten
      } else if (o.soort === 'glas') {
        // Glazen wand: van vloer tot plafond, dunne zwarte profielen om de ± 1,5 m.
        const g0 = L2(0, 0.0); const g1 = L2(ll, 0.0); const zt2 = zb - 0.06;
        vlak([[g0[0], g0[1], zo], [g1[0], g1[1], zo], [g1[0], g1[1], zt2], [g0[0], g0[1], zt2]], '#8FB3CC', 0.35, data);
        const nr = Math.max(1, Math.round(ll / 1.5));
        for (let k = 0; k <= nr; k++) { const q = L2((ll * k) / nr, 0.02); balk([q[0], q[1], zo], [q[0], q[1], zt2], [0.05, 0.05], '#1F2937', { mat: 'mat' }); }
        const k0 = L2(0, 0.02); const k1 = L2(ll, 0.02);
        balk([k0[0], k0[1], zo + 0.02], [k1[0], k1[1], zo + 0.02], [0.05, 0.05], '#1F2937', { mat: 'mat' }); balk([k0[0], k0[1], zt2], [k1[0], k1[1], zt2], [0.05, 0.05], '#1F2937', { mat: 'mat' });
      } else if (o.soort === 'klep') {
        // Barklep: open luik met toog; de klep staat open als luifel (± 1 m naar buiten, licht omhoog).
        const g0 = L2(0, -0.01); const g1 = L2(ll, -0.01);
        vlak([[g0[0], g0[1], zo], [g1[0], g1[1], zo], [g1[0], g1[1], zt], [g0[0], g0[1], zt]], '#3B3027', 1, data);
        const t0 = L2(0, 0.15); const t1 = L2(ll, 0.15); balk([t0[0], t0[1], zo - 0.02], [t1[0], t1[1], zo - 0.02], [0.3, 0.05], '#B07A4A', { mat: 'hout' }); // toog
        const a0 = L2(-0.05, 0.02); const a1 = L2(ll + 0.05, 0.02); const b0 = L2(-0.05, 1.05); const b1 = L2(ll + 0.05, 1.05);
        vlak([[a0[0], a0[1], zt + 0.05], [a1[0], a1[1], zt + 0.05], [b1[0], b1[1], zt + 0.35], [b0[0], b0[1], zt + 0.35]], '#E7E5E4', 1, data); // klep als luifel
        for (const f of [0.1, ll - 0.1]) { const s0 = L2(f, 0.02); const s1 = L2(f, 0.95); balk([s0[0], s0[1], zo + 0.1], [s1[0], s1[1], zt + 0.32], [0.025, 0.025], '#2B2F33'); } // stangen
      } else if (o.soort === 'raam') {
        // PVC-raam: wit kader, glas, middenstijl en een rolluikkast erboven.
        const g0 = L2(0, 0.0); const g1 = L2(ll, 0.0);
        vlak([[g0[0], g0[1], zo], [g1[0], g1[1], zo], [g1[0], g1[1], zt], [g0[0], g0[1], zt]], '#7F97A8', 0.9, data);
        const k0 = L2(0, 0.025); const k1 = L2(ll, 0.025); const m = L2(ll / 2, 0.025);
        balk([k0[0], k0[1], zo], [k0[0], k0[1], zt], [K, 0.05], WIT, { mat: 'mat' }); balk([k1[0], k1[1], zo], [k1[0], k1[1], zt], [K, 0.05], WIT, { mat: 'mat' }); balk([m[0], m[1], zo], [m[0], m[1], zt], [0.05, 0.05], WIT, { mat: 'mat' });
        balk([k0[0], k0[1], zo], [k1[0], k1[1], zo], [0.05, K], WIT, { mat: 'mat' }); balk([k0[0], k0[1], zt], [k1[0], k1[1], zt], [0.05, K], WIT, { mat: 'mat' });
        const r0 = L2(-0.04, 0.07); const r1 = L2(ll + 0.04, 0.07); balk([r0[0], r0[1], zt + 0.1], [r1[0], r1[1], zt + 0.1], [0.14, 0.18], '#9CA1A6', { mat: 'mat' });
        balk([L2(-0.03, 0.06)[0], L2(-0.03, 0.06)[1], zo - 0.02], [L2(ll + 0.03, 0.06)[0], L2(ll + 0.03, 0.06)[1], zo - 0.02], [0.1, 0.03], '#B9BDC1'); // vensterbank
      } else {
        // Stalen deur in een kader, met klink; dubbele deur met een middenstijl.
        const d0 = L2(0, 0.0); const d1 = L2(ll, 0.0);
        vlak([[d0[0], d0[1], zo], [d1[0], d1[1], zo], [d1[0], d1[1], zt], [d0[0], d0[1], zt]], '#D5D7D8', 1, data);
        const k0 = L2(0, 0.025); const k1 = L2(ll, 0.025);
        balk([k0[0], k0[1], zo], [k0[0], k0[1], zt + K], [K, 0.05], KADER2); balk([k1[0], k1[1], zo], [k1[0], k1[1], zt + K], [K, 0.05], KADER2); balk([k0[0], k0[1], zt + K / 2], [k1[0], k1[1], zt + K / 2], [0.05, K], KADER2);
        const vl = o.soort === 'deur2' ? [ll / 2 - 0.12, ll / 2 + 0.12] : [ll - 0.12];
        if (o.soort === 'deur2') { const m = L2(ll / 2, 0.02); balk([m[0], m[1], zo], [m[0], m[1], zt], [0.03, 0.03], '#9EA3A7'); }
        for (const f of vl) { const h0 = L2(f - 0.06, 0.06); const h1 = L2(f + 0.06, 0.06); balk([h0[0], h0[1], zo + 1.05], [h1[0], h1[1], zo + 1.05], [0.025, 0.025], '#2B2F33'); }
      }
    }
  }
  // Dakterras: vloerplaat en een balustrade (spijlen om de 12 cm) langs de vrije dakranden: open waar een unit op het dak staat
  // (bv. een glascontainer op de helft van een 40 ft) en waar het bordes van een trap aansluit. Alles in het eigen kader van de unit.
  for (const g of groep) {
    if (g.trap || g.auto || !g.it?.velden?.dakterras || (opties.weg && g.it.id === opties.weg)) continue;
    const { T, terug, Lu, Bu } = unitLokaal(g); naar = ([x, y, z]) => { const q = T([x, y]); return [q[0], q[1], z]; };
    const zt = (g.z0 || 0) + g.H; const RAIL = '#1F2328'; const HB = 1.1;
    vlak([[0.05, 0.05, zt + 0.03], [Lu - 0.05, 0.05, zt + 0.03], [Lu - 0.05, Bu - 0.05, zt + 0.03], [0.05, Bu - 0.05, zt + 0.03]], '#55595E', 1, { unit: g.it.id, sleep: true, boven: true });
    // Wat de balustrade onderbreekt, als veelhoeken in het eigen kader.
    const hoeken = (r) => [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]];
    const blok = [
      ...groep.filter((o) => o.v === g.v + 1 && !o.trap && !o.auto && o.hk).map((o) => o.hk.map(terug)),
      ...groep.filter((t) => t.trap && t.v === g.v).map((t) => {
        if (t.vrij && t.T) return [[t.Lu - 1.5, -0.3], [t.Lu, -0.3], [t.Lu, t.Bu + 0.3], [t.Lu - 1.5, t.Bu + 0.3]].map(t.T).map(terug);
        const langY = t.y1 - t.y0 > t.x1 - t.x0; const terugT = langY ? t.rot === 90 : t.rot === 180; const d = 1.5;
        const r = langY ? { x0: t.x0 - 0.3, x1: t.x1 + 0.3, y0: terugT ? t.y0 : t.y1 - d, y1: terugT ? t.y0 + d : t.y1 } : { y0: t.y0 - 0.3, y1: t.y1 + 0.3, x0: terugT ? t.x0 : t.x1 - d, x1: terugT ? t.x0 + d : t.x1 };
        return hoeken(r).map(terug);
      }),
    ];
    const i = 0.04; const cx = Lu / 2; const cy = Bu / 2;
    const randen = [[[i, i], [Lu - i, i]], [[Lu - i, i], [Lu - i, Bu - i]], [[Lu - i, Bu - i], [i, Bu - i]], [[i, Bu - i], [i, i]]];
    for (const [a, b] of randen) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]); const ux = (b[0] - a[0]) / len; const uy = (b[1] - a[1]) / len;
      // Per 5 cm: vrij of geblokkeerd (punt iets naar binnen getest, zodat een unit tegen de rand meetelt).
      const stap = 0.05; const n = Math.max(1, Math.round(len / stap)); const vrijP = [];
      for (let k = 0; k <= n; k++) { const t = (len * k) / n; const p = [a[0] + ux * t, a[1] + uy * t]; const q = [p[0] + Math.sign(cx - p[0]) * 0.12 * Math.abs(uy), p[1] + Math.sign(cy - p[1]) * 0.12 * Math.abs(ux)]; vrijP.push(!blok.some((pg) => binnen(q, pg))); }
      const stukken = []; let s0 = null;
      for (let k = 0; k <= n; k++) { const t = (len * k) / n; if (vrijP[k] && s0 == null) s0 = t; if ((!vrijP[k] || k === n) && s0 != null) { const t1 = vrijP[k] ? t : t - len / n; if (t1 - s0 > 0.1) stukken.push([s0, t1]); s0 = null; } }
      const pt = (t, z) => [a[0] + ux * t, a[1] + uy * t, z];
      for (const [t0, t1] of stukken) {
        balk(pt(t0, zt + HB), pt(t1, zt + HB), [0.05, 0.04], RAIL); balk(pt(t0, zt + 0.12), pt(t1, zt + 0.12), [0.04, 0.03], RAIL);
        const np = Math.max(1, Math.round((t1 - t0) / 1.5));
        for (let k = 0; k <= np; k++) { const t = t0 + ((t1 - t0) * k) / np; balk(pt(t, zt), pt(t, zt + HB), [0.05, 0.05], RAIL); }
        const m = Math.floor((t1 - t0) / 0.12);
        for (let k = 1; k < m; k++) { const t = t0 + ((t1 - t0) * k) / m; balk(pt(t, zt + 0.12), pt(t, zt + HB), [0.018, 0.018], RAIL); }
      }
    }
  }
  naar = null;
  return prims;
}

// Wagen: gladde carrosserie uit doorsneden (silhouet per model), ruiten, zwevend dak, lichtbalken, wielen met velgen.
// Sleutelprofielen: [plaats langs de lengte (0 = achter), onderkant, gordellijn, dak, breedte (deel van de halve breedte)] in m voor een wagen van 1,66 m hoog.
const AUTO_SILHOUET = {
  // SUV (Leapmotor C10): bijna rechte achterklep, lange vlakke daklijn, steile voorruit, korte vlakke motorkap, stompe neus.
  suv: [[0, 0.45, 0.8, 0.8, 0.86], [0.015, 0.36, 0.97, 0.97, 0.94], [0.04, 0.32, 1.05, 1.2, 0.98], [0.08, 0.3, 1.05, 1.56, 0.99], [0.13, 0.29, 1.05, 1.65, 1], [0.3, 0.28, 1.05, 1.68, 1],
    [0.6, 0.28, 1.05, 1.67, 1], [0.68, 0.29, 1.05, 1.58, 1], [0.78, 0.3, 1.05, 1.05, 1], [0.87, 0.31, 0.99, 1.05, 1], [0.95, 0.33, 0.95, 0.96, 0.98], [0.985, 0.38, 0.86, 0.86, 0.93], [1, 0.44, 0.74, 0.74, 0.86]],
  stad: [[0, 0.4, 0.66, 0.66, 0.84], [0.02, 0.34, 0.88, 0.9, 0.94], [0.06, 0.3, 0.92, 1.42, 0.99], [0.12, 0.28, 0.93, 1.62, 1], [0.5, 0.27, 0.95, 1.65, 1],
    [0.62, 0.28, 0.96, 1.56, 1], [0.76, 0.3, 0.98, 1.06, 1], [0.86, 0.31, 0.93, 0.96, 0.98], [0.95, 0.34, 0.84, 0.86, 0.94], [0.985, 0.38, 0.72, 0.72, 0.88], [1, 0.42, 0.6, 0.6, 0.8]],
};
const KLEUR_AUTO = { T03: '#D9DEE3', B10: '#A7B6C2', C10: '#E4E6E8' };
function autoPrims(g, { net, data, aan }) {
  const { x0, y0, x1, y1 } = g; const z0 = g.z0 || 0;
  const langX = x1 - x0 >= y1 - y0; const L = langX ? x1 - x0 : y1 - y0; const B = langX ? y1 - y0 : x1 - x0;
  const sz = Math.max(1.2, Number(g.H) || 1.66) / 1.66; const hb = B / 2;
  const P = (u, w, z) => (langX ? [x0 + u, y0 + hb + w, z0 + z] : [x0 + hb + w, y0 + u, z0 + z]); // u langs (voorkant = +), w vanaf de as
  const variant = String(g.el?.eigenschappen?.variant || g.el?.naam || '');
  const LAK = aan ? '#93C5FD' : g.it?.velden?.branding?.kleur || g.el?.eigenschappen?.kleur_3d || KLEUR_AUTO[(variant.match(/[A-Z]\d{2}/) || [])[0]] || '#C8CDD2';
  const sleutels = /T03/.test(variant) || L < 4 ? AUTO_SILHOUET.stad : AUTO_SILHOUET.suv;
  // Stations: dichter bij de uiteinden; waarden lineair tussen de sleutels en daarna twee keer uitgevlakt.
  const N = 34; const fs = Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((Math.PI * i) / (N - 1)));
  const tussen = (f) => { let k = 0; while (k < sleutels.length - 2 && sleutels[k + 1][0] < f) k++; const a = sleutels[k]; const b = sleutels[k + 1]; const t = Math.max(0, Math.min(1, (f - a[0]) / (b[0] - a[0] || 1))); return a.map((v, n) => v + (b[n] - v) * t); };
  let rij = fs.map(tussen);
  for (let pas = 0; pas < 2; pas++) rij = rij.map((r, i) => (i === 0 || i === N - 1 ? r : r.map((v, n) => (n === 0 ? v : (rij[i - 1][n] + 2 * v + rij[i + 1][n]) / 4))));
  // Ring per station (halve doorsnede van onder naar de as bovenaan); index 0–4 koetswerk, 4–6 ruit, 6–9 dak.
  const ringen = rij.map(([f, lo, belt, top0, br]) => {
    const hw = hb * br; const top = Math.max(top0, belt + 0.04); const kas = Math.max(0, Math.min(1, (top - belt - 0.06) / 0.4));
    const hr = hw * (0.97 - 0.2 * kas); const H = (z) => z * sz;
    return { u: f * L, kas, top: H(top), r: [[hw * 0.8, H(lo)], [hw * 0.97, H(lo + 0.05)], [hw, H(lo + 0.3 * (belt - lo))], [hw * 0.995, H(lo + 0.72 * (belt - lo))], [hw * 0.965, H(belt)],
      [hw * (0.955 - 0.03 * kas), H(belt + 0.02)], [hr, H(top - 0.05 * kas - 0.01)], [hr * 0.93, H(top - 0.015)], [hr * 0.7, H(top)], [0, H(top + 0.012)]] };
  });
  const M = ringen[0].r.length;
  // Strook van ringpunt a tot b als gladde mesh (beide kanten), met materiaal per segment.
  const strook = (a, b, kies) => {
    const groepen = new Map();
    for (let i = 0; i < N - 1; i++) {
      const [soort, kl] = kies(ringen[i], ringen[i + 1]); const key = `${soort}|${kl}`;
      if (!groepen.has(key)) groepen.set(key, { soort, kl, pos: [], idx: [] });
      const G = groepen.get(key);
      for (const s of [-1, 1]) {
        const basis = G.pos.length;
        for (const R of [ringen[i], ringen[i + 1]]) for (let k = a; k <= b; k++) G.pos.push(P(R.u, s * R.r[k][0], R.r[k][1]));
        const n = b - a + 1;
        // Gespiegelde kant: omgekeerde draairichting, zodat beide flanken naar buiten wijzen (anders valt één kant weg in de AO- en schaduwpas).
        for (let k = 0; k < n - 1; k++) { const A = basis + k; const B2 = basis + n + k; const C = basis + n + k + 1; const D = basis + k + 1; if (s < 0) G.idx.push(A, B2, C, A, C, D); else G.idx.push(A, C, B2, A, D, C); }
      }
    }
    for (const G of groepen.values()) net(G.pos, G.idx, G.kl, G.soort, data);
  };
  strook(0, 1, () => ['kunststof', '#1F2329']); // dorpel en onderbumper
  strook(1, 4, () => ['lak', LAK]);
  strook(4, 6, (r1, r2) => (r1.kas + r2.kas > 0.9 ? ['glas', '#0E1520'] : ['lak', LAK]));
  // Dak: motorkap en koffer in lak, de overgangen (voor- en achterruit) in glas, het dak zelf in lak of de dakkleur.
  const DAK = g.el?.eigenschappen?.kleur_dak || LAK;
  strook(6, M - 1, (r1, r2) => {
    if (r1.kas <= 0.06 && r2.kas <= 0.06) return ['lak', LAK];
    if (r1.kas >= 0.95 && r2.kas >= 0.95) return DAK === LAK ? ['lak', LAK] : ['kunststof', DAK];
    return ['glas', '#0E1520'];
  });
  // Neus en kont dicht (waaier).
  for (const R of [ringen[0], ringen[N - 1]]) {
    const pos = [P(R.u, 0, (R.r[0][1] + R.r[4][1]) / 2)]; const idx = [];
    const rand = [...R.r.map(([w, z]) => [w, z]), ...[...R.r].reverse().map(([w, z]) => [-w, z])];
    for (const [w, z] of rand) pos.push(P(R.u, w, z));
    for (let k = 1; k < rand.length; k++) idx.push(0, k, k + 1 < pos.length ? k + 1 : 1);
    net(pos, idx, LAK, 'lak', data);
  }
  // Lichtbalken op neus en kont (vooraan wit over de hele breedte, achteraan rood) en een donkere onderste grille.
  const kopBalk = (R, du, z, h, kl, soort, inz) => { const w = R.r[2][0] * 0.82 - inz; const u = R.u + du; net([P(u, -w, z), P(u, w, z), P(u, w, z + h), P(u, -w, z + h)], [0, 1, 2, 0, 2, 3], kl, soort); };
  const neus = ringen[N - 1]; const kont = ringen[0]; const zn = (q, t) => q.r[0][1] + (q.r[4][1] - q.r[0][1]) * t;
  kopBalk(neus, 0.004, zn(neus, 0.72), 0.03, '#F8FAFC', 'licht', 0.04);
  kopBalk(neus, 0.004, zn(neus, 0.08), zn(neus, 0.38) - zn(neus, 0.08), '#111317', 'kunststof', 0.12);
  kopBalk(kont, -0.004, zn(kont, 0.7), 0.045, '#DC2626', 'licht', 0.02);
  // Spiegels.
  const spiegel = (s) => { const u = 0.74 * L; const w0 = s * (hb * 0.96); const w1 = s * (hb + 0.16); const z = 1.03 * sz;
    const pos = [P(u, w0, z), P(u, w1, z + 0.02), P(u, w1, z + 0.12), P(u, w0, z + 0.1), P(u - 0.12, w0, z + 0.02), P(u - 0.1, w1, z + 0.04), P(u - 0.1, w1, z + 0.11), P(u - 0.12, w0, z + 0.09)];
    net(pos, [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 3, 2, 6, 3, 6, 7, 1, 5, 6, 1, 6, 2], LAK, 'lak'); };
  spiegel(-1); spiegel(1);
  // Kleine doos (als mesh) voor details: dakrails, deurnaden, handgrepen, zwarte dorpelbekleding.
  const blok = (u0, u1, w0, w1, z0b, z1b, kl, soort = 'kunststof') => { const c = [[u0, w0, z0b], [u1, w0, z0b], [u1, w1, z0b], [u0, w1, z0b], [u0, w0, z1b], [u1, w0, z1b], [u1, w1, z1b], [u0, w1, z1b]].map(([u, w, z]) => P(u, w, z));
    net(c, [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7], kl, soort, data); };
  if (sleutels === AUTO_SILHOUET.suv) {
    const zt = 1.68 * sz; // dakrails, laag en zwart
    for (const s of [-1, 1]) blok(0.2 * L, 0.58 * L, s * hb * 0.64, s * hb * 0.69, zt - 0.03, zt + 0.012, '#15181C');
  }
  const zBelt = (sleutels === AUTO_SILHOUET.suv ? 1.05 : 0.95) * sz;
  for (const s of [-1, 1]) {
    const w = s * (hb + 0.003);
    // Deurnaden (voor- en achterdeur) en verzonken handgrepen.
    for (const f of [0.38, 0.6, 0.79]) blok(f * L - 0.006, f * L + 0.006, w, w + s * 0.002, 0.42 * sz, zBelt - 0.03, '#2A2E33');
    for (const f of [0.45, 0.67]) blok(f * L, f * L + 0.2, w, w + s * 0.006, zBelt - 0.1, zBelt - 0.075, '#3A3F45');
    // Zwarte dorpelbekleding tussen de wielen.
    blok(0.25 * L, 0.72 * L, w, w + s * 0.01, 0.3 * sz, 0.4 * sz, '#16191D');
  }
  // Doorlopende achterlichtbalk.
  { const R = ringen[1]; const w = R.r[3][0] * 0.9; const z = 0.98 * sz; net([P(R.u - 0.01, -w, z), P(R.u - 0.01, w, z), P(R.u - 0.01, w, z + 0.04), P(R.u - 0.01, -w, z + 0.04)], [0, 1, 2, 0, 2, 3], '#DC2626', 'licht'); }
  // Wielen: band (gladde torus-doorsnede), velg met vijf spaken, naaf; zwarte wielkastrand op de flank.
  const R0 = (/T03/.test(variant) ? 0.3 : 0.355) * sz; const S = 28; const bw = 0.23;
  for (const f of [0.17, 0.8]) {
    const u = f * L;
    for (const s of [-1, 1]) {
      const wo = s * (hb + 0.012); const wi = s * (hb - bw);
      const rond = (r, w, a) => P(u + r * Math.cos(a), w, R0 + r * Math.sin(a));
      // Wielkast: donkere schijf achter het wiel en een kunststof rand erboven.
      { const pos = [P(u, s * (hb + 0.004), R0)]; const idx = []; for (let k = 0; k <= S / 2; k++) pos.push(rond(R0 + 0.04, s * (hb + 0.004), (Math.PI * k) / (S / 2))); for (let k = 1; k < pos.length - 1; k++) idx.push(0, k, k + 1); net(pos, idx, '#0B0D10', 'kunststof'); }
      { const pos = []; const idx = []; const n = 16; for (let k = 0; k <= n; k++) { const a = -0.15 + ((Math.PI + 0.3) * k) / n; pos.push(rond(R0 + 0.04, s * (hb + 0.006), a), rond(R0 + 0.11, s * (hb + 0.006), a)); }
        for (let k = 0; k < n; k++) idx.push(2 * k, 2 * k + 2, 2 * k + 3, 2 * k, 2 * k + 3, 2 * k + 1); net(pos, idx, '#1A1D21', 'kunststof'); }
      // Band: doorsnede (straal, breedte) rond.
      const prof = [[0.66, wi], [0.9, wi], [0.98, wi + s * 0.02], [1, wi + s * 0.07], [1, wo - s * 0.07], [0.98, wo - s * 0.02], [0.9, wo], [0.66, wo]];
      { const pos = []; const idx = []; for (let k = 0; k <= S; k++) for (const [r, w] of prof) pos.push(rond(R0 * r, w, (2 * Math.PI * k) / S));
        const n = prof.length; for (let k = 0; k < S; k++) for (let j = 0; j < n - 1; j++) { const a = k * n + j; idx.push(a, a + n, a + n + 1, a, a + n + 1, a + 1); } net(pos, idx, '#202326', 'rubber'); }
      // Velg: komvormige schijf met vijf spaken en een naaf.
      { const wv = s * (hb + 0.0); const pos = [P(u, s * (hb - 0.03), R0)]; const idx = []; for (let k = 0; k <= S; k++) pos.push(rond(R0 * 0.66, wv, (2 * Math.PI * k) / S)); for (let k = 1; k <= S; k++) idx.push(0, k, k + 1); net(pos, idx, '#2B2F35', 'velg'); }
      { const pos = []; const idx = []; const wv = s * (hb + 0.006);
        for (let k = 0; k < 5; k++) { const a = (2 * Math.PI * k) / 5 + (f > 0.5 ? 0.3 : 0); const b = 0.16; const q = pos.length;
          pos.push(rond(R0 * 0.14, wv, a - b * 1.4), rond(R0 * 0.14, wv, a + b * 1.4), rond(R0 * 0.64, wv, a + b * 0.5), rond(R0 * 0.64, wv, a - b * 0.5)); idx.push(q, q + 1, q + 2, q, q + 2, q + 3); }
        net(pos, idx, '#C7CCD1', 'velg'); }
      { const pos = [P(u, s * (hb + 0.01), R0)]; const idx = []; for (let k = 0; k <= 12; k++) pos.push(rond(R0 * 0.15, s * (hb + 0.008), (2 * Math.PI * k) / 12)); for (let k = 1; k <= 12; k++) idx.push(0, k, k + 1); net(pos, idx, '#9AA0A6', 'velg'); }
    }
  }
}

// Buitentrap met bordes (gegalvaniseerd): trap langs x van x0 tot het bordes, bordes van 1,4 m tegen x1.
function trapPrims(g, { vlak, balk, GALVA, ROOSTER, data, groep = [], tegenFn = null, kopTegen = false }) {
  const { x0, y0, x1, y1 } = g;
  // De kant tegen de units krijgt geen leuning.
  const tegen = tegenFn || ((y, k) => groep.some((o) => !o.trap && Math.abs((k ? o.y0 : o.y1) - y) < 0.12 && Math.min(o.x1, x1) - Math.max(o.x0, x0) > 0.3)); const z0 = g.z0 || 0; const H = Math.max(1, g.H || 3.2); const ztop = z0 + H;
  const bord = Math.min(1.4, (x1 - x0) * 0.3); const xs = x1 - bord; const yw = 0.06;
  const n = Math.max(8, Math.round(H / 0.18)); const run = xs - x0; const tr = run / n; const rise = H / n;
  // Twee trapbomen (U-profiel) van de grond tot het bordes.
  for (const y of [y0 + yw, y1 - yw]) balk([x0, y, z0 + 0.1], [xs, y, ztop - 0.1], [0.06, 0.2], GALVA);
  // Treden: roosters met een donkere voorrand.
  for (let k = 1; k < n; k++) {
    const x = x0 + tr * (k - 0.5); const z = z0 + rise * k;
    balk([x, y0 + 0.12, z], [x, y1 - 0.12, z], [Math.min(0.26, tr * 1.05), 0.035], ROOSTER, { data });
    balk([x + tr / 2 - 0.01, y0 + 0.12, z + 0.005], [x + tr / 2 - 0.01, y1 - 0.12, z + 0.005], [0.02, 0.035], '#5E6368');
  }
  // Bordes: rooster op een frame, vier poten met kruisverbanden.
  vlak([[xs, y0, ztop], [x1, y0, ztop], [x1, y1, ztop], [xs, y1, ztop]], ROOSTER, 1, data);
  for (const [a, b] of [[[xs, y0 + 0.04], [x1, y0 + 0.04]], [[xs, y1 - 0.04], [x1, y1 - 0.04]], [[xs + 0.04, y0], [xs + 0.04, y1]], [[x1 - 0.04, y0], [x1 - 0.04, y1]]]) balk([a[0], a[1], ztop - 0.07], [b[0], b[1], ztop - 0.07], [0.06, 0.14], GALVA);
  const poten = [[xs + 0.05, y0 + 0.05], [x1 - 0.05, y0 + 0.05], [x1 - 0.05, y1 - 0.05], [xs + 0.05, y1 - 0.05]];
  for (const [x, y] of poten) { balk([x, y, z0], [x, y, ztop - 0.14], [0.08, 0.08], GALVA); balk([x, y, z0 + 0.005], [x, y, z0 + 0.015], [0.25, 0.25], GALVA); }
  for (const [p1, p2] of [[poten[0], poten[1]], [poten[3], poten[2]], [poten[1], poten[2]]]) { balk([p1[0], p1[1], z0 + 0.3], [p2[0], p2[1], ztop - 0.3], [0.04, 0.04], GALVA); balk([p2[0], p2[1], z0 + 0.3], [p1[0], p1[1], ztop - 0.3], [0.04, 0.04], GALVA); }
  // Leuningen: palen, handregel op 1,1 m en een tussenregel, ook langs het bordes (niet aan de kant van de unit).
  const LH = 1.1;
  for (const y of [...(tegen(y0, false) ? [] : [y0 + 0.03]), ...(tegen(y1, true) ? [] : [y1 - 0.03])]) {
    const nP = Math.max(2, Math.round(run / 1.2));
    for (let k = 0; k <= nP; k++) { const f = k / nP; const x = x0 + 0.15 + (xs - x0 - 0.15) * f; const z = z0 + H * ((x - x0) / run); balk([x, y, z], [x, y, z + LH], [0.04, 0.04], GALVA); }
    balk([x0 + 0.15, y, z0 + (H * 0.15) / run + LH], [xs, y, ztop + LH], [0.045, 0.045], GALVA);
    balk([x0 + 0.15, y, z0 + (H * 0.15) / run + LH * 0.5], [xs, y, ztop + LH * 0.5], [0.03, 0.03], GALVA);
    balk([xs, y, ztop + LH], [x1, y, ztop + LH], [0.045, 0.045], GALVA); balk([xs, y, ztop + LH * 0.5], [x1, y, ztop + LH * 0.5], [0.03, 0.03], GALVA);
    balk([x1 - 0.03, y, ztop], [x1 - 0.03, y, ztop + LH], [0.04, 0.04], GALVA);
    balk([xs, y, ztop + 0.05], [x1, y, ztop + 0.05], [0.01, 0.1], GALVA); // schopplint
  }
  // Kop van het bordes: ook een leuning, tenzij daar een unit tegen staat (dan is dat de doorgang).
  if (!kopTegen) {
    const x = x1 - 0.03; const ya = y0 + 0.03; const yb = y1 - 0.03;
    for (const yy of [ya, (ya + yb) / 2, yb]) balk([x, yy, ztop], [x, yy, ztop + LH], [0.04, 0.04], GALVA);
    balk([x, ya, ztop + LH], [x, yb, ztop + LH], [0.045, 0.045], GALVA); balk([x, ya, ztop + LH * 0.5], [x, yb, ztop + LH * 0.5], [0.03, 0.03], GALVA);
    balk([x, ya, ztop + 0.05], [x, yb, ztop + 0.05], [0.01, 0.1], GALVA);
  }
}

// Maat van een element in het kader van de groep bij een draaiing van 0/90/180/270°.
export const maatBij = (el, q) => { const b = Number(el?.breedte_m) || 3; const d = Number(el?.diepte_m) || 6; return q % 180 ? [d, b] : [b, d]; };
const overlapt = (a, b, m = 0.05) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > m && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > m;
// Waar komt een unit (of trap) als je ze over de grond sleept: tegen een unit aan (kleeft), op een dak (erop), of vrij.
// grond = [x, y] onder de muis, hit = data onder de muis (een dak = erop). Geeft { x0, y0, x1, y1, L, B, v, z0, H, ok, soort }.
export function plekBijSlepen(groep, el, q, grond, hit, weg = null) {
  // Een trap zoekt zelf zijn plek: langs een zijde van een bovenste unit, met het bordes voor een deur
  // (of aan een hoek), en draait daarbij mee. Draaien tijdens het slepen uit de lijst kan niet: de browser
  // stuurt dan geen toetsen door.
  if (isTrapEl(el) && grond) return plekTrapSlepen(groep, el, grond, weg) || { ...plekBijSlepen1(groep, el, q, grond, hit, weg), q };
  return plekBijSlepen1(groep, el, q, grond, hit, weg);
}
function plekTrapSlepen(groep, el, c, weg) {
  const lang = Math.max(Number(el.breedte_m) || 5.6, Number(el.diepte_m) || 1.4); const kort = Math.min(Number(el.breedte_m) || 5.6, Number(el.diepte_m) || 1.4);
  const bord = Math.min(1.4, lang * 0.3); const H = unitHoogte(el);
  const rest = groep.filter((o) => o.it.id !== weg);
  const boven = rest.filter((o) => !o.trap && o.v >= 1); if (!boven.length) return null;
  const vrij = (r) => !rest.some((o) => (o.trap || o.v === 0) && overlapt(o, r, 0.02));
  let best = null;
  for (const u of boven) {
    // Deuren van deze unit, in het kader van de groep, per zijde.
    const gevel = (u.it.velden?.gevel || u.el?.eigenschappen?.gevel || []).filter((o) => /deur/.test(o.soort || ''));
    const deuren = gevel.map((o) => { const { a, e } = gevelLijn(o, u.Lu, u.Bu); const A2 = u.T(a); const E2 = u.T(e); return [(A2[0] + E2[0]) / 2, (A2[1] + E2[1]) / 2]; });
    const zijden = [
      { k: 'V', langs: 'x', vast: u.y0 - kort, van: u.x0, tot: u.x1, raak: (d) => Math.abs(d[1] - u.y0) < 0.2 },
      { k: 'A', langs: 'x', vast: u.y1, van: u.x0, tot: u.x1, raak: (d) => Math.abs(d[1] - u.y1) < 0.2 },
      { k: 'L', langs: 'y', vast: u.x0 - kort, van: u.y0, tot: u.y1, raak: (d) => Math.abs(d[0] - u.x0) < 0.2 },
      { k: 'R', langs: 'y', vast: u.x1, van: u.y0, tot: u.y1, raak: (d) => Math.abs(d[0] - u.x1) < 0.2 },
    ];
    for (const z of zijden) {
      const doelen = deuren.filter(z.raak).map((d) => ({ t: z.langs === 'x' ? d[0] : d[1], deur: true }));
      doelen.push({ t: z.van + bord / 2, deur: false }, { t: z.tot - bord / 2, deur: false });
      for (const dl of doelen) {
        for (const naarPlus of [true, false]) {
          // Bordes rond t; de trap loopt van de andere kant naar het bordes.
          const b1 = naarPlus ? dl.t + bord / 2 : dl.t - bord / 2 + lang; const b0 = b1 - lang;
          const r = z.langs === 'x' ? { x0: b0, x1: b1, y0: z.vast, y1: z.vast + kort } : { x0: z.vast, x1: z.vast + kort, y0: b0, y1: b1 };
          if (!vrij(r)) continue;
          const d = Math.hypot((r.x0 + r.x1) / 2 - c[0], (r.y0 + r.y1) / 2 - c[1]) - (dl.deur ? 1.5 : 0);
          const q = z.langs === 'x' ? (naarPlus ? 0 : 180) : (naarPlus ? 90 : 270);
          if (!best || d < best.d) best = { ...r, d, q, v: 0 };
        }
      }
    }
  }
  if (!best || best.d > lang * 1.2) return null;
  const L = best.x1 - best.x0; const B = best.y1 - best.y0;
  return { x0: best.x0, y0: best.y0, x1: best.x1, y1: best.y1, L, B, v: 0, H, z0: 0, soort: 'tegen', d: best.d, q: best.q, ok: true };
}
function plekBijSlepen1(groep, el, q, grond, hit, weg = null) {
  const [L, B] = maatBij(el, q); const H = unitHoogte(el); const trap = isTrapEl(el);
  const rest = groep.filter((o) => o.it.id !== weg);
  const uit = (x0, y0, v, soort, z0 = 0, d = 0) => {
    const p = { x0, y0, x1: x0 + L, y1: y0 + B, L, B, v, H, soort, d };
    p.z0 = v ? Math.max(...rest.filter((o) => o.v === v - 1 && !o.trap && overlapt(o, p, 0.3)).map((o) => o.z0 + o.H), z0) : trap ? 0 : OPLEG;
    p.ok = !rest.some((o) => o.v === v && overlapt(o, p)) && (!v || rest.some((o) => o.v === v - 1 && !o.trap && overlapt(o, p, 0.3)));
    return p;
  };
  // Op een dak: erop, op dezelfde hoek (of gecentreerd als de maat verschilt).
  const dak = hit?.boven && rest.find((o) => o.it.id === hit.unit);
  if (dak && !trap) {
    const zelfde = Math.abs(dak.x1 - dak.x0 - L) < 0.05 && Math.abs(dak.y1 - dak.y0 - B) < 0.05;
    return uit(zelfde ? dak.x0 : Math.round(((dak.x0 + dak.x1) / 2 - L / 2) * 20) / 20, zelfde ? dak.y0 : Math.round(((dak.y0 + dak.y1) / 2 - B / 2) * 20) / 20, dak.v + 1, 'erop');
  }
  if (!grond) return null;
  const c = grond; let best = null;
  for (const o of rest.filter((x) => !x.trap)) {
    const v = trap ? Math.max(0, o.v) : o.v; if (o.v && !trap) continue; // op de grond: enkel tegen units op de grond
    const opties = [[o.x1, o.y0], [o.x1, o.y1 - B], [o.x0 - L, o.y0], [o.x0 - L, o.y1 - B], [o.x0, o.y1], [o.x1 - L, o.y1], [o.x0, o.y0 - B], [o.x1 - L, o.y0 - B]];
    // Een trap mag ook gecentreerd of op de plek van de muis langs de zijde schuiven.
    if (trap) {
      const xs = Math.min(Math.max(c[0] - L / 2, o.x0 - L + 0.5), o.x1 - 0.5); const ys = Math.min(Math.max(c[1] - B / 2, o.y0 - B + 0.5), o.y1 - 0.5);
      opties.push([Math.round(xs * 20) / 20, o.y1], [Math.round(xs * 20) / 20, o.y0 - B], [o.x1, Math.round(ys * 20) / 20], [o.x0 - L, Math.round(ys * 20) / 20]);
    }
    for (const [x0, y0] of opties) {
      const d = Math.hypot(x0 + L / 2 - c[0], y0 + B / 2 - c[1]);
      if (d < Math.max(L, B) * 0.55 && (!best || d < best.d)) {
        if (trap && rest.some((r) => !r.trap && r.v === 0 && overlapt(r, { x0, y0, x1: x0 + L, y1: y0 + B }))) continue;
        best = { x0, y0, d, v: trap ? 0 : v };
      }
    }
  }
  if (best) return uit(best.x0, best.y0, best.v, 'tegen', 0, best.d);
  return uit(Math.round((c[0] - L / 2) * 10) / 10, Math.round((c[1] - B / 2) * 10) / 10, 0, 'vrij', 0, 999);
}

// ---------- Deuren en ramen vrij plaatsen (per unit, velden.gevel) ----------
export const gevelVan = (g) => g?.it?.velden?.gevel || g?.el?.eigenschappen?.gevel || [];
export const gevelBreedte = (o) => { const S = GEVEL_SOORTEN[o.soort] || GEVEL_SOORTEN.raam; return Number(o.breedte) > 0 ? Number(o.breedte) : S.b; };
// Een punt (unit-lokaal, meter) naar de dichtste wand: { zijde, van } met het midden van de opening onder het punt.
// Per 5 cm, en altijd volledig op de wand (een te brede opening wordt ingekort tot de wand).
export function gevelOpPunt(o, L, B, [x, y]) {
  const af = { V: Math.abs(y), A: Math.abs(B - y), L: Math.abs(x), R: Math.abs(L - x) };
  const zijde = Object.entries(af).sort((p, q) => p[1] - q[1])[0][0];
  const len = gevelZijdeLengte(zijde, L, B); const b = Math.min(gevelBreedte(o), len);
  const langs = zijde === 'V' ? x : zijde === 'A' ? L - x : zijde === 'L' ? B - y : y;
  const van = Math.max(0, Math.min(len - b, Math.round((langs - b / 2) * 20) / 20));
  return { ...o, zijde, van, ...(b < gevelBreedte(o) ? { breedte: b } : {}) };
}
// Overlappen twee openingen op dezelfde wand?
export const gevelBotst = (gevel, i) => { const o = gevel[i]; const a0 = Number(o.van) || 0; const a1 = a0 + gevelBreedte(o); return gevel.some((p, j) => j !== i && p.zijde === o.zijde && Math.min(a1, (Number(p.van) || 0) + gevelBreedte(p)) - Math.max(a0, Number(p.van) || 0) > 0.02); };

// ---------- Trap: zoekt zelf zijn plek ----------
// Een trap staat tegen een zijde van een unit op de verdieping die hij bedient, met het bordes voor een deur,
// tegen een hoek, of waar je hem langs de wand schuift. Geeft de plek het dichtst bij `punt` (kader van de groep):
//   { mid, hoek (radialen, tegen de klok in: de klimrichting), deur, d } of null.
// doelen: [{ ring (4 hoeken in het kader, vanaf de lokale oorsprong), Lu, Bu, T, gevel }]
export function trapPlek(doelen, trapEl, punt, vrij = () => true) {
  const lang = Math.max(Number(trapEl?.breedte_m) || 5.6, Number(trapEl?.diepte_m) || 1.4); const kort = Math.min(Number(trapEl?.breedte_m) || 5.6, Number(trapEl?.diepte_m) || 1.4);
  const bord = Math.min(1.4, lang * 0.3); let best = null;
  for (const u of doelen) {
    const { T, terug } = unitLokaal(u); const hu = Math.atan2(u.ring[1][1] - u.ring[0][1], u.ring[1][0] - u.ring[0][0]);
    const p = terug(punt);
    const deuren = (u.gevel || []).filter((o) => /deur/.test(o.soort || '')).map((o) => { const { a, e } = gevelLijn(o, u.Lu, u.Bu); return { zijde: o.zijde, m: [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2] }; });
    for (const z of ['V', 'A', 'L', 'R']) {
      const langsX = z === 'V' || z === 'A'; const len = langsX ? u.Lu : u.Bu; if (len < bord) continue;
      const tMuis = Math.max(bord / 2, Math.min(len - bord / 2, Math.round((langsX ? p[0] : p[1]) * 20) / 20));
      const doel = [...deuren.filter((d) => d.zijde === z).map((d) => ({ t: Math.max(bord / 2, Math.min(len - bord / 2, langsX ? d.m[0] : d.m[1])), deur: true })), { t: bord / 2 }, { t: len - bord / 2 }, { t: tMuis, vrij: true }];
      for (const dl of doel) for (const plus of [true, false]) {
        // Midden van de trap langs de wand: het bordes ligt rond t, de trap komt van de andere kant.
        const c = plus ? dl.t + bord / 2 - lang / 2 : dl.t - bord / 2 + lang / 2;
        const dw = z === 'V' ? -kort / 2 : z === 'A' ? u.Bu + kort / 2 : z === 'L' ? -kort / 2 : u.Lu + kort / 2;
        const mid = T(langsX ? [c, dw] : [dw, c]);
        const hoek = hu + (langsX ? (plus ? 0 : Math.PI) : (plus ? Math.PI / 2 : -Math.PI / 2));
        if (!vrij(mid, hoek, lang, kort)) continue;
        // Een deur trekt aan (1,5 m), een hoek een beetje (0,4 m): zo klikt de trap vast, maar schuift hij ook vrij.
        const d = Math.hypot(mid[0] - punt[0], mid[1] - punt[1]) - (dl.deur ? 1.5 : dl.vrij ? 0 : 0.4);
        if (!best || d < best.d) best = { mid, hoek, d, deur: !!dl.deur, zijde: z };
      }
    }
  }
  return best && best.d < lang ? best : null;
}

// Het vaste aanspreekpunt van een opstelling op het plan: de unit met een naam, anders de eerste op de grond.
// Zo opent een klik op eender welke unit altijd dezelfde eigenschappen (één geheel).
export function containerHoofd(it, items = [], elementenMap = new Map()) {
  if (!it?.groep_id) return it;
  const leden = items.filter((x) => x.groep_id === it.groep_id);
  if (leden.length < 2 || !leden.every((x) => isContainerDeel(elementenMap.get(x.element_id)))) return it;
  const units = leden.filter((x) => isUnitEl(elementenMap.get(x.element_id))); if (!units.length) return it;
  const rang = (x) => [x.naam ? 0 : 1, Number(x.velden?.verdieping) || 0, String(x.created_at || ''), String(x.id)];
  return [...units].sort((a, b) => { const p = rang(a); const q = rang(b); for (let k = 0; k < 4; k++) { if (p[k] < q[k]) return -1; if (p[k] > q[k]) return 1; } return 0; })[0];
}
