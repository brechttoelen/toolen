// De ondergrond van een eventkaart: ruwe kaartgegevens (bron.js) worden samengevoegd, opgekuist en vloeiend gemaakt.
// Uitkomst in meter rond het midden van de kaart, los van papier, schaal en kleuren: die komen er pas in scene.js bij.
import { unie, doorsnede, verschil, buffer, strook, zacht, rondRingen, zonderKlein, polygonen, opp, kaderVan, rechthoek, inVlak, rijg, lagerDan, lengteVan, vereenvoudigRing, vereenvoudig } from './meetkunde';

export const ONDERGROND_STANDAARD = {
  bron: 'auto', zee: 'peil', peil: 2.4, nat: true, natPeil: 4.4, natBreedte: 16,
  glad: 1, // 0 = hoekig zoals de bron, 1 = vloeiend, 2 = extra vloeiend
  gebouwen: 'blokken', // 'blokken' (samengevoegd), 'los' (elk gebouw), 'geen'
  gebouwMin: 110, hoogtes: true, paden: false, perron: false,
};

const ringenVan = (g, m) => {
  const P = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : []; const uit = [];
  for (const poly of P) poly.forEach((r, i) => { const q = r.map(m); if (q.length > 1 && q[0][0] === q[q.length - 1][0] && q[0][1] === q[q.length - 1][1]) q.pop(); if (q.length < 3) return; const buiten = opp(q) > 0; if ((i === 0) !== buiten) q.reverse(); uit.push(q); });
  return uit;
};
const lijnenVan = (g, m) => (g?.type === 'LineString' ? [g.coordinates] : g?.type === 'MultiLineString' ? g.coordinates : []).map((l) => l.map(m));
const raakt = (r, [a, b, c, d]) => { const k = kaderVan(r); return k[2] >= a && k[0] <= c && k[3] >= b && k[1] <= d; };
// Breedte van een weg in meter als enkel de as gekend is (OpenStreetMap).
const WEGBREEDTE = { motorway: 22, trunk: 16, primary: 12, secondary: 10, tertiary: 9, minor: 7, service: 4.5, busway: 7, track: 3.5, pedestrian: 6, path: 2.5 };

// Hoogte van een punt of vak uit een raster { bbox [w,z,o,n], w, h, z }.
function hoogteIn(raster, ll, ringen) {
  const [a, b, c, d] = kaderVan(ringen); const V = [];
  for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) {
    const p = [a + ((c - a) * (i + 0.5)) / 9, b + ((d - b) * (j + 0.5)) / 9]; if (!inVlak(p, ringen)) continue; const [lng, lat] = ll(p);
    const x = Math.floor(((lng - raster.bbox[0]) / (raster.bbox[2] - raster.bbox[0])) * raster.w); const y = Math.floor(((raster.bbox[3] - lat) / (raster.bbox[3] - raster.bbox[1])) * raster.h);
    if (x < 0 || y < 0 || x >= raster.w || y >= raster.h) continue; const v = raster.boven[y * raster.w + x]; if (v > 2) V.push(v);
  }
  V.sort((x, y) => x - y); return V.length ? V[V.length >> 1] : null;
}
// Zee onder een peil (m TAW) uit het maaiveld: enkel het grote vlak dat aan de zee van OpenStreetMap raakt.
function zeeOpPeil(raster, m, zeeOsm, peil, glad, verder) {
  if (!raster?.maaiveld) return null; const f = 5; const w = Math.floor(raster.w / f); const h = Math.floor(raster.h / f); const z = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; let n = 0; for (let b = 0; b < f; b++) for (let a = 0; a < f; a++) { const v = raster.maaiveld[(y * f + b) * raster.w + x * f + a]; if (v === v) { s += v; n += 1; } } z[y * w + x] = n ? s / n : NaN; } // eslint-disable-line no-self-compare
  // Zonder meting op zee: laag.
  const [bw, bz, bo, bn] = raster.bbox; const naar = ([x, y]) => m([bw + ((x + 0.5) / w) * (bo - bw), bn - ((y + 0.5) / h) * (bn - bz)]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (z[y * w + x] !== z[y * w + x]) z[y * w + x] = inVlak(naar([x, y]), zeeOsm) ? -5 : 50; // eslint-disable-line no-self-compare
  const ringen = lagerDan(z, w, h, peil).map((r) => r.map(naar)).filter((r) => Math.abs(opp(r)) > 2500); const groot = polygonen(unie(ringen.map((r) => (opp(r) > 0 ? r : r.slice().reverse())))).filter((p) => doorsnede(p, zeeOsm).length); if (!groot.length) return null;
  // Buiten het raster loopt de zee van OpenStreetMap door.
  const k = [m([bw, bz]), m([bo, bn])]; const vak = [rechthoek(k[0][0] + 12, k[0][1] + 12, k[1][0] - 12, k[1][1] - 12)]; const buitenVak = verschil(zeeOsm, vak);
  return rondRingen(unie(groot.flat(), doorsnede(buitenVak, [rechthoek(...verder)])), glad, { stap: 5, klein: 1500 });
}

export function bouwOndergrond({ osm, grb, raster = null }, { m, ll, kader, opties = {} }) {
  const o = { ...ONDERGROND_STANDAARD, ...opties }; const G = Math.max(0, Number(o.glad) || 0); const [a, b, c, d] = kader; const ruim = [a - 400, b - 400, c + 400, d + 400]; const nabij = [a - 40, b - 40, c + 40, d + 40]; const vakRuim = [rechthoek(...ruim)]; const vakNabij = [rechthoek(...nabij)];
  const vl = (laag, f) => (osm[laag] || []).filter((q) => f(q.p)).flatMap((q) => { const r = ringenVan(q.g, m); return r.length && raakt(r, ruim) ? r : []; });
  const plak = (r, x) => buffer(unie(r), x); // tegelnaden dicht
  const uit = {};
  // Zee en strand
  const zeeRuw = plak(vl('water', (p) => p.class === 'ocean'), 0.6); let zee = []; let nat = [];
  if (zeeRuw.length && o.zee !== 'uit') {
    if (o.zee === 'peil') { zee = zeeOpPeil(raster, m, zeeRuw, Number(o.peil), 30 * Math.max(0.4, G), ruim) || []; if (zee.length && o.nat && Number(o.natPeil) > Number(o.peil)) nat = zeeOpPeil(raster, m, zeeRuw, Number(o.natPeil), 30 * Math.max(0.4, G), ruim) || []; }
    if (!zee.length) zee = G ? rondRingen(doorsnede(zacht(zeeRuw, 20), vakRuim), 55 * G, { stap: 8 }) : zeeRuw;
  }
  const zandRuw = plak(vl('landcover', (p) => p.class === 'sand'), 0.6); const zandBij = zee.length ? doorsnede(buffer(unie(zee, zeeRuw), 60), buffer(zandRuw, 40)) : [];
  uit.zand = zonderKlein(unie(G ? rondRingen(doorsnede(zacht(zandRuw, 3), vakRuim), 4 * G, { klein: 200 }) : zandRuw, zandBij), 200);
  if (o.zee === 'peil' && zee.length && zeeRuw.length) uit.zand = unie(uit.zand, verschil(buffer(zeeRuw, 25), zee)); // wat droogvalt, is strand
  uit.zee = zee; uit.nat = nat;
  // Groen, bos, piste en binnenwater
  const pisteAlle = vl('landuse', (p) => p.class === 'track'); const breed = (r) => (2 * Math.abs(opp(r))) / lengteVan([...r, r[0]]); const smal = pisteAlle.filter((r) => opp(r) > 0 && breed(r) < 30);
  // Vaak staan het hele terrein én de baan zelf apart in de bron: dan telt enkel de smalle baan.
  const piste = smal.length ? smal : pisteAlle; const groot = pisteAlle.filter((r) => Math.abs(opp(r)) > 1500 || opp(r) < 0);
  const groenRuw = plak([...vl('landcover', (p) => ['grass', 'wood', 'wetland'].includes(p.class)), ...vl('landuse', (p) => ['pitch', 'cemetery'].includes(p.class)), ...vl('park', () => true), ...groot.filter((r) => opp(r) > 0)], 0.5);
  uit.groen = G ? rondRingen(doorsnede(zacht(groenRuw, 2), vakRuim), 2.5 * G, { klein: 250 }) : zonderKlein(groenRuw, 60);
  const nietGroen = unie(uit.zand, unie(zee, zee.length ? zeeRuw : [])); if (nietGroen.length) uit.groen = zonderKlein(verschil(uit.groen, nietGroen), 60); // natuurgebied op zee en strand is geen gras
  uit.bos = unie(vl('landcover', (p) => p.class === 'wood' || ['park', 'village_green', 'garden', 'shrubbery'].includes(p.subclass)));
  // Een renbaan of atletiekpiste is een ring: enkel de baan zelf, niet het middenveld.
  uit.piste = piste.length ? zonderKlein(rondRingen(buffer(buffer(plak(piste, 0.6), 3), -3), 5 * G + 0.01, { klein: 400, stap: 3 }), 400) : [];
  uit.water = rondRingen(doorsnede(plak(vl('water', (p) => p.class !== 'ocean'), 0.4), vakRuim), Math.max(0.01, 4 * G), { klein: 80 });
  // Wegen
  let wegen; const assen = [];
  if (grb) {
    wegen = grb.WBN.flatMap((f) => { const r = ringenVan(f.g, m); return r.length && raakt(r, nabij) ? r : []; });
    for (const f of grb.weg) { const naam = f.p.LSTRNM && !/^(nvt|ng|-)/.test(f.p.LSTRNM) ? f.p.LSTRNM : f.p.RSTRNM; for (const l of lijnenVan(f.g, m)) if (raakt([l], nabij)) assen.push({ l, naam: naam && !/^(nvt|ng|-)/.test(naam) ? naam : null, spoor: /tramweg|spoorweg/i.test(String(f.p.LBLMORF)), trein: /spoorweg/i.test(String(f.p.LBLMORF)), pad: /wandel|fiets|voetgang|aardeweg/i.test(String(f.p.LBLMORF)) }); }
  } else {
    wegen = [];
    for (const f of osm.transportation) { if (f.g.type.includes('Polygon')) { if (['path', 'pier', 'bridge'].includes(f.p.class)) wegen.push(...ringenVan(f.g, m)); continue; } const br = f.p.class === 'path' ? (f.p.subclass === 'pedestrian' ? 6 : 0) : WEGBREEDTE[f.p.class] || 0; const L = lijnenVan(f.g, m).filter((l) => raakt([l], nabij)); if (br && L.length) wegen.push(...strook(L, br)); if (['transit', 'rail'].includes(f.p.class)) L.forEach((l) => assen.push({ l, spoor: true, trein: f.p.class === 'rail' && f.p.subclass !== 'tram' && f.p.subclass !== 'light_rail' })); }
    for (const f of osm.transportation_name) for (const l of lijnenVan(f.g, m)) if (f.p.name && raakt([l], nabij)) assen.push({ l, naam: f.p.name });
  }
  if (o.paden) { const p = osm.transportation.filter((f) => f.p.class === 'path' || f.p.class === 'track').flatMap((f) => lijnenVan(f.g, m)).filter((l) => raakt([l], nabij)); if (p.length) wegen = wegen.concat(strook(p, 2.6)); }
  let w = doorsnede(plak(wegen, 0.4), vakNabij); if (G) w = rondRingen(zacht(w, 3), 2.2 * G, { klein: 300, stap: 1.5 }); else w = zonderKlein(w, 60); uit.wegen = w;
  uit.trein = rijg(assen.filter((x) => x.trein).map((x) => x.l), 1).filter((l) => l.length > 1); uit.spoor = rijg(assen.filter((x) => x.spoor && !x.trein).map((x) => x.l), 1).filter((l) => l.length > 1);
  uit.bedding = grb ? rondRingen(doorsnede(buffer(grb.SBN.flatMap((f) => ringenVan(f.g, m)), 0.5), vakNabij), Math.max(0.01, 2 * G), { klein: 50 }) : [];
  const namen = {}; for (const x of assen) if (x.naam && !x.spoor) (namen[x.naam] = namen[x.naam] || []).push(x.l);
  uit.straten = Object.entries(namen).map(([naam, l]) => ({ naam, lijnen: rijg(l, 1.2) })).sort((x, y) => x.naam.localeCompare(y.naam));
  // Gebouwen
  uit.gebouwen = [];
  if (o.gebouwen !== 'geen') {
    const bron = grb ? [...grb.GBG, ...grb.KNW] : osm.building; const hoogOsm = [];
    const geb = bron.map((f) => { const r = ringenVan(f.g, m); if (r.length && f.p.render_height) hoogOsm.push([r, Number(f.p.render_height)]); return r; }).filter((r) => r.length && raakt(r, nabij)); let P;
    if (o.gebouwen === 'los') P = geb.flatMap((r) => polygonen(r)).filter((p) => Math.abs(opp(p[0])) >= Math.min(20, o.gebouwMin));
    else {
      let blok = buffer(buffer(buffer(geb.flat(), 3.2, { scherp: true }), -4.6, { scherp: true }), 1.4, { scherp: true }).map((r) => vereenvoudigRing(r, 1.1)); blok = zonderKlein(blok, o.gebouwMin, 220);
      if (G) blok = buffer(buffer(buffer(blok, -0.6), 1.2), -0.6); P = polygonen(verschil(blok, buffer(uit.wegen, 0.8))).filter((p) => Math.abs(opp(p[0])) >= o.gebouwMin * 0.6);
    }
    uit.gebouwen = P.map((p) => { const ringen = p.map((r) => vereenvoudigRing(r, 0.25)); let h = o.hoogtes && raster?.boven ? hoogteIn(raster, ll, ringen) : null; if (h == null && hoogOsm.length) { const t = hoogOsm.find(([r]) => inVlak(r[0][0], ringen) || inVlak(ringen[0][0], r)); if (t) h = t[1]; } return { r: ringen, h: h == null ? 7 : Math.round(Math.min(120, h) * 10) / 10 }; });
  }
  // Compacte getallen: decimeters zijn ruim genoeg voor drukwerk.
  const kort = (r) => r.map((q) => q.map(([x, y]) => [Math.round(x * 20) / 20, Math.round(y * 20) / 20]));
  for (const k of ['zee', 'nat', 'zand', 'groen', 'bos', 'piste', 'water', 'wegen', 'bedding', 'spoor', 'trein']) uit[k] = kort(uit[k]); uit.gebouwen.forEach((g) => { g.r = kort(g.r); }); uit.straten.forEach((s) => { s.lijnen = kort(s.lijnen.map((l) => vereenvoudig(l, 0.3))); });
  uit.haltes = Object.values((osm.poi || []).filter((f) => f.p.subclass === 'tram_stop' && f.g.type === 'Point').reduce((t, f) => { const n = f.p.name || 'Halte'; (t[n] = t[n] || { naam: n, p: [] }).p.push(m(f.g.coordinates)); return t; }, {})).map((x) => ({ naam: x.naam, p: [x.p.reduce((s, q) => s + q[0], 0) / x.p.length, x.p.reduce((s, q) => s + q[1], 0) / x.p.length] }));
  uit.bronnen = grb ? 'GRB, Digitaal Vlaanderen · © OpenStreetMap' : '© OpenStreetMap'; uit.kader = kader;
  return uit;
}

// Bomen uit het hoogtemodel: toppen boven het maaiveld, geen gebouwen, geen vlakke daken of tenten, geen masten.
export function meetBomen(raster, ll2m, gebouwRingen, { min = 3 } = {}) {
  if (!raster?.boven) return []; const { w, h, bbox } = raster; const [bw, bz, bo, bn] = bbox; const H = Float32Array.from(raster.boven, (v) => (v > 0 && v < 32 ? v : 0));
  const wm = Math.abs(ll2m([bo, bz])[0] - ll2m([bw, bz])[0]) / w; const naarPx = (p, inv) => inv(p);
  const inv = ([x, y]) => { const a = ll2m([bw, bn]); const b = ll2m([bo, bz]); return [((x - a[0]) / (b[0] - a[0])) * w, ((a[1] - y) / (a[1] - b[1])) * h]; };
  // Gebouwen uit het raster vegen (met 3 m rand).
  for (const ring of gebouwRingen) { const P = ring.map((p) => naarPx(p, inv)); const [x0, y0, x1, y1] = kaderVan([P]); for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(h - 1, y1); y++) for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(w - 1, x1); x++) if (inVlak([x + 0.5, y + 0.5], [P])) H[y * w + x] = 0; }
  const S = new Float32Array(w * h); const K = [0.06, 0.24, 0.4, 0.24, 0.06]; const T = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let k = -2; k <= 2; k++) s += H[y * w + Math.max(0, Math.min(w - 1, x + k))] * K[k + 2]; T[y * w + x] = s; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let k = -2; k <= 2; k++) s += T[Math.max(0, Math.min(h - 1, y + k)) * w + x] * K[k + 2]; S[y * w + x] = s; }
  const uit = []; const r = Math.max(2, Math.round(3 / Math.max(0.5, wm)));
  for (let y = r; y < h - r; y++) for (let x = r; x < w - r; x++) {
    const v = S[y * w + x]; if (v <= min) continue; let top = true; let n = 0; let hoog = 0; let s1 = 0; let s2 = 0; let c = 0;
    for (let b = -r; b <= r && top; b++) for (let a = -r; a <= r; a++) { const q = S[(y + b) * w + x + a]; if (q > v || (q === v && (b < 0 || (b === 0 && a < 0)))) { top = false; break; } n += 1; if (H[(y + b) * w + x + a] > 2.5) hoog += 1; if (Math.abs(a) <= 2 && Math.abs(b) <= 2) { const t = H[(y + b) * w + x + a]; s1 += t; s2 += t * t; c += 1; } }
    if (!top || hoog / n < 0.3 || Math.sqrt(Math.max(0, s2 / c - (s1 / c) ** 2)) < 0.5) continue;
    const p = ll2m([bw + ((x + 0.5) / w) * (bo - bw), bn - ((y + 0.5) / h) * (bn - bz)]); uit.push([Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10, Math.round(v * 10) / 10]);
  }
  return uit.sort((p, q) => q[2] - p[2]);
}
