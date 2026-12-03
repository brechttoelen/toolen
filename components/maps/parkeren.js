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
