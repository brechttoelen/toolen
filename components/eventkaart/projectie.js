// Van lengte en breedte naar meter (lokaal vlak) en naar millimeter op het papier, en terug.
// Lokaal vlak: Mercator, geschaald op de breedte van het middelpunt. Op een eventterrein is dat op enkele centimeters juist.
const R = 6378137; const RAD = Math.PI / 180;

export function lokaal([lng0, lat0]) {
  const k = Math.cos(lat0 * RAD); const y0 = Math.asinh(Math.tan(lat0 * RAD));
  return {
    centrum: [lng0, lat0],
    m: ([lng, lat]) => [(lng - lng0) * RAD * R * k, (Math.asinh(Math.tan(lat * RAD)) - y0) * R * k],
    ll: ([x, y]) => [lng0 + x / (R * k * RAD), Math.atan(Math.sinh(y / (R * k) + y0)) / RAD],
  };
}

export const FORMATEN = { A6: [105, 148], A5: [148, 210], A4: [210, 297], A3: [297, 420], A2: [420, 594], A1: [594, 841], A0: [841, 1189] };
export function papierMaat(p = {}) {
  const [a, b] = FORMATEN[p.formaat] || [Math.max(40, Math.min(3000, Number(p.b) || 297)), Math.max(40, Math.min(3000, Number(p.h) || 420))];
  if (!FORMATEN[p.formaat]) return { b: a, h: b };
  return p.liggend ? { b, h: a } : { b: a, h: b };
}

// Oorsprong linksboven op het afgesneden blad; de afloop loopt negatief door. y naar beneden.
export function bladProjectie({ centrum, schaal, hoek = 0, papier, afloop = 0 }) {
  const { b, h } = papierMaat(papier); const l = lokaal(centrum); const k = 1000 / schaal; const c = Math.cos(hoek * RAD); const s = Math.sin(hoek * RAD);
  const vanM = ([x, y]) => [b / 2 + (x * c - y * s) * k, h / 2 - (x * s + y * c) * k];
  const naarM = ([X, Y]) => { const a = (X - b / 2) / k; const d = (h / 2 - Y) / k; return [a * c + d * s, -a * s + d * c]; };
  const rand = afloop + 1;
  const hoeken = [[-rand, -rand], [b + rand, -rand], [b + rand, h + rand], [-rand, h + rand]].map(naarM);
  return { b, h, afloop, k, hoek, schaal, lokaal: l, vanM, naarM, mm: (ll) => vanM(l.m(ll)), ll: (p) => l.ll(naarM(p)), kaderM: hoeken };
}
// Omhullende in graden rond het blad, met een marge in meter.
export function bboxVan(proj, marge = 60) {
  const x = proj.kaderM.map((p) => p[0]); const y = proj.kaderM.map((p) => p[1]);
  const a = proj.lokaal.ll([Math.min(...x) - marge, Math.min(...y) - marge]); const b = proj.lokaal.ll([Math.max(...x) + marge, Math.max(...y) + marge]);
  return [a[0], a[1], b[0], b[1]];
}
// Schaal en midden zodat alle punten op het blad passen.
export function passend(punten, papier, hoek = 0, marge = 0.1) {
  if (!punten.length) return null; const l = lokaal(punten[0]); const c = Math.cos(hoek * RAD); const s = Math.sin(hoek * RAD);
  const P = punten.map(l.m).map(([x, y]) => [x * c - y * s, x * s + y * c]); const x = P.map((p) => p[0]); const y = P.map((p) => p[1]);
  const x0 = Math.min(...x); const x1 = Math.max(...x); const y0 = Math.min(...y); const y1 = Math.max(...y); const { b, h } = papierMaat(papier);
  const schaal = Math.max(100, Math.ceil(Math.max((x1 - x0) / (b * (1 - 2 * marge)), (y1 - y0) / (h * (1 - 2 * marge))) * 1000 / 10) * 10); const mx = (x0 + x1) / 2; const my = (y0 + y1) / 2;
  return { centrum: l.ll([mx * c + my * s, -mx * s + my * c]), schaal };
}
