// Plaatsregels van de containerbouwer, los van het beeld: kleven aan randen en hoeken, botsen en stapelen.
// Het bovenaanzicht (ContainerPlan2D) en de 3D gebruiken exact dezelfde regels.
// units: [{ g, ring, mid, L, B, trap, auto }] in het vaste kader van de bouwer (meter).
import { veelhoekenOverlap, stapelMax, heeftGlas } from './containerbouw';

export const ringOm = (mid, L, B, hoek) => {
  const c = Math.cos(hoek); const s = Math.sin(hoek);
  return [[-L / 2, -B / 2], [L / 2, -B / 2], [L / 2, B / 2], [-L / 2, B / 2]].map(([x, y]) => [mid[0] + x * c - y * s, mid[1] + x * s + y * c]);
};
export const binnen = (p, ring) => { let i = false; for (let k = 0, j = ring.length - 1; k < ring.length; j = k++) { const [xi, yi] = ring[k]; const [xj, yj] = ring[j]; if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) i = !i; } return i; };
export const opSeg = (p, a, b) => { const dx = b[0] - a[0]; const dy = b[1] - a[1]; const l2 = dx * dx + dy * dy || 1; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)); return [a[0] + t * dx, a[1] + t * dy]; };

// Hoek van een unit in het kader (radialen, tegen de klok in): de lange as van de ring.
export const hoekVan = (ring) => Math.atan2(ring[1][1] - ring[0][1], ring[1][0] - ring[0][0]);

// tol = kleefafstand in meter (in het bovenaanzicht: 12 schermpixels).
export function plaatser(units) {
  // Stapelen: een unit op verdieping v moet met zijn midden op een unit van v − 1 staan die zo hoog gestapeld mag worden.
  const draagt = (u, v) => !u.trap && !u.auto && u.g.v === v - 1 && v + 1 <= stapelMax(u.g.el);
  // Gedragen als het midden op een unit staat, of als beide kopse kanten op een unit rusten (overbruggen, zoals bij hoekgietstukken).
  const steunt = (p, v, weg) => units.some((u) => u.g.it.id !== weg && draagt(u, v) && binnen(p, u.ring));
  const magOp = (mid, v, weg, ring = null) => {
    if (v === 0 || steunt(mid, v, weg)) return true;
    if (!ring) return false;
    const d = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [a, b, c, e] = ring; const langAB = d(a, b) >= d(b, c);
    // De twee kopse kanten als [hoek1, hoek2] met hun binnenrichting.
    const koppen = langAB ? [[b, c, a], [e, a, b]] : [[a, b, e], [c, e, b]];
    const L = langAB ? d(a, b) : d(b, c); const inz = Math.min(0.3, L / 4);
    const draagtKop = ([p1, p2, ver]) => {
      const lx = (ver[0] - p1[0]) / d(p1, ver); const ly = (ver[1] - p1[1]) / d(p1, ver);
      return [0.08, 0.5, 0.92].some((f) => steunt([p1[0] + (p2[0] - p1[0]) * f + lx * inz, p1[1] + (p2[1] - p1[1]) * f + ly * inz], v, weg));
    };
    return draagtKop(koppen[0]) && draagtKop(koppen[1]);
  };
  // Een wagen mag in een container met glazen wand staan (showroom); verder botst alles.
  const botst = (ring, v, weg, auto = false) => units.some((u) => u.g.it.id !== weg && u.g.v === v && !(auto && !u.auto && !u.trap && heeftGlas(u.g)) && veelhoekenOverlap(ring, u.ring, 0.05));
  // Kleven: een hoek van de bewegende unit op een rand of hoek van een andere unit (zelfde verdieping, of die eronder).
  const kleef = (ring, v, weg, tol) => {
    let best = null;
    for (const u of units) {
      if (u.g.it.id === weg || (u.g.v !== v && u.g.v !== v - 1)) continue;
      for (const c of ring) {
        for (const h of u.ring) { const d = Math.hypot(h[0] - c[0], h[1] - c[1]); if (d < tol && (!best || d - tol * 0.5 < best.d)) best = { d: d - tol * 0.5, dx: h[0] - c[0], dy: h[1] - c[1] }; }
        for (let k = 0; k < 4; k++) { const q = opSeg(c, u.ring[k], u.ring[(k + 1) % 4]); const d = Math.hypot(q[0] - c[0], q[1] - c[1]); if (d < tol && (!best || d < best.d)) best = { d, dx: q[0] - c[0], dy: q[1] - c[1] }; }
      }
    }
    return best ? [best.dx, best.dy] : [0, 0];
  };
  return { draagt, steunt, magOp, botst, kleef };
}
