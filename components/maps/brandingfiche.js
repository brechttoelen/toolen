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
function schets(doc, { x, y, w, h }, f, items, elementenMap, detail = false) {
  const c = middenVan(f.it); if (!c) return;
  const kx = 111320 * Math.cos((c[1] * Math.PI) / 180); const ky = 110574;
  let ext = 1.5; try { const b = turf.bbox(f.it.geometrie); ext = Math.max(ext, ((b[2] - b[0]) * kx) / 2, ((b[3] - b[1]) * ky) / 2); } catch { /* punt */ }
  if (f.it.velden?.truss?.stukken?.length || f.it.velden?.stelling) ext = Math.max(ext, 3.5);
  const halfM = detail ? Math.max(4, ext * 1.35) : Math.min(300, Math.max(45, ext * 5)); const s = Math.min(w, h) / (2 * halfM);
  const P = (q) => [x + w / 2 + (q[0] - c[0]) * kx * s, y + h / 2 - (q[1] - c[1]) * ky * s];
  const binnen = (p) => p[0] >= x && p[0] <= x + w && p[1] >= y && p[1] <= y + h;
  doc.setFillColor(244, 245, 247); doc.rect(x, y, w, h, 'F');
  // Alles binnen het kader houden (lijnen van de omgeving lopen anders over het blad).
  doc.saveGraphicsState(); doc.rect(x, y, w, h, null); doc.clip(); doc.discardPath();
  const lijn = (cc, dik, kl) => { doc.setDrawColor(...kl); doc.setLineWidth(dik); for (let i = 0; i < cc.length - 1; i++) { const a = P(cc[i]); const b = P(cc[i + 1]); if (Math.max(a[0], b[0]) >= x && Math.min(a[0], b[0]) <= x + w && Math.max(a[1], b[1]) >= y && Math.min(a[1], b[1]) <= y + h) doc.line(a[0], a[1], b[0], b[1]); } };
  for (const o of detail ? [] : items) {
    if (o.id === f.it.id || o.verborgen || !o.geometrie) continue;
    const g = o.geometrie;
    if (g.type === 'LineString') lijn(g.coordinates, 0.35, [190, 196, 204]);
    else if (g.type === 'Polygon') lijn(g.coordinates[0], 0.3, [200, 205, 212]);
    else if (g.type === 'Point') { const p = P(g.coordinates); if (binnen(p)) { doc.setFillColor(200, 205, 212); doc.circle(p[0], p[1], 0.5, 'F'); } }
  }
  const g = f.it.geometrie;
  const el = f.el;
  if (!detail) {
    // Overzicht: waar het staat, als rode vorm met een kader eromheen.
    if (g.type === 'LineString') lijn(g.coordinates, 1.6, [180, 35, 24]); else if (g.type === 'Polygon') lijn(g.coordinates[0], 1.4, [180, 35, 24]);
    const p = P(c); doc.setDrawColor(180, 35, 24); doc.setLineWidth(0.6); doc.circle(p[0], p[1], 5, 'S');
  } else if (g.type === 'LineString' && Array.isArray(f.it.velden?.doeken) && Number(el?.eenheid_m) > 0) {
    // Heklijn: elk hek in de kleur van zijn doek, met nummers en het begin.
    try {
      const naden = nadenVan(g, el, f.it.parameters?.bogen, openingenVanItem(f.it, el), f.it.parameters?.gat_dicht);
      const n = naden.length - 1;
      for (let i = 0; i < n; i++) {
        const a = P(hekBegin(naden, i)); const b = P(naden[i + 1].p); const d = f.it.velden.doeken[i] ? elementenMap.get(f.it.velden.doeken[i]) : null;
        if (d) { doc.setDrawColor(16, 24, 40); doc.setLineWidth(2.2); doc.line(a[0], a[1], b[0], b[1]); } doc.setDrawColor(...(d ? rgb(doekKleur(d)) : [152, 162, 179])); doc.setLineWidth(d ? 1.6 : 0.6); doc.line(a[0], a[1], b[0], b[1]);
        if (n <= 60 || i % Math.ceil(n / 40) === 0) { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; doc.setFillColor(16, 24, 40); doc.circle(m[0], m[1], 2.1, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(6.5); doc.setTextColor(255, 255, 255); doc.text(String(i + 1), m[0], m[1] + 0.8, { align: 'center' }); }
      }
      const b0 = P(naden[0].p); doc.setFillColor(18, 183, 106); doc.circle(b0[0], b0[1], 1.4, 'F'); doc.setFontSize(7); doc.setFont('helvetica', 'bold'); doc.setTextColor(6, 118, 71); doc.text('Begin', b0[0] - 2.5, b0[1] - 2.5, { align: 'right' });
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
  doc.setDrawColor(16, 24, 40); doc.setLineWidth(0.4); doc.line(x + w - 7, y + 12, x + w - 7, y + 4); doc.line(x + w - 7, y + 4, x + w - 9, y + 7); doc.line(x + w - 7, y + 4, x + w - 5, y + 7);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.setTextColor(16, 24, 40); doc.text('N', x + w - 7, y + 15.5, { align: 'center' });
  const stap = [5, 10, 20, 25, 50, 100].find((m) => m * s >= 15) || 100; doc.setLineWidth(0.6); doc.line(x + 4, y + h - 5, x + 4 + stap * s, y + h - 5);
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
  const bw2 = (W - 2 * M - 6) / 2;
  schets(doc, { x: M, y, w: bw2, h: 95 }, f, items, elementenMap, false);
  schets(doc, { x: M + bw2 + 6, y, w: bw2, h: 95 }, f, items, elementenMap, true);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.setTextColor(52, 64, 84); doc.text('Waar', M + 2, y + 4); doc.text('Welke plek · nummers zoals in de tabel', M + bw2 + 8, y + 4);
  y += 99;
  if (f.it.velden?.stelling) { doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(71, 84, 103); doc.text('Welk doek waar op de stelling: de nummers staan op het doekenblad uit de stellingbouwer.', M, y + 1); }
  y += 3;
  // Tabel: plek, kant, beeld, ontwerp, maat, gehangen.
  const kol = [M, M + 26, M + 50, M + 86, M + 146, M + 166]; // plek, kant, doek, ontwerp, maat, gehangen (tot W - M)
  doc.setFillColor(242, 244, 247); doc.rect(M, y, W - 2 * M, 7, 'F');
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(52, 64, 84);
  ['Plek', 'Kant', 'Doek', 'Ontwerp', 'Maat', 'Gehangen'].forEach((t, i) => doc.text(t, kol[i] + 2, y + 4.8));
  y += 7;
  for (const r of f.rijen) {
    const h = 18;
    if (y + h > 285) { doc.addPage(); y = 16; }
    doc.setDrawColor(228, 231, 236); doc.setLineWidth(0.2); doc.line(M, y + h, W - M, y + h);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(16, 24, 40); doc.text(r.plek, kol[0] + 2, y + 7);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text(r.kant || '—', kol[1] + 2, y + 7);
    const b = await beeldData(r.beeld);
    const bw = 32; const bh = 14;
    if (b?.url) { const sc = Math.min(bw / b.w, bh / b.h); const iw = b.w * sc; const ih = b.h * sc; try { doc.addImage(b.url, b.url.startsWith('data:image/png') ? 'PNG' : 'JPEG', kol[2] + 2 + (bw - iw) / 2, y + 2 + (bh - ih) / 2, iw, ih); } catch { /* geen beeld */ } }
    else { doc.setFillColor(...rgb(r.kleur)); doc.rect(kol[2] + 2, y + 2, bw, bh, 'F'); }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); const nm = doc.splitTextToSize(r.naam, kol[4] - kol[3] - 4); doc.text(nm.slice(0, 2), kol[3] + 2, y + 6);
    if (r.n > 1) { doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(71, 84, 103); doc.text(`${r.n} doeken`, kol[3] + 2, y + 6 + Math.min(2, nm.length) * 4); doc.setTextColor(16, 24, 40); }
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.text(doc.splitTextToSize(r.maat || '', kol[5] - kol[4] - 4).slice(0, 2), kol[4] + 2, y + 7);
    doc.setDrawColor(16, 24, 40); doc.setLineWidth(0.4); doc.rect(kol[5] + 4, y + 4.5, 5, 5);
    if (isKlaar(f.it, r)) { doc.setDrawColor(6, 118, 71); doc.setLineWidth(0.8); doc.line(kol[5] + 4.8, y + 7.2, kol[5] + 6.2, y + 8.7); doc.line(kol[5] + 6.2, y + 8.7, kol[5] + 8.6, y + 5.2); }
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
