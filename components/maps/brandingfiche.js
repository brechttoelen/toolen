'use client';

// Opbouwfiches branding: per structuur of lijn waar ze staat en welk doek op welke plek en kant hangt.
// Dezelfde gegevens voor de PDF (A4 per structuur, per laag of alles) en de deellink voor de opbouwploeg.
import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import * as turf from '@turf/turf';
import './pdfNaam';
import { publiekeUrl } from './db';
import { doekRuns, doekKleur, isTotem, isVlag, isVlagHek, isDrape, totemPanelen, TOTEM_ZIJDEN, nadenVan, openingenVanItem, hekBegin } from './stijl';
import { isWand, wandPlekken, wandPlekNaam } from './framewand';
import { hekVlaggen } from './branding';
import { trussStukken } from './trussbouw';
import { luchtfotoKader } from './kaartonder';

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
    for (const kant of ['voor', 'achter']) if (d[kant]) r.push({ plek: `Doek ${k + 1}`, kant: KANT[kant], id: d[kant], n: 1, maat });
  });
  const st = v.stelling;
  if (st) [st, ...(st.delen || [])].forEach((dl, di) => (dl.doeken || []).forEach((d, k) => { for (const kant of ['voor', 'achter']) if (d[kant]) r.push({ plek: `${di ? `Deel ${di + 1} · ` : ''}Doek ${k + 1}`, kant: KANT[kant], id: d[kant], n: 1 }); }));
  return r.map((x) => { const d = elementenMap.get(x.id); return { ...x, naam: d?.naam || 'Onbekend ontwerp', maat: x.maat || d?.eigenschappen?.afmeting || '', beeld: d?.eigenschappen?.beeld || null, kleur: d ? doekKleur(d) : '#98A2B3' }; });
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
async function schets(doc, { x, y, w, h }, f, items, elementenMap, detail = false) {
  const fo = focusVan(f, elementenMap); if (!fo) return;
  const c = detail ? fo.c : (middenVan(f.it) || fo.c);
  const kx = 111320 * Math.cos((c[1] * Math.PI) / 180); const ky = 110574;
  const ext = Math.max(fo.halfX, fo.halfY);
  // Detail: het kader past rond de hekken/structuur met wat marge; overzicht: de omgeving.
  const s = detail ? Math.min(w / (2 * Math.max(9, fo.halfX * 1.25)), h / (2 * Math.max(9, fo.halfY * 1.25))) : Math.min(w, h) / (2 * Math.min(250, Math.max(40, ext * 4)));
  const P = (q) => [x + w / 2 + (q[0] - c[0]) * kx * s, y + h / 2 - (q[1] - c[1]) * ky * s];
  const binnen = (p) => p[0] >= x && p[0] <= x + w && p[1] >= y && p[1] <= y + h;
  doc.setFillColor(244, 245, 247); doc.rect(x, y, w, h, 'F');
  const foto = await luchtfotoKader(c, w / (2 * s), h / (2 * s), detail ? 1800 : 1200).catch(() => null);
  if (foto) { try { doc.addImage(foto, 'JPEG', x, y, w, h); } catch { /* zonder foto */ } }
  // Alles binnen het kader houden (lijnen van de omgeving lopen anders over het blad).
  doc.saveGraphicsState(); doc.rect(x, y, w, h, null); doc.clip(); doc.discardPath();
  const lijn = (cc, dik, kl) => { doc.setDrawColor(...kl); doc.setLineWidth(dik); for (let i = 0; i < cc.length - 1; i++) { const a = P(cc[i]); const b = P(cc[i + 1]); if (Math.max(a[0], b[0]) >= x && Math.min(a[0], b[0]) <= x + w && Math.max(a[1], b[1]) >= y && Math.min(a[1], b[1]) <= y + h) doc.line(a[0], a[1], b[0], b[1]); } };
  for (const o of detail ? [] : items) {
    if (o.id === f.it.id || o.verborgen || !o.geometrie) continue;
    const g = o.geometrie;
    if (g.type === 'LineString') lijn(g.coordinates, 0.35, foto ? [255, 255, 255] : [190, 196, 204]);
    else if (g.type === 'Polygon') lijn(g.coordinates[0], 0.3, foto ? [255, 255, 255] : [200, 205, 212]);
    else if (g.type === 'Point') { const p = P(g.coordinates); if (binnen(p)) { doc.setFillColor(200, 205, 212); doc.circle(p[0], p[1], 0.5, 'F'); } }
  }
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
        const a = P(ll(A)); const b = P(ll(B)); doc.setDrawColor(16, 24, 40); doc.setLineWidth(2.8); doc.line(a[0], a[1], b[0], b[1]); doc.setDrawColor(...(de ? rgb(doekKleur(de)) : [152, 162, 179])); doc.setLineWidth(2); doc.line(a[0], a[1], b[0], b[1]);
        const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; doc.setFillColor(16, 24, 40); doc.circle(m[0], m[1], 2.3, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.setTextColor(255, 255, 255); doc.text(String(k + 1), m[0], m[1] + 0.9, { align: 'center' });
      });
    } catch { lijn(g.coordinates, 1.4, [180, 35, 24]); }
  } else if (g.type === 'LineString') lijn(g.coordinates, 1.4, [180, 35, 24]);
  else if (g.type === 'Polygon') { lijn(g.coordinates[0], 1.2, [180, 35, 24]); }
  else if (g.type === 'Point') { const p = P(g.coordinates); doc.setFillColor(180, 35, 24); doc.circle(p[0], p[1], 2, 'F'); }
  doc.restoreGraphicsState();
  // Noordpijl en schaal.
  doc.setFillColor(255, 255, 255); doc.rect(x + w - 11, y + 2, 8, 15, 'F');
  doc.setDrawColor(16, 24, 40); doc.setLineWidth(0.4); doc.line(x + w - 7, y + 12, x + w - 7, y + 4); doc.line(x + w - 7, y + 4, x + w - 9, y + 7); doc.line(x + w - 7, y + 4, x + w - 5, y + 7);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.setTextColor(16, 24, 40); doc.text('N', x + w - 7, y + 15.5, { align: 'center' });

  const stap = [2, 5, 10, 20, 25, 50, 100].find((m) => m * s >= 15) || 100; doc.setFillColor(255, 255, 255); doc.rect(x + 2, y + h - 11, stap * s + 6, 8, 'F'); doc.setLineWidth(0.6); doc.line(x + 4, y + h - 5, x + 4 + stap * s, y + h - 5);
  doc.setFontSize(6.5); doc.setFont('helvetica', 'normal'); doc.text(`${stap} m`, x + 4, y + h - 7);
  doc.setDrawColor(208, 213, 221); doc.setLineWidth(0.3); doc.rect(x, y, w, h);
}

// Eén blad per fiche. link: url van de deellink (QR), of null.
async function blad(doc, f, { items, elementenMap, plan, link }) {
  const W = 210; const M = 14; let y = 16;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(71, 84, 103);
  doc.text(`OPBOUWFICHE BRANDING · ${String(plan?.naam || '').toUpperCase()}`, M, y);
  y += 7; doc.setFontSize(17); doc.setTextColor(16, 24, 40);
  const titel = doc.splitTextToSize(f.titel, W - 2 * M - 38); doc.text(titel, M, y); y += titel.length * 6.5;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(52, 64, 84);
  const n = f.rijen.reduce((s, r) => s + r.n, 0);
  const sub = f.sub && f.sub !== f.titel ? f.sub : '';
  doc.text(`${sub}${sub ? ' · ' : ''}${n} ${n === 1 ? 'doek' : 'doeken'}`, M, y);
  const c = middenVan(f.it); if (c) { y += 4.5; doc.text(`${c[1].toFixed(5).replace('.', ',')}° N · ${c[0].toFixed(5).replace('.', ',')}° O`, M, y); }
  if (link) { try { const qr = await QRCode.toDataURL(link, { margin: 0, width: 300 }); doc.addImage(qr, 'PNG', W - M - 28, 12, 28, 28); doc.link(W - M - 28, 12, 28, 28, { url: link }); doc.setFontSize(6.5); doc.setTextColor(71, 84, 103); doc.text('Live op de gsm', W - M - 14, 43, { align: 'center' }); } catch { /* zonder QR */ } }
  y = Math.max(y + 6, 48);
  // Overzicht (waar op het terrein) smal links, detail (welke plek) groot rechts, allebei op de luchtfoto.
  const wo = 62; const wd = W - 2 * M - wo - 5; const hs = 92;
  await schets(doc, { x: M, y, w: wo, h: hs }, f, items, elementenMap, false);
  await schets(doc, { x: M + wo + 5, y, w: wd, h: hs }, f, items, elementenMap, true);
  const etiket = (t, xx) => { doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); const tw = doc.getTextWidth(t) + 4; doc.setFillColor(255, 255, 255); doc.rect(xx, y, tw, 5.5, 'F'); doc.setTextColor(16, 24, 40); doc.text(t, xx + 2, y + 3.9); };
  etiket('Waar', M); etiket('Welke plek · nummers zoals in de tabel', M + wo + 5);
  y += hs + 4;
  if (f.it.velden?.stelling) { doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(71, 84, 103); doc.text('Welk doek waar op de stelling: de nummers staan op het doekenblad uit de stellingbouwer.', M, y + 1); y += 4; }
  // Tabel: plek en kant, het doek groot, ontwerp en maat, gehangen.
  const kol = [M, M + 28, M + 104, M + 160]; // plek+kant, doek, ontwerp+maat, gehangen (tot W - M)
  const kop = () => {
    doc.setFillColor(242, 244, 247); doc.rect(M, y, W - 2 * M, 7, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(52, 64, 84);
    ['Plek · kant', 'Doek', 'Ontwerp · maat', 'Gehangen'].forEach((t, i) => doc.text(t, kol[i] + 2, y + 4.8));
    y += 7;
  };
  kop();
  for (const r of f.rijen) {
    const h = 36;
    if (y + h > 284) { doc.addPage(); y = 16; doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(71, 84, 103); doc.text(`${f.titel} · vervolg`, M, y); y += 5; kop(); }
    doc.setDrawColor(228, 231, 236); doc.setLineWidth(0.2); doc.line(M, y + h, W - M, y + h);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(16, 24, 40); doc.text(doc.splitTextToSize(r.plek, kol[1] - kol[0] - 3).slice(0, 2), kol[0] + 2, y + 8);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(52, 64, 84); doc.text(r.kant ? `Kant: ${r.kant}` : '', kol[0] + 2, y + 18);
    const b = await beeldData(r.beeld);
    const bw = kol[2] - kol[1] - 4; const bh = h - 4;
    doc.setFillColor(242, 244, 247); doc.rect(kol[1] + 2, y + 2, bw, bh, 'F');
    if (b?.url) { const sc = Math.min(bw / b.w, bh / b.h); const iw = b.w * sc; const ih = b.h * sc; try { doc.addImage(b.url, b.url.startsWith('data:image/png') ? 'PNG' : 'JPEG', kol[1] + 2 + (bw - iw) / 2, y + 2 + (bh - ih) / 2, iw, ih); doc.setDrawColor(208, 213, 221); doc.setLineWidth(0.2); doc.rect(kol[1] + 2 + (bw - iw) / 2, y + 2 + (bh - ih) / 2, iw, ih); } catch { /* geen beeld */ } }
    else { doc.setFillColor(...rgb(r.kleur)); doc.rect(kol[1] + 2, y + 2, bw, bh, 'F'); }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(16, 24, 40); const nm = doc.splitTextToSize(r.naam, kol[3] - kol[2] - 4).slice(0, 3); doc.text(nm, kol[2] + 2, y + 7);
    let yy = y + 7 + nm.length * 4.4;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(52, 64, 84);
    if (r.maat) { doc.text(doc.splitTextToSize(r.maat, kol[3] - kol[2] - 4).slice(0, 2), kol[2] + 2, yy); yy += 4.4; }
    if (r.n > 1) doc.text(`${r.n} doeken`, kol[2] + 2, yy);
    doc.setDrawColor(16, 24, 40); doc.setLineWidth(0.5); doc.rect(kol[3] + 6, y + 12, 9, 9);
    if (isKlaar(f.it, r)) { doc.setDrawColor(6, 118, 71); doc.setLineWidth(1.1); doc.line(kol[3] + 7.5, y + 16.8, kol[3] + 9.8, y + 19.2); doc.line(kol[3] + 9.8, y + 19.2, kol[3] + 13.8, y + 13.5); }
    y += h;
  }
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(102, 112, 133);
  doc.text('Kant: gezien in de richting waarin de lijn getekend is (vanaf Begin). Plekken zonder doek staan niet op de fiche.', M, 290);
}

// PDF met één of meer fiches. Bij meer dan één: eerst een inhoud.
export async function brandingFichesPdf({ fiches, items, elementenMap, plan, link = null, titel = 'Opbouwfiches branding', bestand = 'Opbouwfiches branding.pdf' }) {
  if (!fiches.length) throw new Error('Geen structuren of lijnen met een doek.');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  if (fiches.length > 1) {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.setTextColor(16, 24, 40); doc.text(titel, 14, 22);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(71, 84, 103); doc.text(`${plan?.naam || ''} · ${fiches.length} fiches · ${new Date().toLocaleDateString('nl-BE')}`, 14, 29);
    let y = 40;
    fiches.forEach((f, i) => {
      if (y > 285) { doc.addPage(); y = 20; }
      doc.setFontSize(9.5); doc.setTextColor(16, 24, 40); doc.text(`${i + 1}. ${f.titel}`, 14, y);
      doc.setTextColor(71, 84, 103); doc.text(`${f.rijen.reduce((s, r) => s + r.n, 0)} doeken · blad ${i + 2}`, 196, y, { align: 'right' }); y += 6;
    });
    doc.addPage();
  }
  for (const [i, f] of fiches.entries()) { if (i) doc.addPage(); await blad(doc, f, { items, elementenMap, plan, link: link ? `${link}#item=${f.it.id}` : null }); }
  doc.save(bestand);
}

// Drukorder als PDF: per ontwerp beeld, status, maat, aantal doeken en waar ze hangen.
export async function drukorderPdf({ rijen, plan, bestand = 'Drukorder.pdf' }) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape', compress: true });
  const W = 297; const M = 12; let y = 16;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.setTextColor(16, 24, 40); doc.text(`Drukorder branding · ${plan?.naam || ''}`, M, y);
  y += 6; doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(71, 84, 103);
  doc.text(`${rijen.length} ontwerpen · ${rijen.reduce((s, r) => s + r.n, 0)} doeken · ${new Date().toLocaleDateString('nl-BE')}`, M, y);
  y += 6;
  const kol = [M, M + 42, M + 110, M + 145, M + 175, M + 192];
  const kop = () => { doc.setFillColor(242, 244, 247); doc.rect(M, y, W - 2 * M, 7, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(52, 64, 84); ['Beeld', 'Ontwerp', 'Status', 'Maat', 'Aantal', 'Waar'].forEach((t, i) => doc.text(t, kol[i] + 2, y + 4.8)); y += 7; };
  kop();
  for (const r of rijen) {
    const waar = doc.splitTextToSize(r.waar.join(' · '), W - M - kol[5] - 2);
    const h = Math.max(20, 6 + Math.min(waar.length, 8) * 3.6);
    if (y + h > 200) { doc.addPage(); y = 14; kop(); }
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
  doc.save(bestand);
}
