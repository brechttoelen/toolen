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
