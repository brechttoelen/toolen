// Luchtfoto onder een 3D-bouwer: de tegels rond de plek van de constructie op één doek, met een zachte rand.
// Coördinaten zoals de prims: meters vanaf o = [lengte, breedte], x naar het oosten, y naar het noorden.
import { ADRES } from './bronadressen';
import { GEBIED, WA_TEGEL, fotoVlTegel } from './ondergronden';

const binnen = (g, [lng, lat]) => lng >= g[0] && lng <= g[2] && lat >= g[1] && lat <= g[3];
const R = 6378137;
const merc = ([lng, lat]) => [(R * lng * Math.PI) / 180, R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))];

// Tegeladres voor z/x/y op deze plek (zelfde bronnen als de kaart), of null buiten de gebieden met een eigen luchtfoto.
export function tegelBron(p) {
  if (binnen(GEBIED.vl, p)) return { max: 19, url: (z, x, y) => fotoVlTegel(z, x, y) };
  if (binnen(GEBIED.nl, p) && p[1] > 51.25) return { max: 19, url: (z, x, y) => ADRES['nl-ortho'].replace('{zz}', String(z).padStart(2, '0')).replace('{x}', x).replace('{y}', y) };
  if (binnen(GEBIED.wa, p)) return { max: 19, url: (z, x, y) => { const n = 2 ** z; const w = (2 * Math.PI * R) / n; const x0 = -Math.PI * R + x * w; const y1 = Math.PI * R - y * w; return WA_TEGEL(`${x0},${y1 - w},${x0 + w},${y1}`); } };
  const zxy = (k, max = 19) => ({ max, url: (z, x, y) => ADRES[k].replace('{z}', z).replace('{x}', x).replace('{y}', y) });
  for (const [g, k] of [['nl', 'nl-ortho'], ['nrw', 'nrw-ortho'], ['lu', 'lu-ortho'], ['ch', 'ch-ortho'], ['at', 'at-ortho'], ['cz', 'cz-ortho'], ['fr', 'fr-ortho'], ['es', 'es-ortho']]) {
    if (!binnen(GEBIED[g], p)) continue;
    if (k === 'nl-ortho') return { max: 19, url: (z, x, y) => ADRES[k].replace('{zz}', String(z).padStart(2, '0')).replace('{x}', x).replace('{y}', y) };
    if (k === 'nrw-ortho') return { max: 19, url: (z, x, y) => { const n = 2 ** z; const w = (2 * Math.PI * R) / n; const x0 = -Math.PI * R + x * w; const y1 = Math.PI * R - y * w; return ADRES[k].replace('{bbox-epsg-3857}', `${x0},${y1 - w},${x0 + w},${y1}`); } };
    return zxy(k);
  }
  return null;
}

const cache = new Map();
// Doek met de luchtfoto van een vierkant van S meter rond (cx, cy). Geeft { doek, S, cx, cy } of null.
export async function luchtfotoDoek(o, cx, cy, S) {
  const sleutel = [o[0].toFixed(6), o[1].toFixed(6), Math.round(cx), Math.round(cy), Math.round(S)].join('|');
  if (cache.has(sleutel)) return cache.get(sleutel);
  const kx = 111320 * Math.cos((o[1] * Math.PI) / 180); const ky = 110574;
  const naar = (x, y) => [o[0] + x / kx, o[1] + y / ky];
  const mid = naar(cx, cy); const bron = tegelBron(mid); if (!bron) return null;
  const nw = merc(naar(cx - S / 2, cy + S / 2)); const zo = merc(naar(cx + S / 2, cy - S / 2));
  // Zoom zo dat het doek hoogstens 2048 px breed wordt.
  let z = bron.max; const breedM = zo[0] - nw[0];
  while (z > 14 && (breedM / ((2 * Math.PI * R) / (256 * 2 ** z))) > 2048) z--;
  const px = (m) => [((m[0] + Math.PI * R) / (2 * Math.PI * R)) * 256 * 2 ** z, ((Math.PI * R - m[1]) / (2 * Math.PI * R)) * 256 * 2 ** z];
  const [x0, y0] = px(nw); const [x1, y1] = px(zo);
  const W = Math.max(1, Math.round(x1 - x0)); const H = Math.max(1, Math.round(y1 - y0));
  const doek = document.createElement('canvas'); doek.width = W; doek.height = H; const ctx = doek.getContext('2d');
  const tegels = [];
  for (let tx = Math.floor(x0 / 256); tx <= Math.floor(x1 / 256); tx++) for (let ty = Math.floor(y0 / 256); ty <= Math.floor(y1 / 256); ty++) tegels.push([tx, ty]);
  if (tegels.length > 100) return null;
  let gelukt = 0;
  await Promise.all(tegels.map(async ([tx, ty]) => {
    try {
      const r = await fetch(bron.url(z, tx, ty)); if (!r.ok) return;
      const bm = await createImageBitmap(await r.blob());
      ctx.drawImage(bm, tx * 256 - x0, ty * 256 - y0, 256, 256); gelukt++;
    } catch { /* tegel overslaan */ }
  }));
  if (!gelukt) return null;
  // Zachte rand: de foto loopt uit in de grijze grond.
  const rand = Math.min(W, H) * 0.14;
  ctx.globalCompositeOperation = 'destination-in';
  const zijde = (x, y, w, h, gx0, gy0, gx1, gy1) => { const g = ctx.createLinearGradient(gx0, gy0, gx1, gy1); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)'); ctx.fillStyle = g; ctx.fillRect(x, y, w, h); };
  const masker = document.createElement('canvas'); masker.width = W; masker.height = H; const mc = masker.getContext('2d');
  mc.fillStyle = '#000'; mc.fillRect(0, 0, W, H); mc.globalCompositeOperation = 'destination-in';
  for (const [gx0, gy0, gx1, gy1] of [[0, 0, rand, 0], [W, 0, W - rand, 0], [0, 0, 0, rand], [0, H, 0, H - rand]]) { const g = mc.createLinearGradient(gx0, gy0, gx1, gy1); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)'); mc.fillStyle = g; mc.fillRect(0, 0, W, H); }
  void zijde; ctx.drawImage(masker, 0, 0); ctx.globalCompositeOperation = 'source-over';
  const uit = { doek, S, cx, cy };
  cache.set(sleutel, uit); return uit;
}

// Voorkeur (aan/uit) per toestel.
export const kaartOnderAan = () => { try { return localStorage.getItem('fm-3d-luchtfoto') !== '0'; } catch { return true; } };
export const zetKaartOnder = (v) => { try { localStorage.setItem('fm-3d-luchtfoto', v ? '1' : '0'); } catch { /* */ } };

// Luchtfoto van een rechthoek rond c (halfX/halfY meter, oost/noord), als JPEG-dataurl voor een PDF; null buiten de gebieden.
const kaderCache = new Map();
export async function luchtfotoKader(c, halfX, halfY, maxPx = 1600) {
  const sleutel = [c[0].toFixed(6), c[1].toFixed(6), Math.round(halfX), Math.round(halfY), maxPx].join('|');
  if (kaderCache.has(sleutel)) return kaderCache.get(sleutel);
  const p = (async () => {
    const bron = tegelBron(c); if (!bron) return null;
    const kx = 111320 * Math.cos((c[1] * Math.PI) / 180); const ky = 110574;
    const nw = merc([c[0] - halfX / kx, c[1] + halfY / ky]); const zo = merc([c[0] + halfX / kx, c[1] - halfY / ky]);
    let z = bron.max; const breedM = zo[0] - nw[0];
    while (z > 12 && (breedM / ((2 * Math.PI * R) / (256 * 2 ** z))) > maxPx) z--;
    const px = (m) => [((m[0] + Math.PI * R) / (2 * Math.PI * R)) * 256 * 2 ** z, ((Math.PI * R - m[1]) / (2 * Math.PI * R)) * 256 * 2 ** z];
    const [x0, y0] = px(nw); const [x1, y1] = px(zo);
    const W = Math.max(1, Math.round(x1 - x0)); const H = Math.max(1, Math.round(y1 - y0));
    const tegels = [];
    for (let tx = Math.floor(x0 / 256); tx <= Math.floor(x1 / 256); tx++) for (let ty = Math.floor(y0 / 256); ty <= Math.floor(y1 / 256); ty++) tegels.push([tx, ty]);
    if (tegels.length > 120) return null;
    const doek = document.createElement('canvas'); doek.width = W; doek.height = H; const ctx = doek.getContext('2d');
    ctx.fillStyle = '#E4E7EC'; ctx.fillRect(0, 0, W, H);
    let gelukt = 0;
    await Promise.all(tegels.map(async ([tx, ty]) => {
      try { const r = await fetch(bron.url(z, tx, ty)); if (!r.ok) return; const bm = await createImageBitmap(await r.blob()); ctx.drawImage(bm, tx * 256 - x0, ty * 256 - y0, 256, 256); gelukt++; } catch { /* tegel overslaan */ }
    }));
    if (!gelukt) return null;
    // Iets lichter, zodat de getekende lijnen en nummers leesbaar blijven.
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(0, 0, W, H);
    return doek.toDataURL('image/jpeg', 0.85);
  })();
  kaderCache.set(sleutel, p); return p;
}
