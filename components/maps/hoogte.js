// Terreinhoogte uit het Digitaal Hoogtemodel Vlaanderen II (Digitaal Vlaanderen, open data): het maaiveld (DTM)
// als raster van 1 m uit LiDAR, opgevraagd als GeoTIFF via de WCS. Dekt Vlaanderen en Brussel; daarbuiten is er
// geen hoogte en rekent alles op vlakke grond.
const WCS = 'https://geo.api.vlaanderen.be/DHMV/wcs';
const LEEG = -9000; // de dienst geeft -9999 waar geen meting is

// Het vak rond een reeks punten, met een marge in meter.
export function bboxRond(coords, marge = 150) {
  const p = (coords || []).filter((c) => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]));
  if (!p.length) return null;
  let w = Infinity; let o = -Infinity; let z = Infinity; let n = -Infinity;
  for (const c of p) { w = Math.min(w, c[0]); o = Math.max(o, c[0]); z = Math.min(z, c[1]); n = Math.max(n, c[1]); }
  const ky = 110574; const kx = Math.cos((((z + n) / 2) * Math.PI) / 180) * 111320;
  return [w - marge / kx, z - marge / ky, o + marge / kx, n + marge / ky];
}
// Hoeveel punten vragen: ongeveer 1 per 2 m, hoogstens 512 per kant (dan wordt het raster grover).
export function rasterMaat(bbox, perM = 2, max = 512) {
  const ky = 110574; const kx = Math.cos((((bbox[1] + bbox[3]) / 2) * Math.PI) / 180) * 111320;
  const bm = (bbox[2] - bbox[0]) * kx; const hm = (bbox[3] - bbox[1]) * ky; const f = Math.max(1, bm / perM / max, hm / perM / max);
  return { w: Math.max(2, Math.round(bm / perM / f)), h: Math.max(2, Math.round(hm / perM / f)), bm, hm };
}
// laag: 'DTM' = het maaiveld, 'DSM' = met alles wat erop staat (bomen, gebouwen) op de dag van de vlucht.
export const hoogteUrl = (bbox, w, h, laag = 'DTM') => `${WCS}?service=WCS&version=1.0.0&request=GetCoverage&coverage=DHMVII_${laag === 'DSM' ? 'DSM' : 'DTM'}_1m&format=GeoTIFF&crs=EPSG:4326&bbox=${bbox.map((x) => x.toFixed(7)).join(',')}&width=${w}&height=${h}`;

// Een GeoTIFF met één band van 32-bit kommagetallen, niet samengeperst, in tegels of stroken (wat de dienst geeft).
export function leesTiff(buf) {
  const dv = new DataView(buf); const le = dv.getUint16(0, true) === 0x4949;
  if (!le && dv.getUint16(0, false) !== 0x4d4d) throw new Error('Geen TIFF');
  if (dv.getUint16(2, le) !== 42) throw new Error('Geen TIFF');
  const ifd = dv.getUint32(4, le); const n = dv.getUint16(ifd, le); const T = {};
  for (let i = 0; i < n; i++) { const o = ifd + 2 + i * 12; T[dv.getUint16(o, le)] = { soort: dv.getUint16(o + 2, le), aantal: dv.getUint32(o + 4, le), o: o + 8 }; }
  const een = (t, std) => { const x = T[t]; if (!x) return std; return x.soort === 3 ? dv.getUint16(x.o, le) : dv.getUint32(x.o, le); };
  const lijst = (t) => { const x = T[t]; if (!x) return null; const stap = x.soort === 3 ? 2 : 4; const start = x.aantal * stap <= 4 ? x.o : dv.getUint32(x.o, le); return Array.from({ length: x.aantal }, (_, i) => (stap === 2 ? dv.getUint16(start + i * 2, le) : dv.getUint32(start + i * 4, le))); };
  const w = een(256); const h = een(257);
  if (!(w > 0 && h > 0) || een(258) !== 32 || een(259, 1) !== 1 || een(339, 1) !== 3 || een(277, 1) !== 1) throw new Error('Onbekende opbouw van het hoogtebestand');
  const z = new Float32Array(w * h).fill(NaN);
  const zet = (off, x0, y0, bw, bh) => {
    for (let r = 0; r < bh && y0 + r < h; r++) for (let k = 0; k < bw && x0 + k < w; k++) {
      const p = off + (r * bw + k) * 4; if (p + 4 > dv.byteLength) return;
      const v = dv.getFloat32(p, le); z[(y0 + r) * w + x0 + k] = v > LEEG && Number.isFinite(v) ? v : NaN;
    }
  };
  if (T[324]) { const tw = een(322); const th = een(323); const offs = lijst(324); const nx = Math.ceil(w / tw); offs.forEach((o, i) => zet(o, (i % nx) * tw, Math.floor(i / nx) * th, tw, th)); }
  else if (T[273]) { const rps = Math.min(h, een(278, h)); const offs = lijst(273); offs.forEach((o, i) => zet(o, 0, i * rps, w, rps)); }
  else throw new Error('Onbekende opbouw van het hoogtebestand');
  return { w, h, z };
}

// Het raster als grond: op(lngLat) geeft de hoogte in meter (tussen de punten gemiddeld), of null buiten het
// raster of waar geen meting is. Rij 0 is het noorden.
export function maakGrond({ bbox, w, h, z }) {
  let min = Infinity; let max = -Infinity; let n = 0;
  for (let i = 0; i < z.length; i++) if (z[i] === z[i]) { n += 1; if (z[i] < min) min = z[i]; if (z[i] > max) max = z[i]; }
  if (!n) return null;
  const op = (c) => {
    const fx = ((c[0] - bbox[0]) / (bbox[2] - bbox[0])) * w - 0.5; const fy = ((bbox[3] - c[1]) / (bbox[3] - bbox[1])) * h - 0.5;
    if (fx < -0.5 || fy < -0.5 || fx > w - 0.5 || fy > h - 0.5) return null;
    const x0 = Math.max(0, Math.min(w - 1, Math.floor(fx))); const y0 = Math.max(0, Math.min(h - 1, Math.floor(fy)));
    const x1 = Math.min(w - 1, x0 + 1); const y1 = Math.min(h - 1, y0 + 1); const tx = Math.max(0, Math.min(1, fx - x0)); const ty = Math.max(0, Math.min(1, fy - y0));
    const a = z[y0 * w + x0]; const b = z[y0 * w + x1]; const d = z[y1 * w + x0]; const e = z[y1 * w + x1];
    let som = 0; let gew = 0;
    for (const [v, g] of [[a, (1 - tx) * (1 - ty)], [b, tx * (1 - ty)], [d, (1 - tx) * ty], [e, tx * ty]]) if (v === v && g > 0) { som += v * g; gew += g; }
    return gew > 0 ? som / gew : null;
  };
  return { op, min, max, bbox, w, h, dekking: n / z.length };
}

// Ophalen en klaarzetten. Geeft null als er geen hoogte is (buiten Vlaanderen, dienst weg).
export async function haalGrond(bbox, { perM = 2, signal, laag = 'DTM' } = {}) {
  const { w, h } = rasterMaat(bbox, perM);
  const r = await fetch(hoogteUrl(bbox, w, h, laag), { signal });
  if (!r.ok || !/tiff/i.test(r.headers.get('content-type') || '')) return null;
  const t = leesTiff(await r.arrayBuffer());
  return maakGrond({ bbox, ...t });
}

// Luchtfoto van Digitaal Vlaanderen (orthofoto winteropname, middenschalig) als beeld voor een bbox [w, z, o, n]:
// WMS in EPSG:4326 (asvolgorde lat, lng), hoogstens 2048 px per zijde, ongeveer 0,4 m per pixel. CORS is toegelaten.
export function fotoUrl(bbox, w, h) {
  const [wl, zl, ol, nl] = bbox;
  return `https://geo.api.vlaanderen.be/OMWRGBMRVL/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=Ortho&STYLES=&CRS=EPSG:4326&BBOX=${zl},${wl},${nl},${ol}&WIDTH=${w}&HEIGHT=${h}&FORMAT=image/jpeg`;
}
// Bbox in graden rond een punt [lng, lat] met straal R meter.
export const bboxStraal = (c, R) => { const dy = R / 110574; const dx = R / (111320 * Math.cos((c[1] * Math.PI) / 180)); return [c[0] - dx, c[1] - dy, c[0] + dx, c[1] + dy]; };
// Pixels van de foto: { bbox, w, h, px (RGBA) }. kleurOp(lngLat) = gemiddelde [r, g, b] over 3 × 3 pixels, of null.
export function maakFoto({ bbox, w, h, px }) {
  const [wl, zl, ol, nl] = bbox;
  const kleurOp = (c) => {
    const i = Math.round(((c[0] - wl) / (ol - wl)) * (w - 1)); const j = Math.round(((nl - c[1]) / (nl - zl)) * (h - 1));
    if (i < 1 || j < 1 || i >= w - 1 || j >= h - 1) return null;
    let r = 0; let g = 0; let b = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const k = ((j + dj) * w + i + di) * 4; r += px[k]; g += px[k + 1]; b += px[k + 2]; }
    return [r / 9, g / 9, b / 9];
  };
  return { bbox, w, h, kleurOp };
}
// Wegbanen uit het GRB (WFS, GeoJSON, CORS toegelaten): verharde weg (rijbaan, kruispunt) als ringen [lng, lat].
export function wegenUrl(bbox) {
  const [wl, zl, ol, nl] = bbox;
  return `https://geo.api.vlaanderen.be/GRB/wfs?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=GRB:WBN&SRSNAME=EPSG:4326&BBOX=${zl},${wl},${nl},${ol},urn:ogc:def:crs:EPSG::4326&OUTPUTFORMAT=application/json`;
}
export const wegRingen = (gj) => (gj?.features || []).flatMap((f) => (f.geometry?.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry?.type === 'MultiPolygon' ? f.geometry.coordinates : []));
const inRing = (p, ring) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i]; const b = ring[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1] || 1e-12) + a[0]) c = !c; } return c; };
export const opWeg = (wegen, p) => (wegen || []).some((pl) => inRing(p, pl[0]) && !pl.slice(1).some((h) => inRing(p, h)));
// Soort ondergrond: op een wegbaan uit het GRB = asfalt; anders uit de kleur van de luchtfoto (winteropname, dus vaal):
// groen = gras, licht = zand, donker = grond. Wit zonder kleur = geen foto (buiten Vlaanderen).
export function ondergrondVan(k, weg = false) {
  if (weg) return 'asfalt';
  if (!k) return null;
  const [r, g, b] = k; const v = (r + g + b) / 3; const s = Math.max(r, g, b) - Math.min(r, g, b);
  if (v > 245 && s < 8) return null;
  if (g >= r + 1 && g > b + 8) return 'gras';
  if (v > 125) return 'zand';
  return 'grond';
}
