// Opstelling van een rij voertuigen ("Naast elkaar" bij een voertuig).
//   achter  langs parkeren: kop aan staart, zoals een gewone rij (standaard)
//   haaks   naast elkaar, haaks op de rij (90°)
//   schuin  visgraad: schuin onder een hoek (30, 45, 60, 75°), naar de ene of de andere kant
// Het item is een rechthoek rond de hele rij (breedte = lengte van de rij, diepte = diepte van de rij,
// gedraaid met p.rot). Elk voertuig heeft zijn eigen plaats (x, y) en draaiing binnen die rechthoek.
// Maten van één voertuig: stuk_l (lengte, langs zijn eigen x) en stuk_w (breedte).

export const PARKEERWIJZEN = [['achter', 'Achter elkaar'], ['haaks', 'Haaks'], ['schuin', 'Schuin']];
export const HOEKEN = [30, 45, 60, 75];

export const isVoertuig = (el) => {
  const tags = el?.eigenschappen?.tags || [];
  return el?.tekenwijze === 'schaal' && !el?.eigenschappen?.module && (tags.includes('voertuig') || el?.categorie === 'Vervoer');
};

const rad = (g) => (g * Math.PI) / 180;

/** Maat van één voertuig in deze rij: [lengte, breedte]. */
export function stukMaat(p) {
  const n = Math.max(1, Math.round(Number(p.aantal) || 1));
  const t = Math.max(0, Number(p.tussen) || 0);
  if (Number(p.stuk_l) > 0 && Number(p.stuk_w) > 0) return [Number(p.stuk_l), Number(p.stuk_w)];
  // Oude rijen (zonder opstelling): stukken achter elkaar in de breedte.
  return [(Number(p.breedte) - (n - 1) * t) / n, Number(p.diepte) || 1];
}

/** Breedte (langs de rij) en diepte van de rechthoek rond de rij. */
export function rijMaat({ n, t, L, W, parkeren = 'achter', hoek = 45 }) {
  n = Math.max(1, Math.round(n)); t = Math.max(0, t || 0);
  if (parkeren === 'haaks') return { B: n * W + (n - 1) * t, D: L };
  if (parkeren === 'schuin') {
    const a = rad(Math.min(85, Math.max(10, Number(hoek) || 45)));
    const ext = L * Math.cos(a) + W * Math.sin(a);
    const stap = W / Math.sin(a) + t;
    return { B: (n - 1) * stap + ext, D: L * Math.sin(a) + W * Math.cos(a) };
  }
  return { B: n * L + (n - 1) * t, D: W };
}

/** Plaats en draaiing van elk voertuig, in meter rond het midden van de rij (x langs de rij, y omhoog). */
export function rijStukken(p) {
  const n = Math.max(1, Math.min(500, Math.round(Number(p.aantal) || 1)));
  const t = Math.max(0, Number(p.tussen) || 0);
  const [L, W] = stukMaat(p);
  const op = p.parkeren || 'achter';
  const { B } = rijMaat({ n, t, L, W, parkeren: op, hoek: p.hoek });
  const uit = [];
  if (op === 'haaks') {
    // Draaiing 90°: de wagen staat haaks op de rij. Andere kant: met de neus de andere richting uit.
    for (let i = 0; i < n; i += 1) uit.push({ x: -B / 2 + W / 2 + i * (W + t), y: 0, rot: p.spiegel ? -90 : 90, L, W });
  } else if (op === 'schuin') {
    const g = Math.min(85, Math.max(10, Number(p.hoek) || 45)); const a = rad(g);
    const ext = L * Math.cos(a) + W * Math.sin(a);
    const stap = W / Math.sin(a) + t;
    // Met de klok mee draaien = de neus zakt; spiegel = de neus gaat omhoog (de andere kant op).
    for (let i = 0; i < n; i += 1) uit.push({ x: -B / 2 + ext / 2 + i * stap, y: 0, rot: p.spiegel ? -g : g, L, W });
  } else {
    for (let i = 0; i < n; i += 1) uit.push({ x: -B / 2 + L / 2 + i * (L + t), y: 0, rot: 0, L, W });
  }
  return uit;
}

/** Hoek van een rechthoek L × W, gedraaid over rot (graden, met de klok mee), rond (x, y). */
export function stukRing(s) {
  const r = rad(s.rot || 0); const c = Math.cos(r); const si = Math.sin(r);
  const pts = [[-s.L / 2, -s.W / 2], [s.L / 2, -s.W / 2], [s.L / 2, s.W / 2], [-s.L / 2, s.W / 2], [-s.L / 2, -s.W / 2]];
  return pts.map(([x, y]) => [s.x + x * c + y * si, s.y - x * si + y * c]);
}

// ---------- Parkeerrij langs een getekende lijn (straat die niet recht loopt) ----------
// item.parameters: parkeerlijn: true, parkeren, hoek, spiegel, tussen, kant ('rechts' | 'links' van de
// tekenrichting), afstand (m tussen de lijn en de wagens), stuk_l/stuk_w (maat van één wagen; anders die
// van het element). Elke wagen volgt de richting van de lijn ter hoogte van zijn midden.
export const isParkeerlijn = (it) => it?.soort === 'element' && !!it?.parameters?.parkeerlijn && it?.geometrie?.type === 'LineString';

export const PARKEER_STANDAARD = { parkeerlijn: true, parkeren: 'achter', hoek: 45, tussen: 0.8, kant: 'rechts', afstand: 0.3 };

/** Stap langs de lijn en breedte langs de lijn van één wagen, voor elke opstelling. */
export function lijnMaat(p, L, W) {
  const t = Math.max(0, Number(p.tussen) || 0);
  if (p.parkeren === 'haaks') return { stap: W + t, ext: W, D: L };
  if (p.parkeren === 'schuin') {
    const a = rad(Math.min(85, Math.max(10, Number(p.hoek) || 45)));
    return { stap: W / Math.sin(a) + t, ext: L * Math.cos(a) + W * Math.sin(a), D: L * Math.sin(a) + W * Math.cos(a) };
  }
  return { stap: L + t, ext: L, D: W };
}

/**
 * Wagens langs de lijn: [{ midden: [lng, lat], rot, L, W }]; rot in graden met de klok mee (0 = voorkant naar het oosten).
 * el: het voertuig (voor de standaardmaat).
 */
export function lijnStukken(it, el) {
  const c = it?.geometrie?.coordinates || [];
  if (c.length < 2) return [];
  const p = it.parameters || {};
  const L = Number(p.stuk_l) || Number(el?.breedte_m) || 4.5;
  const W = Number(p.stuk_w) || Number(el?.diepte_m) || 1.9;
  const { stap, ext, D } = lijnMaat(p, L, W);
  // Lokaal in meter rond het eerste punt.
  const lat0 = c[0][1]; const mLat = 110574; const mLng = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const P = c.map(([x, y]) => [(x - c[0][0]) * mLng, (y - c[0][1]) * mLat]);
  const segs = []; let tot = 0;
  for (let k = 0; k < P.length - 1; k++) {
    const dx = P[k + 1][0] - P[k][0]; const dy = P[k + 1][1] - P[k][1]; const len = Math.hypot(dx, dy);
    if (len < 0.01) continue;
    segs.push({ A: P[k], u: [dx / len, dy / len], len, s0: tot }); tot += len;
  }
  if (!segs.length || tot < ext - 0.01) return [];
  const n = Math.min(500, Math.floor((tot - ext) / stap + 1e-6) + 1);
  const rechts = (p.kant || 'rechts') !== 'links';
  const afstand = Math.max(0, Number(p.afstand) || 0);
  // Draaiing binnen de rij (zoals rijStukken): rechts van de lijn kantelt de neus naar rechts (met de klok mee).
  const g = p.parkeren === 'haaks' ? 90 : p.parkeren === 'schuin' ? Math.min(85, Math.max(10, Number(p.hoek) || 45)) : 0;
  const eigen = (rechts ? 1 : -1) * (p.spiegel ? -1 : 1) * g;
  // Wagens achter elkaar rijden mee in de tekenrichting; met spiegel de andere kant op.
  const omkeer = p.parkeren !== 'haaks' && p.parkeren !== 'schuin' && p.spiegel ? 180 : 0;
  // In een bocht (vooral aan de binnenkant) kunnen wagens op de vaste stap elkaar raken: dan schuift de volgende wagen
  // een stukje op tot hij vrij staat, met (bijna) dezelfde vrije ruimte als op een rechte lijn.
  const t = Math.max(0, Number(p.tussen) || 0);
  const vrij = 0.9 * (p.parkeren === 'schuin' ? t * Math.sin(rad(g)) : t);
  const doos = (q, rot) => { const a = -rad(rot); return { q, ax: [Math.cos(a), Math.sin(a)], ay: [-Math.sin(a), Math.cos(a)], hx: L / 2 + vrij / 2, hy: W / 2 + vrij / 2 }; };
  const raakt = (A, B) => {
    for (const as of [A.ax, A.ay, B.ax, B.ay]) {
      const proj = (D) => [Math.abs(D.ax[0] * as[0] + D.ax[1] * as[1]) * D.hx + Math.abs(D.ay[0] * as[0] + D.ay[1] * as[1]) * D.hy, D.q[0] * as[0] + D.q[1] * as[1]];
      const [ra, ca] = proj(A); const [rb, cb] = proj(B);
      if (Math.abs(ca - cb) >= ra + rb - 1e-6) return false;
    }
    return true;
  };
  const plek = (s) => {
    const sg = segs.find((x) => s <= x.s0 + x.len + 1e-6) || segs[segs.length - 1];
    const d = Math.min(sg.len, Math.max(0, s - sg.s0));
    const op = [sg.A[0] + sg.u[0] * d, sg.A[1] + sg.u[1] * d];
    const nrm = rechts ? [sg.u[1], -sg.u[0]] : [-sg.u[1], sg.u[0]];
    const m = afstand + D / 2;
    const q = [op[0] + nrm[0] * m, op[1] + nrm[1] * m];
    const richting = (-Math.atan2(sg.u[1], sg.u[0]) * 180) / Math.PI; // met de klok mee vanaf het oosten
    const rot = ((richting + eigen + omkeer) % 360 + 360) % 360;
    return { q, rot, doos: doos(q, rot) };
  };
  const uit = [];
  let vorige = null; let s = ext / 2; let pogingen = 0;
  while (s <= tot - ext / 2 + 1e-6 && uit.length < Math.max(n, 500) && pogingen < 20000) {
    pogingen++;
    const w = plek(s);
    if (vorige && raakt(vorige.doos, w.doos)) { s += 0.05; continue; }
    uit.push({ midden: [c[0][0] + w.q[0] / mLng, c[0][1] + w.q[1] / mLat], rot: w.rot, L, W });
    vorige = w; s += stap;
  }
  return uit;
}

// ---------- Parkeervak: een getekend vlak gevuld met rijen wagens, neus aan neus, met rijbanen ertussen ----------
// item.parameters: parkeervak: true, hoek (90 haaks, 60 of 45 schuin), vak (breedte van één plaats), rij (diepte van een
// rij tegen de rand), dubbel (diepte van twee rijen neus aan neus), baan (rijbaan), rand (vrij aan de rand),
// richting (graden; anders langs de langste zijde), spiegel (begin aan de andere kant), banen (rijbanen tonen),
// gaten ([ring, …] in lng/lat: uitsparingen waar geen wagens komen), stuk_l/stuk_w (maat van één wagen).
export const isParkeervak = (it) => it?.soort === 'element' && !!it?.parameters?.parkeervak && it?.geometrie?.type === 'Polygon';
export const VAK_HOEKEN = [[90, 'Haaks 90°'], [60, 'Schuin 60°'], [45, 'Schuin 45°']];
/** Richtmaten per opstelling (zoals de gangbare parkeernormen): smalle vakken vragen haaks een bredere rijbaan. */
export function vakRichtmaat(hoek, vak = 2.5) {
  if (Number(hoek) === 60) return { rij: 4.5, dubbel: 9, baan: 4.5 };
  if (Number(hoek) === 45) return { rij: 4.5, dubbel: 8.5, baan: 3.5 };
  return { rij: 4.5, dubbel: 10, baan: Number(vak) < 2.4 ? 7 : 6 };
}
export const VAK_STANDAARD = { parkeervak: true, hoek: 90, vak: 2.5, ...vakRichtmaat(90, 2.5), rand: 0.5, banen: true };
export const VAK_MAX = 2500;

const inRing = (x, y, ring) => {
  let binnen = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]; const [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) binnen = !binnen;
  }
  return binnen;
};

/**
 * Vult het vlak: { wagens: [{ midden: [lng, lat], rot, L, W }], banen: [[[lng, lat], [lng, lat]], …], rijen }.
 * rot in graden met de klok mee (0 = voorkant naar het oosten), zoals bij lijnStukken.
 */
export function vakStukken(it, el) {
  const leeg = { wagens: [], banen: [], rijen: 0 };
  const buiten = it?.geometrie?.coordinates?.[0] || [];
  if (buiten.length < 4) return leeg;
  const p = it.parameters || {};
  const L = Number(p.stuk_l) || Number(el?.breedte_m) || 4.5;
  const W = Number(p.stuk_w) || Number(el?.diepte_m) || 1.9;
  const hoek = [90, 60, 45].includes(Number(p.hoek)) ? Number(p.hoek) : 90;
  const vak = Math.max(W + 0.1, Number(p.vak) || 2.5);
  const norm = vakRichtmaat(hoek, vak);
  const rij = Math.max(1, Number(p.rij) || norm.rij); const dubbel = Math.max(2, Number(p.dubbel) || norm.dubbel);
  const baan = Math.max(1, Number(p.baan) || norm.baan); const rand = Math.max(0, p.rand != null ? Number(p.rand) || 0 : 0.5);
  const o = buiten[0]; const mLat = 110574; const mLng = 111320 * Math.cos((o[1] * Math.PI) / 180);
  const naarM = ([x, y]) => [(x - o[0]) * mLng, (y - o[1]) * mLat];
  const P = buiten.map(naarM);
  // Rijen lopen langs de langste zijde, tenzij een richting gekozen is.
  let th = 0;
  if (p.richting != null && Number.isFinite(Number(p.richting))) th = rad(Number(p.richting));
  else { let best = 0; for (let k = 0; k < P.length - 1; k++) { const dx = P[k + 1][0] - P[k][0]; const dy = P[k + 1][1] - P[k][1]; const len = Math.hypot(dx, dy); if (len > best) { best = len; th = Math.atan2(dy, dx); } } }
  const teken = p.spiegel ? -1 : 1;
  const u = [Math.cos(th), Math.sin(th)]; const n = [-Math.sin(th) * teken, Math.cos(th) * teken];
  const lokaal = ([x, y]) => [x * u[0] + y * u[1], x * n[0] + y * n[1]];
  const terug = ([a, b]) => { const x = a * u[0] + b * n[0]; const y = a * u[1] + b * n[1]; return [o[0] + x / mLng, o[1] + y / mLat]; };
  const ring = P.map(lokaal);
  const gaten = (Array.isArray(p.gaten) ? p.gaten : []).filter((g) => Array.isArray(g) && g.length >= 3).map((g) => g.map((c) => lokaal(naarM(c))));
  const xs = ring.map((c) => c[0]); const ys = ring.map((c) => c[1]);
  const x0 = Math.min(...xs) + rand; const x1 = Math.max(...xs) - rand; let y = Math.min(...ys) + rand; const y1 = Math.max(...ys) - rand;
  // Banden van onder naar boven: een rij tegen de rand, dan telkens rijbaan + dubbele rij, en een laatste rij als er plaats is.
  const banden = [];
  if (y + rij <= y1 + 1e-6) { banden.push({ soort: 'rij', a: y, b: y + rij, kant: 1 }); y += rij; }
  let veilig = 0;
  while (veilig++ < 400) {
    if (y + baan + dubbel <= y1 + 1e-6) { banden.push({ soort: 'baan', a: y, b: y + baan }); y += baan; banden.push({ soort: 'rij', a: y, b: y + dubbel / 2, kant: -1, as: y + dubbel / 2 }, { soort: 'rij', a: y + dubbel / 2, b: y + dubbel, kant: 1, as: y + dubbel / 2 }); y += dubbel; continue; }
    if (y + baan + rij <= y1 + 1e-6) { banden.push({ soort: 'baan', a: y, b: y + baan }); y += baan; banden.push({ soort: 'rij', a: y, b: y + rij, kant: -1 }); }
    break;
  }
  const a = rad(hoek); const stap = vak / Math.sin(a);
  const vrij = (x, yy) => inRing(x, yy, ring) && !gaten.some((g) => inRing(x, yy, g));
  // Een plaats telt als de wagen er helemaal in past (schuin mag de hoek van het vak over de lijn steken, zoals op de norm).
  const past = (cx, cy, kop) => {
    const c = Math.cos(kop); const s = Math.sin(kop); const hl = (hoek === 90 ? L : L * 0.85) / 2; const hw = (hoek === 90 ? Math.max(W, vak - 0.3) : W * 0.85) / 2;
    return [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw], [0, 0]].every(([dx, dy]) => vrij(cx + dx * c - dy * s, cy + dx * s + dy * c));
  };
  const wagens = []; let rijen = 0;
  for (const b of banden) {
    if (b.soort !== 'rij') continue;
    const cy = (b.a + b.b) / 2; const voor = wagens.length;
    // Kop in het lokale stelsel: haaks naar de rijbaan toe; schuin liggen beide rijen van een blok evenwijdig (visgraat).
    const kop = hoek === 90 ? (b.kant > 0 ? Math.PI / 2 : -Math.PI / 2) : (b.kant > 0 ? a : a + Math.PI);
    // Schuin: de twee rijen van een blok liggen in elkaars verlengde (neus aan neus op dezelfde schuine as), zodat ze in
    // elkaar haken en niet overlappen.
    const schuif = hoek !== 90 && b.as != null ? (cy - b.as) / Math.tan(a) : 0;
    const begin = x0 + ((schuif % stap) + stap) % stap - (hoek !== 90 && b.as != null ? stap : 0);
    for (let x = begin; x + stap <= x1 + stap + 1e-6 && wagens.length < VAK_MAX; x += stap) {
      const cx = x + stap / 2;
      if (cx - W / 2 < x0 - 1e-6 || cx + W / 2 > x1 + 1e-6 || !past(cx, cy, kop)) continue;
      // Kop in het lokale stelsel → richting op de kaart → graden met de klok mee vanaf het oosten.
      const kx = Math.cos(kop) * u[0] + Math.sin(kop) * n[0]; const ky = Math.cos(kop) * u[1] + Math.sin(kop) * n[1];
      wagens.push({ midden: terug([cx, cy]), rot: ((-Math.atan2(ky, kx) * 180) / Math.PI % 360 + 360) % 360, L, W });
    }
    if (wagens.length > voor) rijen += 1;
  }
  // Rijbanen: de hartlijn van elke baan, geknipt op de rand van het vlak.
  const banen = [];
  for (const b of banden) {
    if (b.soort !== 'baan') continue;
    const cy = (b.a + b.b) / 2; const sn = [];
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i]; const [xj, yj] = ring[j];
      if ((yi > cy) !== (yj > cy)) sn.push(((xj - xi) * (cy - yi)) / (yj - yi) + xi);
    }
    sn.sort((p1, p2) => p1 - p2);
    for (let k = 0; k + 1 < sn.length; k += 2) if (sn[k + 1] - sn[k] > 2 * rand + 2) banen.push([terug([sn[k] + rand, cy]), terug([sn[k + 1] - rand, cy])]);
  }
  return { wagens, banen, rijen };
}

/** Wagens van een parkeerrij langs een lijn of van een parkeervak (anders null). */
export function parkeerStukken(it, el) {
  if (isParkeerlijn(it)) return lijnStukken(it, el);
  if (isParkeervak(it)) return vakStukken(it, el).wagens;
  return null;
}
