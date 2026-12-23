'use client';

// Opbouwfiches branding: per structuur of lijn waar ze staat en welk doek op welke plek en kant hangt.
// Dezelfde gegevens voor de PDF (A4 per structuur, per laag of alles) en de deellink voor de opbouwploeg.
import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import * as turf from '@turf/turf';
import './pdfNaam';
import { publiekeUrl, maps } from './db';
import { naarGeojson, doekRuns, doekKleur, isTotem, isVlag, isVlagHek, isDrape, totemPanelen, TOTEM_ZIJDEN, nadenVan, openingenVanItem, hekBegin } from './stijl';
import { isWand, wandPlekken, wandPlekNaam } from './framewand';
import { hekVlaggen } from './branding';
import { trussStukken } from './trussbouw';
import { luchtfotoKader } from './kaartonder';
import { kaartMaker } from './leverPdf';
import { laadPdfStijl, kop, voet, onder, maten, letter, MAAT, ZWART, GRIJS, LIJN, ZACHT } from './pdfStijl';

const KANT = { links: 'links', rechts: 'rechts', beide: 'beide kanten', voor: 'voorkant', achter: 'achterkant' };
const getal = (v) => String(Math.round(v * 100) / 100).replace('.', ',');

// De rijen van één item: { plek, kant, id } (alleen plekken met een doek; een lege achterkant kan bewust zijn).
export function ficheRijen(it, el, elementenMap) {
  const r = [];
  if (!it || !el) return r;
  const v = it.velden || {};
  if (Array.isArray(v.doeken) && (el.eigenschappen?.doek === 'bedrukt' || isVlagHek(el) || isDrape(el)) && !isWand(el)) {
    for (const x of doekRuns(it, elementenMap)) if (x.id) r.push({ plek: `${isDrape(el) ? 'Sectie' : 'Hek'} ${x.van === x.tot ? x.van : `${x.van}–${x.tot}`}`, kant: x.kant ? KANT[x.kant] : '', id: x.id, n: (x.tot - x.van + 1) * (x.kant === 'beide' ? 2 : 1) });
  }
  if (isVlagHek(el) && Array.isArray(v.vlaggen)) hekVlaggen(it, el).forEach((id, i) => { if (id) r.push({ plek: `Vlag bij hek ${i + 1}`, kant: '', id, n: 1 }); });
  if (isWand(el)) wandPlekken(it, el).forEach((id, i) => { if (id) r.push({ plek: wandPlekNaam(i), kant: '', id, n: 1 }); });
  else if (isTotem(el)) totemPanelen(it, el).forEach((id, i) => { if (id) r.push({ plek: TOTEM_ZIJDEN[i] || `Zijde ${i + 1}`, kant: '', id, n: 1 }); });
  else if (isVlag(el) && v.ontwerp) r.push({ plek: 'Vlag', kant: '', id: v.ontwerp, n: 1 });
  (v.truss?.doeken || []).forEach((d, k) => {
    const maat = d.s1 != null && d.z1 != null ? `${getal(Math.abs(d.s1 - d.s0))} × ${getal(Math.abs(d.z1 - d.z0))} m` : '';
    // Doek óp de truss: één doek, enkel de buitenkant (de kant waar het hangt) is zichtbaar. Doek ín de truss: voor en achter.
    const kanten = d.wijze === 'op' ? [d.zijde === 'achter' ? (d.achter ? 'achter' : 'voor') : (d.voor ? 'voor' : 'achter')] : ['voor', 'achter'];
    for (const kant of kanten) if (d[kant]) r.push({ plek: `Doek ${k + 1}`, kant: KANT[kant], id: d[kant], n: 1, maat, truss: { k, zijde: kant } });
  });
  const st = v.stelling;
  if (st) [st, ...(st.delen || [])].forEach((dl, di) => (dl.doeken || []).forEach((d, k) => { for (const kant of ['voor', 'achter']) if (d[kant]) r.push({ plek: `${di ? `Deel ${di + 1} · ` : ''}Doek ${k + 1}`, kant: KANT[kant], id: d[kant], n: 1 }); }));
  return r.map((x) => { const d = elementenMap.get(x.id); return { ...x, naam: d?.naam || 'Onbekend ontwerp', maat: d?.eigenschappen?.afmeting || x.maat || '', frame: x.maat || '', beeld: d?.eigenschappen?.beeld || null, kleur: d ? doekKleur(d) : '#98A2B3' }; });
}

// Sleutel van een rij voor 'gehangen' (velden.branding_klaar).
export const rijSleutel = (r) => `${r.plek}|${r.kant || ''}|${r.id}`;
export const isKlaar = (it, r, extra = null) => !!((extra && rijSleutel(r) in extra ? extra[rijSleutel(r)] : it?.velden?.branding_klaar?.[rijSleutel(r)]));

// Alle items met minstens één doek, met hun rijen.
export function fichesVan(items, elementenMap, { laagId = null } = {}) {
  const uit = [];
  for (const it of items) {
    if (it.verborgen || !it.element_id || (laagId && it.laag_id !== laagId)) continue;
    const el = elementenMap.get(it.element_id);
    const rijen = ficheRijen(it, el, elementenMap);
    if (rijen.length) uit.push({ it, el, rijen, titel: it.naam || el?.naam || 'Zonder naam', sub: el?.naam || '' });
  }
  return uit.sort((a, b) => a.titel.localeCompare(b.titel, 'nl', { numeric: true }));
}

// Middelpunt van een item (voor coördinaten en de situatieschets).
export function middenVan(it) {
  try { return turf.center(it.geometrie).geometry.coordinates; } catch { return null; }
}

// Waar de detailschets op inzoomt: bij een heklijn alleen de hekken met een doek (twee hekken op een lange lijn = ingezoomd).
export function focusVan(f, elementenMap) {
  const c0 = middenVan(f.it); const g = f.it.geometrie; const el = f.el;
  if (c0 && g?.type === 'LineString' && Array.isArray(f.it.velden?.doeken) && Number(el?.eenheid_m) > 0) {
    try {
      const naden = nadenVan(g, el, f.it.parameters?.bogen, openingenVanItem(f.it, el), f.it.parameters?.gat_dicht);
      const pts = [];
      for (let i = 0; i < naden.length - 1; i++) if (f.it.velden.doeken[i] && elementenMap.get(f.it.velden.doeken[i])) pts.push(hekBegin(naden, i), naden[i + 1].p);
      if (pts.length) {
        const b = turf.bbox(turf.multiPoint(pts)); const c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
        const kx = 111320 * Math.cos((c[1] * Math.PI) / 180);
        return { c, halfX: Math.max(3, ((b[2] - b[0]) * kx) / 2), halfY: Math.max(3, ((b[3] - b[1]) * 110574) / 2) };
      }
    } catch { /* hele item */ }
  }
  if (!c0) return null;
  let hx = 1.5; let hy = 1.5;
  try { const b = turf.bbox(g); const kx = 111320 * Math.cos((c0[1] * Math.PI) / 180); hx = Math.max(hx, ((b[2] - b[0]) * kx) / 2); hy = Math.max(hy, ((b[3] - b[1]) * 110574) / 2); } catch { /* punt */ }
  if (f.it.velden?.truss?.stukken?.length || f.it.velden?.stelling) { hx = Math.max(hx, 3.5); hy = Math.max(hy, 3.5); }
  return { c: c0, halfX: hx, halfY: hy };
}

// Is een beeld (bijna) helemaal zwart? Dan is de kaart niet getekend.
async function zwart(url) {
  try {
    const img = await new Promise((ok, nok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = nok; i.src = url; });
    const c = document.createElement('canvas'); c.width = 24; c.height = 24; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 24, 24);
    const d = x.getImageData(0, 0, 24, 24).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2];
    return s / (24 * 24 * 3) < 10;
  } catch { return false; }
}

const beeldCache = new Map();
async function beeldData(pad) {
  if (!pad) return null;
  if (beeldCache.has(pad)) return beeldCache.get(pad);
  const p = (async () => {
    try {
      const r = await fetch(publiekeUrl(pad)); if (!r.ok) return null;
      const b = await r.blob(); const url = await new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = () => ok(null); f.readAsDataURL(b); });
      const maat = await new Promise((ok) => { const im = new Image(); im.onload = () => ok([im.naturalWidth, im.naturalHeight]); im.onerror = () => ok([4, 2]); im.src = url; });
      return { url, w: maat[0], h: maat[1] };
    } catch { return null; }
  })();
  beeldCache.set(pad, p); return p;
}
const rgb = (hex) => { const h = String(hex || '#98A2B3').replace('#', ''); const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

// Situatieschets: de omgeving (andere items in grijs), het item zelf in rood, noordpijl en schaal.
async function schets(doc, { x, y, w, h }, f, items, elementenMap, detail = false, km = null) {
  const fo = focusVan(f, elementenMap); if (!fo) return;
  const c = detail ? fo.c : (middenVan(f.it) || fo.c);
  const kx = 111320 * Math.cos((c[1] * Math.PI) / 180); const ky = 110574;
  const ext = Math.max(fo.halfX, fo.halfY);
  // Detail: het kader past rond de hekken/structuur met wat marge; overzicht: de omgeving.
  const s = detail ? Math.min(w / (2 * Math.max(9, fo.halfX * 1.25)), h / (2 * Math.max(9, fo.halfY * 1.25))) : Math.min(w, h) / (2 * Math.min(450, Math.max(90, ext * 9)));
  let P = (q) => [x + w / 2 + (q[0] - c[0]) * kx * s, y + h / 2 - (q[1] - c[1]) * ky * s];
  const binnen = (p) => p[0] >= x && p[0] <= x + w && p[1] >= y && p[1] <= y + h;
  doc.setFillColor(244, 245, 247); doc.rect(x, y, w, h, 'F');
  // Het plan zoals op de kaart (hekken, tenten, ... in hun stijl) op de luchtfoto; anders enkel de luchtfoto.
  let kaart = null;
  if (km) {
    const hx = w / (2 * s) / kx; const hy = h / (2 * s) / ky;
    kaart = await km.beeld({ type: 'FeatureCollection', features: [] }, [c[0] - hx, c[1] - hy, c[0] + hx, c[1] + hy], h, { breedteMm: w, maxZoom: 22, rand: 0, dik: detail ? 2.2 : 1.4 }).catch(() => null);
    if (kaart && await zwart(kaart)) kaart = null; // lege (zwarte) kaart: terug naar de luchtfoto
    if (kaart) { try { doc.addImage(kaart, 'JPEG', x, y, w, h); P = (q) => km.punt(q, x, y); } catch { kaart = null; } }
  }
  const foto = kaart ? null : await luchtfotoKader(c, w / (2 * s), h / (2 * s), detail ? 1800 : 1200).catch(() => null);
  if (foto) { try { doc.addImage(foto, 'JPEG', x, y, w, h); } catch { /* zonder foto */ } }
  // Alles binnen het kader houden (lijnen van de omgeving lopen anders over het blad).
  doc.saveGraphicsState(); doc.rect(x, y, w, h, null); doc.clip(); doc.discardPath();
  const lijn = (cc, dik, kl) => { doc.setDrawColor(...kl); doc.setLineWidth(dik); for (let i = 0; i < cc.length - 1; i++) { const a = P(cc[i]); const b = P(cc[i + 1]); if (Math.max(a[0], b[0]) >= x && Math.min(a[0], b[0]) <= x + w && Math.max(a[1], b[1]) >= y && Math.min(a[1], b[1]) <= y + h) doc.line(a[0], a[1], b[0], b[1]); } };
  // De andere elementen van het plan; in het detail ook ingekleurd en met hun naam, zodat de ploeg zich kan oriënteren.
  const namen = [];
  for (const o of kaart ? [] : items) {
    if (o.id === f.it.id || o.verborgen || !o.geometrie) continue;
    const g = o.geometrie; const oe = elementenMap.get(o.element_id);
    const kl = (() => { try { const k = oe?.stijl?.kleur || oe?.eigenschappen?.kleur; return k ? rgb(k) : null; } catch { return null; } })();
    if (g.type === 'LineString') {
      if (detail) lijn(g.coordinates, 1.1, [255, 255, 255]);
      lijn(g.coordinates, detail ? 0.6 : 0.35, detail && kl ? kl : foto ? [255, 255, 255] : [190, 196, 204]);
    } else if (g.type === 'Polygon') {
      const pp = g.coordinates[0].map(P);
      if (detail && pp.some(binnen) && pp.length > 2) {
        try { doc.saveGraphicsState(); doc.setGState(new doc.GState({ opacity: 0.55 })); doc.setFillColor(...(kl || [255, 255, 255])); doc.lines(pp.slice(1).map((q, i) => [q[0] - pp[i][0], q[1] - pp[i][1]]), pp[0][0], pp[0][1], [1, 1], 'F', true); doc.restoreGraphicsState(); } catch { /* zonder vulling */ }
      }
      lijn(g.coordinates[0], detail ? 0.6 : 0.3, detail ? [16, 24, 40] : foto ? [255, 255, 255] : [200, 205, 212]);
    } else if (g.type === 'Point') { const p = P(g.coordinates); if (binnen(p)) { doc.setFillColor(...(detail ? (kl || [16, 24, 40]) : [200, 205, 212])); doc.setDrawColor(255, 255, 255); doc.setLineWidth(0.3); doc.circle(p[0], p[1], detail ? 1.2 : 0.5, detail ? 'FD' : 'F'); } }
    if (detail) {
      const nm = o.naam || oe?.naam; let p = null;
      try { p = P(g.type === 'Polygon' ? turf.pointOnFeature(g).geometry.coordinates : turf.center(g).geometry.coordinates); } catch { /* */ }
      if (nm && p && !binnen(p)) {
        // Het midden valt buiten het kader: de naam bij het stuk dat wel zichtbaar is.
        const cc = g.type === 'Polygon' ? g.coordinates[0] : g.type === 'LineString' ? g.coordinates : [];
        p = null; for (let i = 0; i < cc.length - 1 && !p; i++) { const a = P(cc[i]); const b = P(cc[i + 1]); for (const t of [0.5, 0.25, 0.75, 0, 1]) { const q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; if (q[0] > x + 8 && q[0] < x + w - 8 && q[1] > y + 8 && q[1] < y + h - 14) { p = q; break; } } }
      }
      if (nm && p && binnen(p)) namen.push([p, nm]);
    }
  }
  const zetNamen = () => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7);
    const bezet = [];
    for (const [p, nm] of namen.slice(0, 25)) {
      const t = nm.length > 28 ? `${nm.slice(0, 27)}…` : nm; const tw = doc.getTextWidth(t) + 2.4; const r = [p[0] - tw / 2, p[1] + 1.6, tw, 3.8];
      if (r[0] < x + 1 || r[0] + tw > x + w - 1 || r[1] + 3.8 > y + h - 1 || bezet.some((b) => r[0] < b[0] + b[2] && b[0] < r[0] + r[2] && r[1] < b[1] + b[3] && b[1] < r[1] + r[3])) continue;
      bezet.push(r); doc.setFillColor(255, 255, 255); doc.rect(r[0], r[1], r[2], r[3], 'F'); doc.setTextColor(52, 64, 84); doc.text(t, p[0], p[1] + 4.5, { align: 'center' });
    }
  };
  const g = f.it.geometrie;
  const el = f.el;
  if (!detail) {
    // Overzicht: waar het staat, als rode vorm met een kader eromheen.
    if (g.type === 'LineString') { lijn(g.coordinates, 2.4, [255, 255, 255]); lijn(g.coordinates, 1.6, [217, 45, 32]); } else if (g.type === 'Polygon') { lijn(g.coordinates[0], 2.2, [255, 255, 255]); lijn(g.coordinates[0], 1.4, [217, 45, 32]); }
    const p = P(fo.c); doc.setDrawColor(255, 255, 255); doc.setLineWidth(1.4); doc.circle(p[0], p[1], 6, 'S'); doc.setDrawColor(217, 45, 32); doc.setLineWidth(0.8); doc.circle(p[0], p[1], 6, 'S');
  } else if (g.type === 'LineString' && Array.isArray(f.it.velden?.doeken) && Number(el?.eenheid_m) > 0) {
    // Heklijn: elk hek in de kleur van zijn doek, met nummers en het begin.
    try {
      const naden = nadenVan(g, el, f.it.parameters?.bogen, openingenVanItem(f.it, el), f.it.parameters?.gat_dicht);
      const n = naden.length - 1;
      for (let i = 0; i < n; i++) {
        const a = P(hekBegin(naden, i)); const b = P(naden[i + 1].p); const d = f.it.velden.doeken[i] ? elementenMap.get(f.it.velden.doeken[i]) : null;
        if (!binnen(a) && !binnen(b)) continue;
        if (d) { doc.setDrawColor(253, 176, 34); doc.setLineWidth(5.2); doc.line(a[0], a[1], b[0], b[1]); } doc.setDrawColor(255, 255, 255); doc.setLineWidth(d ? 3.4 : 1.4); doc.line(a[0], a[1], b[0], b[1]);
        if (d) { doc.setDrawColor(16, 24, 40); doc.setLineWidth(2.6); doc.line(a[0], a[1], b[0], b[1]); } doc.setDrawColor(...(d ? rgb(doekKleur(d)) : [152, 162, 179])); doc.setLineWidth(d ? 1.9 : 0.7); doc.line(a[0], a[1], b[0], b[1]);
        const lang = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (d || lang > 6) { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; const r = lang > 8 ? 2.8 : 2.1; doc.setFillColor(16, 24, 40); doc.setDrawColor(255, 255, 255); doc.setLineWidth(0.4); doc.circle(m[0], m[1], r, 'FD'); doc.setFont('helvetica', 'bold'); doc.setFontSize(r > 2.5 ? 8 : 6.5); doc.setTextColor(255, 255, 255); doc.text(String(i + 1), m[0], m[1] + (r > 2.5 ? 1 : 0.8), { align: 'center' }); }
      }
      const b0 = P(naden[0].p);
      if (binnen(b0)) { doc.setFillColor(18, 183, 106); doc.setDrawColor(255, 255, 255); doc.setLineWidth(0.5); doc.circle(b0[0], b0[1], 1.8, 'FD'); doc.setFontSize(7.5); doc.setFont('helvetica', 'bold'); doc.setFillColor(255, 255, 255); doc.rect(b0[0] - 12.5, b0[1] - 6.5, 10, 4, 'F'); doc.setTextColor(6, 118, 71); doc.text('Begin', b0[0] - 3, b0[1] - 3.5, { align: 'right' }); }
      else { const nb = naden.findIndex((q) => binnen(P(q.p))); if (nb > 0) { doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setFillColor(255, 255, 255); doc.rect(x + 2, y + 8, 66, 5, 'F'); doc.setTextColor(52, 64, 84); doc.text(`Ingezoomd · Begin van de lijn ligt ${nb} ${nb === 1 ? 'hek' : 'hekken'} terug`, x + 3, y + 11.4); } }
    } catch { lijn(g.coordinates, 1.4, [180, 35, 24]); }
  } else if (g.type === 'LineString' && f.it.velden?.truss?.stukken?.length && !f.it.velden?.binnen?.lokaal) {
    // Truss: bovenaanzicht van de stukken, de doeken in hun kleur met hun nummer (zoals in de tabel).
    try {
      const cc = g.coordinates; const o = cc[0]; const kxo = 111320 * Math.cos((o[1] * Math.PI) / 180);
      const pts = cc.map((p) => [(p[0] - o[0]) * kxo, (p[1] - o[1]) * ky]);
      const ll = (q) => [o[0] + q[0] / kxo, o[1] + q[1] / ky];
      const st = trussStukken(pts, f.it);
      doc.setDrawColor(130, 138, 150); doc.setLineWidth(0.8);
      for (const x of st) { if (x.op) { const p = P(ll(x.a)); doc.setFillColor(130, 138, 150); doc.rect(p[0] - 0.8, p[1] - 0.8, 1.6, 1.6, 'F'); } else { const a = P(ll(x.a)); const b = P(ll(x.e)); doc.line(a[0], a[1], b[0], b[1]); } }
      (f.it.velden.truss.doeken || []).forEach((d, k) => {
        const x = st.find((q) => q.id === d.stuk) || null; if (!x || x.op) return;
        const u = [Math.cos(x.r), Math.sin(x.r)];
        const q0 = Number(d.s0) || 0; const q1 = d.s1 != null ? Number(d.s1) : x.L;
        const A = [x.a[0] + u[0] * q0, x.a[1] + u[1] * q0]; const B = [x.a[0] + u[0] * q1, x.a[1] + u[1] * q1];
        const id = d.voor || d.achter; const de = id ? elementenMap.get(id) : null;
        const a = P(ll(A)); const b = P(ll(B)); if (de) { doc.setDrawColor(253, 176, 34); doc.setLineWidth(4.6); doc.line(a[0], a[1], b[0], b[1]); } doc.setDrawColor(16, 24, 40); doc.setLineWidth(2.8); doc.line(a[0], a[1], b[0], b[1]); doc.setDrawColor(...(de ? rgb(doekKleur(de)) : [152, 162, 179])); doc.setLineWidth(2); doc.line(a[0], a[1], b[0], b[1]);
        const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; doc.setFillColor(16, 24, 40); doc.circle(m[0], m[1], 2.3, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.setTextColor(255, 255, 255); doc.text(String(k + 1), m[0], m[1] + 0.9, { align: 'center' });
      });
    } catch { lijn(g.coordinates, 1.4, [180, 35, 24]); }
  } else if (g.type === 'LineString') lijn(g.coordinates, 1.4, [180, 35, 24]);
  else if (g.type === 'Polygon') { lijn(g.coordinates[0], 1.2, [180, 35, 24]); }
  else if (g.type === 'Point') { const p = P(g.coordinates); doc.setFillColor(180, 35, 24); doc.circle(p[0], p[1], 2, 'F'); }
  if (detail && !kaart && false) zetNamen();
  doc.restoreGraphicsState();
  // Noordpijl en schaal.
  doc.setFillColor(255, 255, 255); doc.rect(x + w - 11, y + 2, 8, 15, 'F');
  doc.setDrawColor(16, 24, 40); doc.setLineWidth(0.4); doc.line(x + w - 7, y + 12, x + w - 7, y + 4); doc.line(x + w - 7, y + 4, x + w - 9, y + 7); doc.line(x + w - 7, y + 4, x + w - 5, y + 7);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.setTextColor(16, 24, 40); doc.text('N', x + w - 7, y + 15.5, { align: 'center' });

  const stap = [2, 5, 10, 20, 25, 50, 100].find((m) => m * s >= 15) || 100; doc.setFillColor(255, 255, 255); doc.rect(x + 2, y + h - 11, stap * s + 6, 8, 'F'); doc.setLineWidth(0.6); doc.line(x + 4, y + h - 5, x + 4 + stap * s, y + h - 5);
  doc.setFontSize(6.5); doc.setFont('helvetica', 'normal'); doc.text(`${stap} m`, x + 4, y + h - 7);
  doc.setDrawColor(208, 213, 221); doc.setLineWidth(0.3); doc.rect(x, y, w, h);
}

// 3D van een truss zoals in de truss bouwer (zelfde scène als het doekenblad van de bouwer).
// Geeft een functie zicht(k, zijde) → { img, nr: [fx, fy] } die de truss toont vanaf de kant waar doek k hangt,
// met wat perspectief; plus sluit(). null als het item geen truss is of 3D niet lukt.
async function truss3D(f, elementenMap, pxB = 900, pxH = 1100) {
  const t = f.it.velden?.truss; if (!t?.stukken?.length || f.it.velden?.binnen?.lokaal || typeof document === 'undefined') return null;
  let rend = null;
  try {
    const T = await import('three');
    const [{ wereld, omkader, standpunt }, { sfeer, zonLaag, tentGroep }, TS, { wandPunten }, { trussTypeVoor }] = await Promise.all([import('./StellingDrieGL'), import('./TentDrieGL'), import('./TrussStudio'), import('./WandStudio'), import('./trussbouw')]);
    TS.zetTrussType(trussTypeVoor(f.el, t));
    const st = trussStukken(wandPunten(f.it), f.it);
    const doekMap = new Map([...elementenMap.values()].filter((e) => e.tekenwijze === 'doek').map((e) => [e.id, e]));
    const doeken = t.doeken || [];
    const prims = TS.trussPrims(st, doeken, doekMap, /zwart/i.test(f.el?.naam || ''));
    rend = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); rend.setPixelRatio(1); rend.outputColorSpace = T.SRGBColorSpace; rend.shadowMap.enabled = true; rend.shadowMap.type = T.PCFSoftShadowMap;
    const groep = await tentGroep(T, prims);
    const w3 = wereld(T); for (const o of w3.scene.children.filter((x) => x.name === 'raster')) w3.scene.remove(o);
    await sfeer(T, rend, w3); w3.scene.add(groep); const { c, r } = omkader(T, w3, groep); zonLaag(w3, c, r);
    await new Promise((ok) => setTimeout(ok, 900)); // ontwerpen laden
    const cache = new Map();
    const zicht = (k, zijde) => {
      const d = doeken[k]; const v = d ? TS.doekVlak(d, st) : null; if (!v) return null;
      const sleutel = `${k}|${zijde}`; if (cache.has(sleutel)) return cache.get(sleutel);
      // Kijken naar de kant van het doek: de normaal (voorkant) of ertegenover (achterkant), 25° schuin voor de diepte.
      const n = zijde === 'achter' ? [-v.n[0], -v.n[1]] : v.n;
      const hoek = (Math.atan2(n[0], -n[1]) * 180) / Math.PI + 25;
      const cam = new T.PerspectiveCamera(30, pxB / pxH, 0.1, 2000); standpunt(cam, c, r, hoek, 16, 1.15); cam.updateMatrixWorld();
      rend.setSize(pxB, pxH, false); rend.render(w3.scene, cam);
      const sm = (v.s0 + v.s1) / 2; const af = (v.off || 0) * (zijde === 'achter' ? -1 : 1);
      const m = [v.o[0] + v.u[0] * sm + v.n[0] * af, v.o[1] + v.u[1] * sm + v.n[1] * af, (v.z0 + v.z1) / 2];
      const p = new T.Vector3(m[0], m[2], -m[1]).project(cam);
      const uit = { img: rend.domElement.toDataURL('image/jpeg', 0.88), nr: Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1 ? [(p.x + 1) / 2, (1 - p.y) / 2] : null };
      cache.set(sleutel, uit); return uit;
    };
    return { zicht, sluit: () => { w3.scene.traverse((o) => { o.geometry?.dispose?.(); }); rend?.dispose(); } };
  } catch { rend?.dispose(); return null; }
}

// Eén fiche: blad 1 met de schetsen en de lijst, daarna de ontwerpen groot. In de huisstijl van het event (pdfStijl).
async function blad(doc, S, f, { items, elementenMap, plan, link, km = null }) {
  const { W, M, B } = maten(doc); const ond = onder(doc, S);
  const n = f.rijen.reduce((s, r) => s + r.n, 0);
  const c = middenVan(f.it);
  const sub = [f.sub && f.sub !== f.titel ? f.sub : '', `${n} ${n === 1 ? 'doek' : 'doeken'}`, c ? `${c[1].toFixed(5).replace('.', ',')}° N · ${c[0].toFixed(5).replace('.', ',')}° O` : ''].filter(Boolean).join(' · ');
  let y = kop(doc, S, { titel: `Opbouwfiche branding · ${f.titel}`, sub });
  // Links smal: waar op het terrein (en de QR eronder); rechts groot: welke plek.
  const wo = 62; const wd = B - wo - 5; const hd = 104; const ho = link ? 70 : hd;
  await schets(doc, { x: M, y, w: wo, h: ho }, f, items, elementenMap, false, km);
  await schets(doc, { x: M + wo + 5, y, w: wd, h: hd }, f, items, elementenMap, true, km);
  const etiket = (t, xx) => { letter(doc, S, 'bold'); doc.setFontSize(MAAT.mini); const tw = doc.getTextWidth(t) + 4; doc.setFillColor(255, 255, 255); doc.rect(xx, y, tw, 5.5, 'F'); doc.setTextColor(...ZWART); doc.text(t, xx + 2, y + 3.9); };
  etiket('Waar', M); etiket('Welke plek · nummers zoals in de tabel', M + wo + 5);
  if (link) {
    try { const qr = await QRCode.toDataURL(link, { margin: 0, width: 300 }); const q = 26; doc.addImage(qr, 'PNG', M + (wo - q) / 2, y + ho + 3, q, q); doc.link(M + (wo - q) / 2, y + ho + 3, q, q, { url: link }); letter(doc, S); doc.setFontSize(MAAT.mini); doc.setTextColor(...GRIJS); doc.text('Scan: live fiche op de gsm', M + wo / 2, y + ho + q + 6, { align: 'center' }); } catch { /* zonder QR */ }
  }
  y += hd + 5;
  if (f.it.velden?.stelling) { letter(doc, S); doc.setFontSize(MAAT.mini); doc.setTextColor(...GRIJS); doc.text('Welk doek waar op de stelling: de nummers staan op het doekenblad uit de stellingbouwer.', M, y); y += 4; }
  // Lijst: plek, kant, klein beeld, ontwerp, maat, gehangen. De ontwerpen staan groot op de volgende bladen.
  const kol = [M, M + 26, M + 50, M + 82, M + 142, M + 166];
  const tkop = () => {
    letter(doc, S, 'bold'); doc.setFontSize(MAAT.mini); doc.setTextColor(...GRIJS);
    ['Plek', 'Kant', 'Doek', 'Ontwerp', 'Maat', 'Gehangen'].forEach((t, i) => doc.text(t, kol[i] + 1.5, y + 4));
    doc.setDrawColor(...ZWART); doc.setLineWidth(0.4); doc.line(M, y + 5.8, M + B, y + 5.8); y += 6.6;
  };
  tkop();
  for (const r of f.rijen) {
    const h = 16;
    if (y + h > ond) { doc.addPage(); y = kop(doc, S, { titel: `Opbouwfiche branding · ${f.titel}`, sub: 'Vervolg' }); tkop(); }
    letter(doc, S, 'bold'); doc.setFontSize(MAAT.tekst); doc.setTextColor(...ZWART); doc.text(doc.splitTextToSize(r.plek, kol[1] - kol[0] - 2).slice(0, 2), kol[0] + 1.5, y + 5.5);
    letter(doc, S); doc.setFontSize(MAAT.klein); doc.text(r.kant || '—', kol[1] + 1.5, y + 5.5);
    const b = await beeldData(r.beeld); const bw = 28; const bh = h - 3;
    if (b?.url) { const sc = Math.min(bw / b.w, bh / b.h); const iw = b.w * sc; const ih = b.h * sc; try { doc.addImage(b.url, b.url.startsWith('data:image/png') ? 'PNG' : 'JPEG', kol[2] + 1.5 + (bw - iw) / 2, y + 1.5 + (bh - ih) / 2, iw, ih); } catch { /* */ } }
    else { doc.setFillColor(...rgb(r.kleur)); doc.rect(kol[2] + 1.5, y + 1.5, bw, bh, 'F'); }
    letter(doc, S, 'bold'); doc.setFontSize(MAAT.klein); const nm = doc.splitTextToSize(r.naam, kol[4] - kol[3] - 3).slice(0, 2); doc.text(nm, kol[3] + 1.5, y + 5.5);
    if (r.n > 1) { letter(doc, S); doc.setFontSize(MAAT.mini); doc.setTextColor(...GRIJS); doc.text(`${r.n} doeken`, kol[3] + 1.5, y + 5.5 + nm.length * 3.6); doc.setTextColor(...ZWART); }
    letter(doc, S); doc.setFontSize(MAAT.klein); doc.text(doc.splitTextToSize(r.maat || '', kol[5] - kol[4] - 3).slice(0, 2), kol[4] + 1.5, y + 5.5);
    doc.setDrawColor(...ZWART); doc.setLineWidth(0.5); doc.rect(kol[5] + 6, y + 3.5, 7, 7);
    if (isKlaar(f.it, r)) { doc.setDrawColor(6, 118, 71); doc.setLineWidth(1); doc.line(kol[5] + 7.2, y + 7.2, kol[5] + 9, y + 9.2); doc.line(kol[5] + 9, y + 9.2, kol[5] + 12, y + 4.8); }
    doc.setDrawColor(...LIJN); doc.setLineWidth(0.2); doc.line(M, y + h, M + B, y + h);
    y += h;
  }
  letter(doc, S); doc.setFontSize(MAAT.mini); doc.setTextColor(...GRIJS);
  if (y + 6 < ond) doc.text('Kant: gezien in de richting waarin de lijn getekend is (vanaf Begin). Plekken zonder doek staan niet op de fiche.', M, y + 5);
  const drie = f.rijen.some((r) => r.truss) ? await truss3D(f, elementenMap) : null;
  // Ontwerpen groot: per ontwerp één vak met waar het hangt; twee per blad.
  const ontwerpen = new Map();
  for (const r of f.rijen) { if (!ontwerpen.has(r.id)) ontwerpen.set(r.id, { r, plekken: [] }); ontwerpen.get(r.id).plekken.push(`${r.plek}${r.kant ? ` · ${r.kant}` : ''}`); }
  const lijst = [...ontwerpen.values()];
  for (let i = 0; i < lijst.length; i += 2) {
    doc.addPage(); let yy = kop(doc, S, { titel: `Ontwerpen · ${f.titel}`, sub: `${lijst.length} ${lijst.length === 1 ? 'ontwerp' : 'ontwerpen'} · nummers zoals op blad 1` });
    const vh = (ond - yy - 4) / 2;
    for (const { r, plekken } of lijst.slice(i, i + 2)) {
      letter(doc, S, 'bold'); doc.setFontSize(MAAT.kop); doc.setTextColor(...ZWART); doc.text(doc.splitTextToSize(r.naam, B * 0.62)[0], M, yy + 5);
      letter(doc, S); doc.setFontSize(MAAT.klein); doc.setTextColor(...GRIJS); doc.text([r.maat, r.n > 1 || plekken.length > 1 ? `${plekken.length} ${plekken.length === 1 ? 'plek' : 'plekken'}` : ''].filter(Boolean).join(' · '), M + B, yy + 5, { align: 'right' });
      letter(doc, S, 'bold'); doc.setFontSize(MAAT.tekst); doc.setTextColor(...ZWART); const pl = doc.splitTextToSize(`Hangt op: ${plekken.join(', ')}`, B); doc.text(pl.slice(0, 2), M, yy + 10.5);
      const by = yy + 12 + Math.min(2, pl.length) * 4; const bh = vh - (by - yy) - 4;
      // Met 3D (truss): het doek links, rechts kleiner de truss vanaf die kant met het nummer van het doek.
      const z3 = drie && r.truss ? drie.zicht(r.truss.k, r.truss.zijde) : null;
      const dw = z3 ? B * 0.6 : B; const zx = M + dw + 4; const zw = B - dw - 4;
      doc.setFillColor(...ZACHT); doc.rect(M, by, dw, bh, 'F');
      if (z3) {
        const sc = Math.min(zw / 900, bh / 1100); const iw = 900 * sc; const ih = 1100 * sc; const ix = zx + (zw - iw) / 2; const iy = by + (bh - ih) / 2;
        try { doc.addImage(z3.img, 'JPEG', ix, iy, iw, ih); doc.setDrawColor(...LIJN); doc.setLineWidth(0.2); doc.rect(ix, iy, iw, ih); } catch { /* */ }
        if (z3.nr) { const px = ix + z3.nr[0] * iw; const py = iy + z3.nr[1] * ih; doc.setFillColor(16, 24, 40); doc.setDrawColor(255, 255, 255); doc.setLineWidth(0.6); doc.circle(px, py, 4, 'FD'); doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(255, 255, 255); doc.text(String(r.truss.k + 1), px, py + 1.4, { align: 'center' }); }
        letter(doc, S, 'bold'); doc.setFontSize(MAAT.mini); doc.setFillColor(255, 255, 255); doc.rect(ix, iy, 30, 5, 'F'); doc.setTextColor(...ZWART); doc.text(`3D · ${r.plek} ${r.kant || ''}`.trim(), ix + 1.5, iy + 3.6);
      }
      const b = await beeldData(r.beeld);
      if (b?.url) { const sc = Math.min((dw - 6) / b.w, (bh - 6) / b.h); const iw = b.w * sc; const ih = b.h * sc; const ix = M + (dw - iw) / 2; const iy = by + (bh - ih) / 2; try { doc.addImage(b.url, b.url.startsWith('data:image/png') ? 'PNG' : 'JPEG', ix, iy, iw, ih); doc.setDrawColor(...LIJN); doc.setLineWidth(0.2); doc.rect(ix, iy, iw, ih); } catch { /* */ } }
      else { doc.setFillColor(...rgb(r.kleur)); doc.rect(M + 20, by + 10, dw - 40, bh - 20, 'F'); letter(doc, S); doc.setFontSize(MAAT.tekst); doc.setTextColor(255, 255, 255); doc.text('Nog geen beeld opgeladen', M + dw / 2, by + bh / 2, { align: 'center' }); }
      yy += vh + 4;
    }
  }
  drie?.sluit();
}

// De deellink voor de opbouwploeg van dit plan (één per plan); maak = aanmaken als hij er nog niet is.
export async function ploegLinkVan(plan, { maak = false } = {}) {
  if (!plan?.id || typeof window === 'undefined') return null;
  const b = await maps().from('deel_links').select('token').eq('plan_id', plan.id).eq('opties->>branding', 'true').is('ingetrokken_op', null).limit(1);
  let token = b.data?.[0]?.token;
  if (!token && maak) {
    const r = await maps().from('deel_links').insert({ organisatie_id: plan.organisatie_id, plan_id: plan.id, naam: 'Opbouw branding', live: true, opties: { branding: true, taal: 'nl', ontvanger: { soort: 'Team' } } }).select('token').single();
    if (r.error) return null; token = r.data.token;
  }
  return token ? `${window.location.origin}/d/${token}` : null;
}

// PDF met één of meer fiches (in de huisstijl van het event). Bij meer dan één: eerst een inhoud.
// Zonder link: de ploeglink van het plan (aangemaakt indien nodig), zodat elke fiche een QR krijgt.
export async function brandingFichesPdf({ fiches, items, elementenMap, plan, lagen = [], link = null, titel = 'Opbouwfiches branding', bestand = 'Opbouwfiches branding.pdf' }) {
  if (!fiches.length) throw new Error('Geen structuren of lijnen met een doek.');
  if (!link) link = await ploegLinkVan(plan, { maak: true }).catch(() => null);
  const S = await laadPdfStijl(plan);
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  if (fiches.length > 1) {
    let y = kop(doc, S, { titel, sub: `${fiches.length} fiches · ${new Date().toLocaleDateString('nl-BE')}` });
    fiches.forEach((f, i) => {
      if (y > onder(doc, S) - 6) { doc.addPage(); y = kop(doc, S, { titel, sub: 'Inhoud, vervolg' }); }
      letter(doc, S); doc.setFontSize(MAAT.tekst); doc.setTextColor(...ZWART); doc.text(`${i + 1}. ${f.titel}`, 14, y + 4);
      doc.setTextColor(...GRIJS); doc.text(`${f.rijen.reduce((s, r) => s + r.n, 0)} doeken`, 196, y + 4, { align: 'right' }); y += 6;
    });
  }
  // Eén verborgen kaart voor alle fiches: het plan in zijn kaartstijl (zoals het leverplan).
  let km = null;
  try {
    const c0 = middenVan(fiches[0].it);
    if (c0) {
      km = await kaartMaker(plan, c0);
      const zicht = items.filter((i) => !i.verborgen && i.geometrie && !i.velden?.binnen && i.velden?.stroom?.rol !== 'kabel' && !i.velden?.water?.darm);
      const { vormen, labels } = naarGeojson(zicht, new Map((lagen || []).map((l) => [l.id, l])), elementenMap, { camNamen: false, verbergElementen: plan?.instellingen?.verborgen_elementen });
      // Geen namen of nummers van de andere elementen: enkel hoe ze eruitzien (pijlen en patroonsymbolen blijven).
      const tekst = new Set(['label', 'langs', 'heknr', 'doeknaam', 'hulpmaat', 'tekening-tekst']);
      km.zetPlan(vormen, { ...labels, features: labels.features.filter((l) => !tekst.has(l.properties?.soort)) });
    }
  } catch { km = null; }
  try {
    for (const [i, f] of fiches.entries()) { if (i || fiches.length > 1) doc.addPage(); await blad(doc, S, f, { items, elementenMap, plan, link: link ? `${link}#item=${f.it.id}` : null, km }); }
  } finally { km?.weg(); }
  voet(doc, S, { bron: `Opbouwfiches branding · ${S.event || plan?.naam || ''}` });
  doc.save(bestand);
}

// Drukorder als PDF: per ontwerp beeld, status, maat, aantal doeken en waar ze hangen.
export async function drukorderPdf({ rijen, plan, bestand = 'Drukorder.pdf' }) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape', compress: true });
  const S = await laadPdfStijl(plan);
  const { W, M } = maten(doc);
  const sub = `${rijen.length} ontwerpen · ${rijen.reduce((s, r) => s + r.n, 0)} doeken`;
  let y = kop(doc, S, { titel: 'Drukorder branding', sub });
  const kol = [M, M + 42, M + 110, M + 145, M + 175, M + 192];
  const tkop = () => { doc.setFillColor(242, 244, 247); doc.rect(M, y, W - 2 * M, 7, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(52, 64, 84); ['Beeld', 'Ontwerp', 'Status', 'Maat', 'Aantal', 'Waar'].forEach((t, i) => doc.text(t, kol[i] + 2, y + 4.8)); y += 7; };
  tkop();
  for (const r of rijen) {
    const waar = doc.splitTextToSize(r.waar.join(' · '), W - M - kol[5] - 2);
    const h = Math.max(20, 6 + Math.min(waar.length, 8) * 3.6);
    if (y + h > onder(doc, S)) { doc.addPage(); y = kop(doc, S, { titel: 'Drukorder branding', sub: 'Vervolg' }); tkop(); }
    const b = await beeldData(r.beeld);
    if (b?.url) { const sc = Math.min(36 / b.w, (h - 4) / b.h); try { doc.addImage(b.url, b.url.startsWith('data:image/png') ? 'PNG' : 'JPEG', kol[0] + 2, y + 2, b.w * sc, b.h * sc); } catch { /* */ } }
    else { doc.setFillColor(...rgb(r.kleur)); doc.rect(kol[0] + 2, y + 2, 30, 14, 'F'); }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(16, 24, 40); doc.text(doc.splitTextToSize(r.naam, kol[2] - kol[1] - 4).slice(0, 3), kol[1] + 2, y + 6);
    doc.setFont('helvetica', 'normal'); doc.text(r.status, kol[2] + 2, y + 6); doc.text(doc.splitTextToSize(r.maat || '—', kol[4] - kol[3] - 4).slice(0, 2), kol[3] + 2, y + 6);
    doc.setFont('helvetica', 'bold'); doc.text(String(r.n), kol[4] + 10, y + 6, { align: 'right' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(52, 64, 84); doc.text(waar.slice(0, 8), kol[5] + 2, y + 5);
    doc.setDrawColor(228, 231, 236); doc.setLineWidth(0.2); doc.line(M, y + h, W - M, y + h);
    y += h;
  }
  voet(doc, S, { bron: `Drukorder branding · ${S.event || plan?.naam || ''}` });
  doc.save(bestand);
}
