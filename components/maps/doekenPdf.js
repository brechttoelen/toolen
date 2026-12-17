// Doekenoverzicht voor de drukker: één blad (A3 liggend) met de stelling in 3D vanuit twee kanten, elk doek
// genummerd (Doek 1, Doek 2, …), en per doek zijn vlakke vorm met de maten in mm.
// De vormen komen uit dezelfde 3D-scène als de bouwer (stelling/scene.js → doekVorm), dus wat je ziet is wat je meet.
// Maten: van staander tot staander (systeemmaat 2072 en 1036 mm), hoogtes tussen de liggers.
import { jsPDF } from 'jspdf';
import { laadPdfStijl, technischBlad, zonderVoet } from './pdfStijl';
import './pdfNaam';
import { doekVormenVan } from './StellingDrieGL';

const SOORT = { leuning: 'Op de leuning', zijkant: 'Zijkant tot de grond', band: 'Band onder het dek', onder: 'Onderste 2 m', doorgang: 'Boven een doorgang', vlak: 'Tussen liggers', dak: 'Bovenop' };
const mm = (m) => Math.round(m * 1000);
const nl = (v, d = 1) => Number(v).toLocaleString('nl-BE', { maximumFractionDigits: d });

// Punten op één lijn weglaten (binnen 2 mm).
function vereenvoudig(pts) {
  const u = pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 0.002);
  let weg = true;
  while (weg && u.length > 3) {
    weg = false;
    for (let i = 0; i < u.length; i++) {
      const a = u[(i - 1 + u.length) % u.length]; const b = u[i]; const c = u[(i + 1) % u.length];
      const opp = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])); const l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      if (opp / l < 0.002) { u.splice(i, 1); weg = true; break; }
    }
  }
  return u;
}

// Eén doek plat gelegd: x = langs de wand (m), y = hoogte boven het laagste punt (m).
//   { pts, L, H, punten: [{ s, onder, boven }], opp, schuin }
export function doekPlat(v) {
  if (v.dak) {
    const c = v.dak; const b = Math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1]); const d = Math.hypot(c[2][0] - c[1][0], c[2][1] - c[1][1]);
    return { pts: [[0, 0], [b, 0], [b, d], [0, d]], L: b, H: d, punten: [{ s: 0, onder: 0, boven: d }, { s: b, onder: 0, boven: d }], opp: b * d, schuin: false };
  }
  const s = [0]; for (let k = 1; k < v.top.length; k++) s.push(s[k - 1] + Math.hypot(v.top[k][0] - v.top[k - 1][0], v.top[k][1] - v.top[k - 1][1]));
  const zMin = Math.min(...v.bot.map((p) => p[2]));
  const punten = s.map((x, k) => ({ s: x, onder: v.bot[k][2] - zMin, boven: v.top[k][2] - zMin }));
  const pts = vereenvoudig([...punten.map((p) => [p.s, p.boven]), ...[...punten].reverse().map((p) => [p.s, p.onder])]);
  // Breekpunten: waar de boven- of onderrand van richting verandert (begin, einde en elke knik).
  const knik = punten.filter((p, k) => k === 0 || k === punten.length - 1 || pts.some((q) => Math.abs(q[0] - p.s) < 0.002 && (Math.abs(q[1] - p.boven) < 0.002 || Math.abs(q[1] - p.onder) < 0.002)));
  let opp = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i]; const b = pts[(i + 1) % pts.length]; opp += a[0] * b[1] - b[0] * a[1]; }
  const H = Math.max(...punten.map((p) => p.boven));
  return { pts, L: s[s.length - 1], H, punten: knik, opp: Math.abs(opp) / 2, schuin: punten.some((p) => Math.abs((p.boven - p.onder) - (punten[0].boven - punten[0].onder)) > 0.005 || Math.abs(p.onder - punten[0].onder) > 0.005) };
}

// Alle doeken van een stelling, genummerd in de volgorde van de bouwer: [{ nr, v, plat, soort, kant, ontwerp }].
export function doekLijst(st, doekMap = new Map()) {
  return doekVormenVan(st, doekMap).map((v) => ({ v, plat: doekPlat(v) })).filter((x) => x.plat.L > 0.05 && x.plat.H > 0.05)
    .map((x, i) => ({ ...x, nr: i + 1, soort: SOORT[x.v.soort] || 'Doek', kant: x.v.kant === 'binnen' ? 'binnenkant' : x.v.kant === 'boven' ? '' : 'buitenkant', ontwerp: x.v.voor ? doekMap.get(x.v.voor)?.naam || '' : '' }));
}

// Maatlijn met hulpstreepjes. zijde: false = horizontaal (tekst boven de lijn), 'links' / 'rechts' = verticaal met
// de tekst aan de buitenkant van de vorm.
// Gedraaide tekst gecentreerd op (x, y): jsPDF centreert zelf niet langs de gedraaide richting.
function draaiTekst(doc, tekst, x, y, graden) {
  const w = doc.getTextWidth(tekst); const t = (graden * Math.PI) / 180;
  doc.text(tekst, x - (Math.cos(t) * w) / 2, y + (Math.sin(t) * w) / 2, { angle: graden });
}
function maat(doc, a, b, tekst, zijde = false) {
  doc.setDrawColor(90, 102, 125); doc.setLineWidth(0.15); doc.line(a[0], a[1], b[0], b[1]);
  const t = 1.1;
  if (zijde) { doc.line(a[0] - t, a[1], a[0] + t, a[1]); doc.line(b[0] - t, b[1], b[0] + t, b[1]); } else { doc.line(a[0], a[1] - t, a[0], a[1] + t); doc.line(b[0], b[1] - t, b[0], b[1] + t); }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(14, 26, 51);
  if (zijde) draaiTekst(doc, tekst, a[0] + (zijde === 'rechts' ? 3.8 : -1.3), (a[1] + b[1]) / 2, 90);
  else doc.text(tekst, (a[0] + b[0]) / 2, a[1] - 1.1, { align: 'center' });
}
function bol(doc, x, y, nr, r = 3.4) {
  doc.setFillColor(198, 40, 40); doc.setDrawColor(255, 255, 255); doc.setLineWidth(0.5); doc.circle(x, y, r, 'FD');
  doc.setFont('helvetica', 'bold'); doc.setFontSize(r > 3 ? 8.5 : 7); doc.setTextColor(255, 255, 255); doc.text(String(nr), x, y + (r > 3 ? 1.05 : 0.85), { align: 'center' });
}

// Het blad zelf. beelden: [{ img (data-URL of null), plek: (doek) => [u, v] in 0..1 of null, titel }].
export async function doekenBlad({ lijst, titel, sub = '', link = '', beelden = [], voet = null, plan = null }) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a3', compress: true });
  // Technisch blad: tekenvlak links, rechts de samenvatting, de link, revisies en het titelblok.
  const S = await laadPdfStijl(plan);
  const opp = (() => { const recht = lijst.reduce((a, x) => a + x.plat.L * x.plat.H, 0); const netto = lijst.reduce((a, x) => a + x.plat.opp, 0); return Math.abs(recht - netto) > 0.05 ? `${nl(recht)} m2 te drukken (breedte x hoogte), ${nl(netto)} m2 netto` : `${nl(recht)} m2`; })();
  const { vlak, kolom } = technischBlad(doc, S, { tekening: `Doeken · ${titel}`, schaal: 'Maten in mm', formaat: 'A3 liggend', fase: sub, blad: '1 / 1' });
  zonderVoet(doc);
  const M = vlak.x + 4; const W = vlak.x + vlak.w + 4; const H = vlak.y + vlak.h + 4;
  {
    let ky = kolom.y;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(16, 24, 40); doc.text(`${lijst.length} ${lijst.length === 1 ? 'doek' : 'doeken'}`, kolom.x, ky + 3); ky += 5;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(91, 100, 114);
    for (const t of doc.splitTextToSize(opp, kolom.w)) { doc.text(t, kolom.x, ky + 3); ky += 3.6; }
    ky += 3;
    if (link) {
      try { const QR = (await import('qrcode')).default; const qr = await QR.toDataURL(link, { margin: 0, width: 240 }); doc.addImage(qr, 'PNG', kolom.x, ky, 24, 24); doc.link(kolom.x, ky, 24, 24, { url: link }); ky += 26; } catch { /* zonder QR */ }
      doc.setFontSize(7.5); doc.setTextColor(16, 24, 40); doc.textWithLink(link.includes('/d/') ? 'Bekijk de stelling in 3D (zonder login)' : 'Open de stelling in Toolen Maps', kolom.x, ky + 3, { url: link }); ky += 6;
    }
    doc.setFontSize(6.2); doc.setTextColor(91, 100, 114);
    doc.text(doc.splitTextToSize(voet || 'Maten in mm: breedte van staander tot staander (systeemmaat 2072 / 1036), hoogte tussen de liggers. Dit is de zichtbare maat; afwerking (zoom, ringen, overlap) spreek je af met de drukker.', kolom.w), kolom.x, kolom.y + kolom.h - 14);
  }

  // ---- 3D vanuit twee kanten, met de nummers op de doeken ----
  const top = vlak.y + 4; const bw = (W - 2 * M - 6) / 2; const bh = bw * (BEELD.bh / BEELD.bw);
  beelden.forEach((b, zi) => {
    const x0 = M + zi * (bw + 6);
    if (b.img) doc.addImage(b.img, 'JPEG', x0, top, bw, bh, undefined, 'FAST');
    doc.setDrawColor(227, 232, 239); doc.setLineWidth(0.2); doc.rect(x0, top, bw, bh);
    // Nummers die op elkaar zouden vallen een beetje uit elkaar schuiven.
    const gezet = [];
    for (const x of lijst) {
      const uv = b.plek?.(x); if (!uv) continue;
      let px = x0 + uv[0] * bw; let py = top + uv[1] * bh;
      for (let n = 0; n < 12 && gezet.some((g) => Math.hypot(g[0] - px, g[1] - py) < 7); n++) py -= 7.2;
      gezet.push([px, py]); bol(doc, px, py, x.nr);
    }
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(74, 90, 117); doc.text(b.titel || '', x0 + 2, top + bh - 2);
  });

  // ---- Vlakke vormen met maten ----
  // Tot 10 doeken krijgt elk doek zijn eigen tekening (zo is er geen twijfel welk doek welk is, ook bij gespiegelde
  // vormen). Bij meer staan doeken met exact dezelfde vorm één keer getekend, met alle nummers erbij.
  const groepen = []; const zelfde = new Map();
  for (const d of lijst) {
    const k = lijst.length <= 10 ? `nr${d.nr}` : d.plat.pts.map((q) => `${mm(q[0])},${mm(q[1])}`).join(';');
    if (zelfde.has(k)) zelfde.get(k).nrs.push(d.nr); else { const g = { d, nrs: [d.nr] }; zelfde.set(k, g); groepen.push(g); }
  }
  const vy = top + bh + 9; const vh = H - vy - 13; const tabelW = 104; const vw = W - 2 * M - tabelW - 6;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(14, 26, 51); doc.text('Vorm en maten per doek (mm)', M, vy - 3);
  const padL = 10; const padR = 10; const padB = 11; const padT = 11; const tussen = 5; const minB = 34;
  const leg = (sch) => {
    const plek = []; let x = 0; let y = 0; let rijH = 0;
    for (const { d } of groepen) {
      const w2 = Math.max(d.plat.L * sch, minB) + padL + padR; const h2 = d.plat.H * sch + padT + padB;
      if (x > 0 && x + w2 > vw) { x = 0; y += rijH + 2; rijH = 0; }
      plek.push({ x, y, w: w2, h: h2 }); x += w2 + tussen; rijH = Math.max(rijH, h2);
    }
    return { plek, past: y + rijH <= vh && plek.every((p) => p.w <= vw) };
  };
  let lo = 0.3; let hi = 30; for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (leg(mid).past) lo = mid; else hi = mid; }
  const sch = lo; const { plek } = leg(sch);
  doc.setLineJoin('round');
  groepen.forEach(({ d, nrs }, i) => {
    const p = plek[i]; const ox = M + p.x + padL; const oy = vy + p.y + padT + d.plat.H * sch; // linksonder van de vorm
    const P = (q) => [ox + q[0] * sch, oy - q[1] * sch];
    const pts = d.plat.pts.map(P);
    // Kop: nummer(s) in dezelfde rode bol als op het 3D-beeld, daarnaast maat en plaats.
    const ky = vy + p.y + 4; let kx = ox + 2.8;
    if (nrs.length === 1) { bol(doc, kx, ky, d.nr, 2.8); kx += 4.6; }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(14, 26, 51);
    const kopB = p.w - padL - (nrs.length === 1 ? 7.4 : 0);
    doc.text(doc.splitTextToSize(nrs.length === 1 ? `Doek ${d.nr}` : `Doek ${nrs.join(', ')} (${nrs.length}×)`, kopB)[0], nrs.length === 1 ? kx : ox, ky + 1);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5); doc.setTextColor(74, 90, 117);
    doc.text(doc.splitTextToSize([nrs.length === 1 ? [d.soort, d.kant].filter(Boolean).join(', ') : d.soort, nrs.length === 1 ? d.ontwerp : ''].filter(Boolean).join(' · '), p.w - padL)[0] || '', ox, ky + 5.2);
    // Vorm
    doc.setFillColor(252, 228, 228); doc.setDrawColor(198, 40, 40); doc.setLineWidth(0.3);
    doc.lines(pts.slice(1).map((q, k) => [q[0] - pts[k][0], q[1] - pts[k][1]]), pts[0][0], pts[0][1], [1, 1], 'FD', true);
    // Het nummer ook groot in de vorm zelf (als er plaats is).
    if (nrs.length === 1 && d.plat.punten.length === 2 && d.plat.L * sch > 16 && d.plat.H * sch > 10) {
      const zw = pts.reduce((a, q) => [a[0] + q[0] / pts.length, a[1] + q[1] / pts.length], [0, 0]);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(Math.min(20, d.plat.H * sch * 1.1)); doc.setTextColor(232, 170, 170); doc.text(String(d.nr), zw[0], zw[1] + 2, { align: 'center' });
    }
    // Breedtes onderaan: per stuk tussen twee knikken, en het totaal als er meer dan één stuk is.
    const ks = d.plat.punten.map((q) => q.s);
    for (let k = 0; k < ks.length - 1; k++) if (ks[k + 1] - ks[k] > 0.01) maat(doc, [ox + ks[k] * sch, oy + 4.5], [ox + ks[k + 1] * sch, oy + 4.5], String(mm(ks[k + 1] - ks[k])));
    if (ks.length > 2) maat(doc, [ox, oy + 9], [ox + d.plat.L * sch, oy + 9], String(mm(d.plat.L)));
    // Hoogtes: links en rechts (waar het doek hoogte heeft), en binnenin op een knik.
    const hVan = (q) => q.boven - q.onder; const laatste = d.plat.punten.length - 1;
    d.plat.punten.forEach((q, k) => {
      const h = hVan(q); if (h < 0.01) return;
      if (k === 0) maat(doc, [ox - 4.5, oy - q.onder * sch], [ox - 4.5, oy - q.boven * sch], String(mm(h)), 'links');
      else if (k === laatste) { if (Math.abs(h - hVan(d.plat.punten[0])) > 0.005 || d.plat.schuin) maat(doc, [ox + q.s * sch + 4.5, oy - q.onder * sch], [ox + q.s * sch + 4.5, oy - q.boven * sch], String(mm(h)), 'rechts'); }
      else { doc.setDrawColor(198, 40, 40); doc.setLineWidth(0.15); doc.setLineDashPattern([0.8, 0.8], 0); doc.line(ox + q.s * sch, oy - q.onder * sch, ox + q.s * sch, oy - q.boven * sch); doc.setLineDashPattern([], 0); if (Math.abs(h - hVan(d.plat.punten[0])) > 0.005 && Math.abs(h - hVan(d.plat.punten[laatste])) > 0.005) { doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.setTextColor(14, 26, 51); draaiTekst(doc, String(mm(h)), ox + q.s * sch - 1, oy - q.onder * sch - 1 - doc.getTextWidth(String(mm(h))) / 2, 90); } }
    });
    // Schuine zijden: de echte lengte langs de rand (aan de buitenkant van de vorm).
    const zwm = d.plat.pts.reduce((a, q) => [a[0] + q[0] / d.plat.pts.length, a[1] + q[1] / d.plat.pts.length], [0, 0]);
    d.plat.pts.forEach((a, k) => {
      let b = d.plat.pts[(k + 1) % d.plat.pts.length]; let a2 = a;
      if (Math.abs(a[0] - b[0]) < 0.005 || Math.abs(a[1] - b[1]) < 0.005) return;
      if (a2[0] > b[0]) [a2, b] = [b, a2];
      const len = Math.hypot(b[0] - a2[0], b[1] - a2[1]); if (len * sch < 14) return;
      const mid = [(a2[0] + b[0]) / 2, (a2[1] + b[1]) / 2]; let nx = -(b[1] - a2[1]) / len; let ny = (b[0] - a2[0]) / len; // normaal (omhoog)
      // De tekst staat binnen de vorm, vlak tegen de schuine rand (zo botst ze niet met de kop of de maatlijnen).
      const naarBuiten = (mid[0] - zwm[0]) * nx + (mid[1] - zwm[1]) * ny >= 0; const af = naarBuiten ? -3.4 : 1.2;
      const [tx, ty] = P([mid[0] + (nx * af) / sch, mid[1] + (ny * af) / sch]);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(14, 26, 51);
      draaiTekst(doc, `${mm(len)} schuin`, tx, ty, (Math.atan2(b[1] - a2[1], b[0] - a2[0]) * 180) / Math.PI);
    });
  });

  // ---- Tabel ----
  const tx = W - M - tabelW; let ty = vy + 1;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(74, 90, 117);
  doc.text('Nr', tx, ty); doc.text('Breedte × hoogte', tx + 8, ty); doc.text('m2 (B x H)', tx + 40, ty); doc.text('netto', tx + 57, ty); doc.text('Plaats · ontwerp', tx + 68, ty);
  doc.setDrawColor(227, 232, 239); doc.setLineWidth(0.2); doc.line(tx, ty + 1.5, W - M, ty + 1.5); ty += 5.5;
  const stap = Math.min(5.2, (vh - 8) / lijst.length);
  doc.setFontSize(Math.max(5, Math.min(7.5, stap * 1.9)));
  for (const d of lijst) {
    doc.setFont('helvetica', 'bold'); doc.setTextColor(198, 40, 40); doc.text(String(d.nr), tx, ty);
    doc.setTextColor(14, 26, 51); doc.text(`${mm(d.plat.L)} × ${mm(d.plat.H)}${d.plat.schuin ? ' schuin' : ''}`, tx + 8, ty);
    // m2: de rechthoek breedte x hoogte (wat de drukker drukt en aanrekent); netto enkel als de vorm kleiner is.
    doc.setFont('helvetica', 'bold'); doc.text(nl(d.plat.L * d.plat.H, 2), tx + 40, ty);
    doc.setFont('helvetica', 'normal'); if (Math.abs(d.plat.L * d.plat.H - d.plat.opp) > 0.005) doc.text(nl(d.plat.opp, 2), tx + 57, ty);
    doc.setTextColor(74, 90, 117); doc.text(doc.splitTextToSize([d.soort, d.kant, d.ontwerp].filter(Boolean).join(' · '), tabelW - 68)[0], tx + 68, ty);
    ty += stap;
  }

  return doc;
}
const BEELD = { bw: (420 - 20 - 6) / 2, bh: 108 };

// titel, sub: kop van het blad. link: adres van de stelling (komt er als tekst en QR-code op).
export async function doekenPdf({ st, doekMap = new Map(), titel, sub = '', link = '', bestand }) {
  const lijst = doekLijst(st, doekMap);
  if (!lijst.length) throw new Error('Er hangen nog geen doeken op deze stelling.');
  const T = await import('three');
  const { wereld, omkader, standpunt, stellingGroep } = await import('./StellingDrieGL');
  const rend = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); rend.setPixelRatio(1); rend.outputColorSpace = T.SRGBColorSpace; rend.shadowMap.enabled = true; rend.shadowMap.type = T.PCFSoftShadowMap;
  try {
    const groep = await stellingGroep(T, st, doekMap);
    const w3 = wereld(T); for (const o of w3.scene.children.filter((x) => x.name === 'raster')) w3.scene.remove(o); /* geen raster op papier */ w3.scene.add(groep); const { c, r } = omkader(T, w3, groep);
    const { bw, bh } = BEELD; const px = 1500; const py = Math.round((px * bh) / bw);
    const zichten = [[35, 24], [215, 24]];
    // Elk doek krijgt zijn nummer in het beeld waar je er het best op kijkt (binnenkant: het andere beeld).
    const kijk = zichten.map(([hoek]) => { const t = (hoek * Math.PI) / 180; return [Math.sin(t), -Math.cos(t)]; });
    const beste = new Map(lijst.map((x) => { if (x.v.dak) return [x.nr, 0]; const d = kijk.map((k) => x.v.n[0] * k[0] + x.v.n[1] * k[1]); return [x.nr, d[1] > d[0] ? 1 : 0]; }));
    const beelden = zichten.map(([hoek, kantel], zi) => {
      const cam = new T.PerspectiveCamera(30, bw / bh, 0.1, 2000); standpunt(cam, c, r, hoek, kantel, 0.6); cam.updateMatrixWorld();
      rend.setSize(px, py, false); rend.render(w3.scene, cam);
      return { img: rend.domElement.toDataURL('image/jpeg', 0.9), titel: zi === 0 ? 'Aanzicht 1' : 'Aanzicht 2 (andere kant)', plek: (x) => {
        if (beste.get(x.nr) !== zi) return null;
        const p3 = x.v.dak ? x.v.dak : [...x.v.top, ...x.v.bot];
        const m = p3.reduce((a, p) => [a[0] + p[0] / p3.length, a[1] + p[1] / p3.length, a[2] + p[2] / p3.length], [0, 0, 0]);
        const v = new T.Vector3(m[0], m[2], -m[1]).project(cam);
        return v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1 ? null : [(v.x + 1) / 2, (1 - v.y) / 2];
      } };
    });
    const doc = await doekenBlad({ lijst, titel, sub, link, beelden });
    w3.scene.traverse((o) => { o.geometry?.dispose?.(); });
    doc.save(bestand || `doeken ${String(titel).replace(/[^\w\- ]+/g, '').trim() || 'stelling'}.pdf`);
  } finally { rend.dispose(); }
}

// Doekenblad voor de andere bouwers (truss, wand, tent): rechthoekige doeken.
//   doeken: [{ L, H (m), soort, kant, ontwerp, midden: [x, y, z] | null, n: [nx, ny] | null }]
//   maakGroep(T): de 3D-groep (zelfde assen als de bouwer: z omhoog). midden zet het nummer op het beeld.
export async function doekenPdfVlak({ doeken = [], maakGroep, titel, sub = '', voet = 'Maten in mm: de zichtbare maat van het doek. Afwerking (zoom, ringen, overlap) spreek je af met de drukker.', bestand }) {
  const lijst = doeken.filter((d) => d.L > 0.05 && d.H > 0.05).map((d, i) => ({ nr: i + 1, v: {}, bron: d, soort: d.soort || 'Doek', kant: d.kant || '', ontwerp: d.ontwerp || '',
    // top: [[s, hoogte], …] = een bovenrand die niet vlak is (bv. een puntgevel); anders een rechthoek.
    plat: d.top?.length > 1
      ? { pts: [[0, 0], [d.L, 0], ...[...d.top].reverse()], L: d.L, H: d.H, punten: d.top.map(([s2, h]) => ({ s: s2, onder: 0, boven: h })), opp: d.top.slice(1).reduce((a, q, k) => a + ((q[1] + d.top[k][1]) / 2) * (q[0] - d.top[k][0]), 0), schuin: true }
      : { pts: [[0, 0], [d.L, 0], [d.L, d.H], [0, d.H]], L: d.L, H: d.H, punten: [{ s: 0, onder: 0, boven: d.H }, { s: d.L, onder: 0, boven: d.H }], opp: d.L * d.H, schuin: false } }));
  if (!lijst.length) throw new Error('Er hangen nog geen doeken.');
  const T = await import('three');
  const { wereld, omkader, standpunt } = await import('./StellingDrieGL');
  const { sfeer, zonLaag } = await import('./TentDrieGL');
  const rend = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); rend.setPixelRatio(1); rend.outputColorSpace = T.SRGBColorSpace; rend.shadowMap.enabled = true; rend.shadowMap.type = T.PCFSoftShadowMap;
  try {
    const groep = await maakGroep(T);
    const w3 = wereld(T); for (const o of w3.scene.children.filter((x) => x.name === 'raster')) w3.scene.remove(o);
    await sfeer(T, rend, w3); w3.scene.add(groep); const { c, r } = omkader(T, w3, groep); zonLaag(w3, c, r);
    // Beelden laden (doeken met een ontwerp) voor we de foto nemen.
    await new Promise((ok) => setTimeout(ok, 900));
    const { bw, bh } = BEELD; const px = 1500; const py = Math.round((px * bh) / bw);
    const zichten = [[35, 24], [215, 24]];
    const kijk = zichten.map(([hoek]) => { const t = (hoek * Math.PI) / 180; return [Math.sin(t), -Math.cos(t)]; });
    const beste = new Map(lijst.map((x) => { const n = x.bron.n; if (!n) return [x.nr, 0]; const d = kijk.map((k) => n[0] * k[0] + n[1] * k[1]); return [x.nr, d[1] > d[0] ? 1 : 0]; }));
    const beelden = zichten.map(([hoek, kantel], zi) => {
      const cam = new T.PerspectiveCamera(30, bw / bh, 0.1, 2000); standpunt(cam, c, r, hoek, kantel, 0.6); cam.updateMatrixWorld();
      rend.setSize(px, py, false); rend.render(w3.scene, cam);
      return { img: rend.domElement.toDataURL('image/jpeg', 0.9), titel: zi === 0 ? 'Aanzicht 1' : 'Aanzicht 2 (andere kant)', plek: (x) => {
        const m = x.bron.midden; if (!m || beste.get(x.nr) !== zi) return null;
        const v = new T.Vector3(m[0], m[2], -m[1]).project(cam);
        return v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1 ? null : [(v.x + 1) / 2, (1 - v.y) / 2];
      } };
    });
    const doc = await doekenBlad({ lijst, titel, sub, beelden, voet });
    w3.scene.traverse((o) => { o.geometry?.dispose?.(); });
    doc.save(bestand || `doeken ${String(titel).replace(/[^\w\- ]+/g, '').trim() || 'bouwer'}.pdf`);
  } finally { rend.dispose(); }
}
