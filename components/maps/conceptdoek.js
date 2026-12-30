// Conceptdoek: een concept voor de grafische dienst, getekend op de echte maat van een doek.
// Bewaard in bibliotheek.eigenschappen.concept (een doek met tekenwijze 'doek'), met een voorbeeldbeeld
// in eigenschappen.beeld zodat kaart, 3D, deellink en doeken-PDF niets nieuws hoeven te kennen.
//
// concept = { v: 1, W, H (m, netto), bleed (m), achtergrond, items: [..], maten: [..] }
//   items (m, van linksboven van het netto doek):
//     vlak  { id, soort, x, y, w, h, kleur }
//     tekst { id, soort, x, y, tekst, kleur, letter: 'titel' | 'sub' | 'tekst', ch (hoofdletterhoogte m), uitlijn }
//           x is links, midden of rechts naargelang uitlijn; y is de bovenkant van de eerste regel.
//     pijl  { id, soort, x, y, w, h, kleur, richting (graden, 0 = rechts, 90 = omlaag) }
//     picto { id, soort, x, y, w, h, kleur, naam }
//   maten: [{ id, a: [x, y], b: [x, y] }] (m)
// Alles wordt eerst omgezet naar primitieven (rect, poly, cirkel, lijn, tekst) die drie tekenaars delen:
// SVG (de ontwerper), canvas (het voorbeeldbeeld) en jsPDF (de PDF voor de grafische dienst, vectoren).

export const CONCEPT_FONT = 'Helvetica, Arial, sans-serif';
export const CAP = 0.72; // hoofdletterhoogte / lettergrootte (Helvetica)
export const REGEL = 1.25; // regelafstand × lettergrootte
export const LETTERS = [
  { k: 'titel', naam: 'Titel', vet: true, ch: 0.3 },
  { k: 'sub', naam: 'Ondertitel', vet: true, ch: 0.12 },
  { k: 'tekst', naam: 'Lopende tekst', vet: false, ch: 0.06 },
];
export const letterOp = (k) => LETTERS.find((x) => x.k === k) || LETTERS[0];
export const STATUSSEN = [['concept', 'Concept'], ['grafisch', 'Bij grafische dienst'], ['definitief', 'Definitief']];
export const statusNaam = (k) => (STATUSSEN.find((x) => x[0] === k) || STATUSSEN[0])[1];
// Leesbaar tot ongeveer: 1 cm hoofdletter per 2 m afstand.
export const leesAfstand = (ch) => Math.round(ch * 200);

const r4 = (v) => Math.round(v * 10000) / 10000;
export const nieuwId = () => Math.random().toString(36).slice(2, 9);

// "340 × 173 cm" → { W: 3.4, H: 1.73 }
export function maatUit(afmeting, standaard = { W: 3.4, H: 1.73 }) {
  const m = String(afmeting || '').replace(',', '.').match(/(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*(mm|cm|m)?/i);
  if (!m) return standaard;
  const f = /^mm$/i.test(m[3] || '') ? 0.001 : /^m$/i.test(m[3] || '') ? 1 : 0.01;
  const W = Number(m[1]) * f; const H = Number(m[2]) * f;
  return W > 0.05 && H > 0.05 ? { W: r4(W), H: r4(H) } : standaard;
}
export const afmetingTekst = (W, H) => `${Math.round(W * 100)} × ${Math.round(H * 100)} cm`;
export const cm = (v) => `${Math.round(v * 1000) / 10}`.replace('.', ',');

// Kleuren van het event: de opgeslagen huisstijl, anders de eventkleur; wit en zwart altijd erbij.
export function standaardKleuren(ev, huisstijl) {
  const l = Array.isArray(huisstijl?.kleuren) && huisstijl.kleuren.length ? huisstijl.kleuren : [ev?.kleur || '#1B3A8C', '#FFC21A'];
  return [...new Set([...l, '#FFFFFF', '#101828'].map((k) => String(k).toUpperCase()))];
}

// Andere maat. mee = de inhoud schuift en schaalt mee (tekst en picto's met de kleinste factor, rond hun plaats).
export function schaalConcept(c, W, H, mee = true) {
  if (!mee) return { ...c, W, H };
  const sx = W / c.W; const sy = H / c.H; const s = Math.min(sx, sy);
  const items = (c.items || []).map((it) => {
    if (it.soort === 'tekst') return { ...it, x: r4(it.x * sx), y: r4(it.y * sy), ch: r4((Number(it.ch) || letterOp(it.letter).ch) * s) };
    if (it.soort === 'picto') { const z = Math.min(it.w, it.h) * s; const cx = (it.x + it.w / 2) * sx; const cy = (it.y + it.h / 2) * sy; return { ...it, x: r4(cx - z / 2), y: r4(cy - z / 2), w: r4(z), h: r4(z) }; }
    return { ...it, x: r4(it.x * sx), y: r4(it.y * sy), w: r4(it.w * sx), h: r4(it.h * sy) };
  });
  const maten = (c.maten || []).map((m) => ({ ...m, a: [r4(m.a[0] * sx), r4(m.a[1] * sy)], b: [r4(m.b[0] * sx), r4(m.b[1] * sy)] }));
  return { ...c, W, H, items, maten };
}

export function leegConcept(W, H, kleuren = []) {
  return { v: 1, W, H, bleed: 0.03, achtergrond: kleuren[0] || '#FFFFFF', items: [], maten: [] };
}

// ---------- Picto's (in een vak van 1 × 1) ----------
const C = (cx, cy, r) => ({ t: 'cirkel', c: [cx, cy], r });
const R = (x, y, w, h) => ({ t: 'poly', p: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]] });
const P = (...p) => ({ t: 'poly', p });
const L = (w, ...p) => ({ t: 'lijn', p, w });
const RING = (cx, cy, r, w) => ({ t: 'cirkel', c: [cx, cy], r, lijn: w });
export const PICTOS = [
  { k: 'ehbo', naam: 'EHBO', vormen: [R(0.38, 0.1, 0.24, 0.8), R(0.1, 0.38, 0.8, 0.24)] },
  { k: 'info', naam: 'Info', vormen: [C(0.5, 0.2, 0.1), R(0.4, 0.38, 0.2, 0.52)] },
  { k: 'toilet', naam: 'Toiletten', vormen: [C(0.27, 0.14, 0.09), R(0.17, 0.27, 0.2, 0.36), R(0.17, 0.6, 0.08, 0.32), R(0.29, 0.6, 0.08, 0.32), R(0.49, 0.06, 0.02, 0.88), C(0.73, 0.14, 0.09), P([0.63, 0.27], [0.83, 0.27], [0.91, 0.64], [0.55, 0.64]), R(0.65, 0.62, 0.07, 0.3), R(0.75, 0.62, 0.07, 0.3)] },
  { k: 'verboden', naam: 'Verboden', vormen: [RING(0.5, 0.5, 0.4, 0.1), L(0.1, [0.22, 0.22], [0.78, 0.78])] },
  { k: 'parking', naam: 'Parking', vormen: [R(0.24, 0.12, 0.14, 0.76), P([0.38, 0.12], [0.58, 0.12], [0.72, 0.2], [0.78, 0.33], [0.72, 0.46], [0.58, 0.54], [0.38, 0.54], [0.38, 0.42], [0.56, 0.42], [0.63, 0.38], [0.64, 0.33], [0.63, 0.28], [0.56, 0.24], [0.38, 0.24])] },
  { k: 'uitgang', naam: 'Uitgang', vormen: [L(0.06, [0.42, 0.1], [0.1, 0.1], [0.1, 0.9], [0.42, 0.9]), R(0.34, 0.45, 0.32, 0.1), P([0.62, 0.3], [0.92, 0.5], [0.62, 0.7])] },
  { k: 'water', naam: 'Water', vormen: [P([0.5, 0.06], [0.62, 0.26], [0.74, 0.46], [0.78, 0.6], [0.74, 0.74], [0.64, 0.86], [0.5, 0.9], [0.36, 0.86], [0.26, 0.74], [0.22, 0.6], [0.26, 0.46], [0.38, 0.26])] },
  { k: 'eten', naam: 'Eten', vormen: [L(0.05, [0.28, 0.08], [0.28, 0.36]), L(0.05, [0.4, 0.08], [0.4, 0.36]), L(0.05, [0.16, 0.08], [0.16, 0.36]), P([0.12, 0.34], [0.44, 0.34], [0.36, 0.48], [0.2, 0.48]), R(0.25, 0.46, 0.06, 0.46), P([0.66, 0.08], [0.78, 0.2], [0.78, 0.56], [0.7, 0.56]), R(0.68, 0.54, 0.07, 0.38)] },
  { k: 'fiets', naam: 'Fietsen', vormen: [RING(0.22, 0.66, 0.16, 0.05), RING(0.78, 0.66, 0.16, 0.05), L(0.05, [0.22, 0.66], [0.42, 0.36], [0.68, 0.36], [0.78, 0.66]), L(0.05, [0.42, 0.36], [0.52, 0.66], [0.68, 0.36]), L(0.05, [0.36, 0.26], [0.48, 0.26]), L(0.05, [0.64, 0.24], [0.68, 0.36])] },
  { k: 'rolstoel', naam: 'Rolstoel', vormen: [C(0.42, 0.12, 0.08), RING(0.42, 0.68, 0.22, 0.06), L(0.07, [0.4, 0.26], [0.44, 0.52], [0.66, 0.52], [0.78, 0.82]), L(0.06, [0.42, 0.38], [0.62, 0.38])] },
  { k: 'bus', naam: 'Bus', vormen: [P([0.16, 0.12], [0.84, 0.12], [0.86, 0.78], [0.14, 0.78]), C(0.3, 0.82, 0.08), C(0.7, 0.82, 0.08)], gaten: [R(0.22, 0.2, 0.56, 0.26), R(0.22, 0.58, 0.12, 0.08), R(0.66, 0.58, 0.12, 0.08)] },
];
export const pictoOp = (k) => PICTOS.find((x) => x.k === k) || PICTOS[0];

// ---------- Geometrie ----------
// Pijl in een vak w × h, wijzend naar rechts, dan gedraaid rond het midden.
// vorm 'knikL' / 'knikR': dunne pijl met een bocht (komt van links of rechts en draait omhoog), dan gedraaid
// (richting 270 = omhoog zoals getekend).
function knikPunten(it) {
  const { x, y, w, h } = it; const s = Math.min(w, h); const t = s * 0.065; const hw = s * 0.26; const hl = s * 0.34;
  const L = it.vorm === 'knikL'; const X = L ? x + w - hw / 2 - s * 0.04 : x + hw / 2 + s * 0.04; const Y = y + h * 0.78; const yb = y + hl; const rand = L ? x : x + w;
  const P = L ? [[X, y], [X + hw / 2, yb], [X + t / 2, yb], [X + t / 2, Y + t / 2], [rand, Y + t / 2], [rand, Y - t / 2], [X - t / 2, Y - t / 2], [X - t / 2, yb], [X - hw / 2, yb]]
    : [[X, y], [X + hw / 2, yb], [X + t / 2, yb], [X + t / 2, Y - t / 2], [rand, Y - t / 2], [rand, Y + t / 2], [X - t / 2, Y + t / 2], [X - t / 2, yb], [X - hw / 2, yb]];
  const a = (((Number(it.richting ?? 270) || 0) + 90) * Math.PI) / 180;
  const cx = x + w / 2; const cy = y + h / 2; const c = Math.cos(a); const sn = Math.sin(a);
  return P.map(([px, py]) => [cx + (px - cx) * c - (py - cy) * sn, cy + (px - cx) * sn + (py - cy) * c]);
}
export function pijlPunten(it) {
  if (it.vorm === 'knikL' || it.vorm === 'knikR') return knikPunten(it);
  const { x, y, w, h } = it; const sx = 0.55; const as = 0.4;
  const pts = [[0, (1 - as) / 2], [sx, (1 - as) / 2], [sx, 0], [1, 0.5], [sx, 1], [sx, (1 + as) / 2], [0, (1 + as) / 2]].map(([u, v]) => [x + u * w, y + v * h]);
  const a = ((Number(it.richting) || 0) * Math.PI) / 180; if (!a) return pts;
  const cx = x + w / 2; const cy = y + h / 2; const c = Math.cos(a); const s = Math.sin(a);
  return pts.map(([px, py]) => [cx + (px - cx) * c - (py - cy) * s, cy + (px - cx) * s + (py - cy) * c]);
}
export const lettergrootte = (it) => (Number(it.ch) || letterOp(it.letter).ch) / CAP;
const regels = (it) => String(it.tekst ?? '').split('\n');

// Breedte van een tekst (m), met een meter: (tekst, lettergrootte, vet) → breedte. Zonder meter een schatting.
let _meetCtx = null;
export function meetTekst(s, size, vet) {
  if (typeof document !== 'undefined') {
    if (!_meetCtx) _meetCtx = document.createElement('canvas').getContext('2d');
    _meetCtx.font = `${vet ? 'bold ' : ''}100px ${CONCEPT_FONT}`;
    return (_meetCtx.measureText(s).width / 100) * size;
  }
  return s.length * size * (vet ? 0.6 : 0.55);
}
// Kader van een item (m).
export function kaderVan(it) {
  if (it.soort !== 'tekst') return { x: it.x, y: it.y, w: it.w, h: it.h };
  const size = lettergrootte(it); const vet = letterOp(it.letter).vet; const rg = regels(it);
  const w = Math.max(0.01, ...rg.map((s) => meetTekst(s, size, vet)));
  const h = (Number(it.ch) || letterOp(it.letter).ch) + (rg.length - 1) * size * REGEL + size * 0.22;
  const x = it.uitlijn === 'midden' ? it.x - w / 2 : it.uitlijn === 'rechts' ? it.x - w : it.x;
  return { x, y: it.y, w, h };
}

// ---------- Primitieven ----------
// Elk item wordt een lijst primitieven in meter: rect, poly, cirkel (vol of ring), lijn, tekst.
export function primitieven(c, { maten = false } = {}) {
  const uit = [];
  const b = c.bleed || 0;
  uit.push({ t: 'rect', x: -b, y: -b, w: c.W + 2 * b, h: c.H + 2 * b, kleur: c.achtergrond || '#FFFFFF' });
  for (const it of c.items || []) {
    if (it.soort === 'vlak') uit.push({ t: 'rect', x: it.x, y: it.y, w: it.w, h: it.h, kleur: it.kleur });
    else if (it.soort === 'pijl') uit.push({ t: 'poly', p: pijlPunten(it), kleur: it.kleur });
    else if (it.soort === 'picto') {
      const P2 = pictoOp(it.naam); const s = Math.min(it.w, it.h); const ox = it.x + (it.w - s) / 2; const oy = it.y + (it.h - s) / 2;
      const zet = (v, kleur) => (v.t === 'cirkel' ? { t: 'cirkel', c: [ox + v.c[0] * s, oy + v.c[1] * s], r: v.r * s, lijn: v.lijn ? v.lijn * s : 0, kleur }
        : v.t === 'lijn' ? { t: 'lijn', p: v.p.map(([u, w2]) => [ox + u * s, oy + w2 * s]), w: v.w * s, kleur }
          : { t: 'poly', p: v.p.map(([u, w2]) => [ox + u * s, oy + w2 * s]), kleur });
      for (const v of P2.vormen) uit.push(zet(v, it.kleur));
      for (const v of P2.gaten || []) uit.push(zet(v, it.achter || c.achtergrond || '#FFFFFF'));
    } else if (it.soort === 'tekst') {
      const size = lettergrootte(it); const ch = Number(it.ch) || letterOp(it.letter).ch; const vet = letterOp(it.letter).vet;
      regels(it).forEach((s, i) => { if (s) uit.push({ t: 'tekst', x: it.x, y: it.y + ch + i * size * REGEL, s, size, vet, uitlijn: it.uitlijn || 'links', kleur: it.kleur }); });
    }
  }
  if (maten) for (const m of c.maten || []) uit.push({ t: 'maat', a: m.a, b: m.b });
  return uit;
}
export const maatLengte = (m) => Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]);

// ---------- Canvas (voorbeeldbeeld) ----------
export function tekenCanvas(ctx, c, schaal, { maten = false, metBleed = false } = {}) {
  const o = metBleed ? c.bleed || 0 : 0;
  ctx.save(); ctx.scale(schaal, schaal); ctx.translate(o, o);
  for (const p of primitieven(c, { maten })) {
    ctx.fillStyle = p.kleur || '#000'; ctx.strokeStyle = p.kleur || '#000';
    if (p.t === 'rect') ctx.fillRect(p.x, p.y, p.w, p.h);
    else if (p.t === 'poly') { ctx.beginPath(); p.p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill(); }
    else if (p.t === 'cirkel') { ctx.beginPath(); ctx.arc(p.c[0], p.c[1], p.lijn ? p.r - p.lijn / 2 : p.r, 0, Math.PI * 2); if (p.lijn) { ctx.lineWidth = p.lijn; ctx.stroke(); } else ctx.fill(); }
    else if (p.t === 'lijn') { ctx.lineWidth = p.w; ctx.lineCap = 'butt'; ctx.lineJoin = 'miter'; ctx.beginPath(); p.p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); }
    else if (p.t === 'tekst') { ctx.font = `${p.vet ? 'bold ' : ''}${p.size}px ${CONCEPT_FONT}`; ctx.textAlign = p.uitlijn === 'midden' ? 'center' : p.uitlijn === 'rechts' ? 'right' : 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText(p.s, p.x, p.y); }
  }
  ctx.restore();
}
// Het beeld draagt het tijdstip in zijn naam. Is het doek daarna nog gewijzigd, dan is het beeld verouderd.
// Een definitief doek met een eigen drukbestand houdt altijd zijn beeld.
export function beeldVerouderd(d) {
  const e = d?.eigenschappen; if (!e?.concept?.items || !(e.concept.W > 0) || !(e.concept.H > 0) || (e.concept_status === 'definitief' && e.bestand)) return false;
  const m = /\/(\d{13})-[^/]*$/.exec(e.beeld || ''); const t = Date.parse(d.updated_at || ''); return !!m && Number.isFinite(t) && t - Number(m[1]) > 300000;
}
// JPEG van het netto doek (zonder bleed), voor kaart, 3D en lijsten.
export async function conceptBeeld(c, maxPx = 2000) {
  const s = Math.min(maxPx / c.W, maxPx / c.H, 400);
  const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(c.W * s)); cv.height = Math.max(1, Math.round(c.H * s));
  tekenCanvas(cv.getContext('2d'), c, s);
  return new Promise((ok, nok) => cv.toBlob((b) => (b ? ok(b) : nok(new Error('Beeld maken mislukt'))), 'image/jpeg', 0.9));
}

// ---------- PDF voor de grafische dienst (vectoren, 1:10) ----------
const hex = (k) => { const m = String(k || '#000000').replace('#', ''); const v = m.length === 3 ? m.split('').map((x) => x + x).join('') : m.padEnd(6, '0'); return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)]; };
const PT_PER_MM = 72 / 25.4;
function pdfConcept(doc, c, ox, oy, k, { maten }) {
  // k = mm op papier per meter (100 bij 1:10)
  const X = (v) => ox + v * k; const Y = (v) => oy + v * k;
  const poly = (pts, stijl) => { const [x0, y0] = pts[0]; const seg = []; for (let i = 1; i < pts.length; i++) seg.push([(pts[i][0] - pts[i - 1][0]) * k, (pts[i][1] - pts[i - 1][1]) * k]); doc.lines(seg, X(x0), Y(y0), [1, 1], stijl, stijl === 'F'); };
  for (const p of primitieven(c, { maten: false })) {
    const [r, g, b] = hex(p.kleur); doc.setFillColor(r, g, b); doc.setDrawColor(r, g, b);
    if (p.t === 'rect') doc.rect(X(p.x), Y(p.y), p.w * k, p.h * k, 'F');
    else if (p.t === 'poly') poly(p.p, 'F');
    else if (p.t === 'cirkel') { if (p.lijn) { doc.setLineWidth(p.lijn * k); doc.circle(X(p.c[0]), Y(p.c[1]), (p.r - p.lijn / 2) * k, 'S'); } else doc.circle(X(p.c[0]), Y(p.c[1]), p.r * k, 'F'); }
    else if (p.t === 'lijn') { doc.setLineWidth(p.w * k); doc.setLineCap('butt'); poly(p.p, 'S'); }
    else if (p.t === 'tekst') { doc.setTextColor(r, g, b); doc.setFont('helvetica', p.vet ? 'bold' : 'normal'); doc.setFontSize(p.size * k * PT_PER_MM); doc.text(p.s, X(p.x), Y(p.y), { align: p.uitlijn === 'midden' ? 'center' : p.uitlijn === 'rechts' ? 'right' : 'left', baseline: 'alphabetic' }); }
  }
  if (maten) {
    doc.setDrawColor(219, 39, 119); doc.setTextColor(219, 39, 119); doc.setLineWidth(0.25); doc.setFont('helvetica', 'bold'); doc.setFontSize(7);
    for (const m of c.maten || []) {
      const [ax, ay] = [X(m.a[0]), Y(m.a[1])]; const [bx, by] = [X(m.b[0]), Y(m.b[1])]; doc.line(ax, ay, bx, by);
      const d = Math.hypot(bx - ax, by - ay) || 1; const nx = -(by - ay) / d * 1.5; const ny = (bx - ax) / d * 1.5;
      doc.line(ax - nx, ay - ny, ax + nx, ay + ny); doc.line(bx - nx, by - ny, bx + nx, by + ny);
      doc.text(`${cm(maatLengte(m))} cm`, (ax + bx) / 2 + nx * 1.6, (ay + by) / 2 + ny * 1.6 - 0.8, { align: 'center' });
    }
  }
}
// Snijtekens en maatkader rond het netto doek.
function pdfKader(doc, c, ox, oy, k) {
  const W = c.W * k; const H = c.H * k; const b = (c.bleed || 0) * k;
  doc.setDrawColor(0, 0, 0); doc.setLineWidth(0.2);
  for (const [x, y, sx, sy] of [[ox, oy, -1, -1], [ox + W, oy, 1, -1], [ox, oy + H, -1, 1], [ox + W, oy + H, 1, 1]]) {
    doc.line(x + sx * (b + 1), y, x + sx * (b + 6), y); doc.line(x, y + sy * (b + 1), x, y + sy * (b + 6));
  }
  doc.setTextColor(71, 84, 103); doc.setFont('helvetica', 'normal'); doc.setFontSize(8);
  doc.text(`${cm(c.W)} cm`, ox + W / 2, oy - b - 3, { align: 'center' });
  doc.text(`${cm(c.H)} cm`, ox - b - 3, oy + H / 2, { angle: 90, align: 'center' });
}
// Eén PDF: per concept een pagina zonder maten (zoals te drukken, met bleed en snijtekens) en een met maten.
// lijst = [{ naam, concept, aantal, afmeting, status }]
export async function conceptenPdf(lijst, { titel = 'Concepten', bestand = 'Concepten.pdf', k = 100, bewaar = true } = {}) {
  const { jsPDF } = await import('jspdf');
  let doc = null;
  const rand = 22;
  const nieuwBlad = (w, h) => { const f = [w, h]; const o = w > h ? 'l' : 'p'; if (!doc) doc = new jsPDF({ unit: 'mm', format: f, orientation: o, compress: true }); else doc.addPage(f, o); };
  // Overzicht
  nieuwBlad(297, 210);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.setTextColor(16, 24, 40); doc.text(titel, 15, 20);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(71, 84, 103);
  doc.text(`${lijst.length} concepten · ${lijst.reduce((s, x) => s + (x.aantal || 0), 0)} doeken · schaal 1:${Math.round(1000 / k)} · vectoren`, 15, 27);
  let y = 40; doc.setFontSize(10);
  doc.setFont('helvetica', 'bold'); doc.setTextColor(16, 24, 40); doc.text('Concept', 15, y); doc.text('Maat', 150, y); doc.text('Aantal', 205, y); doc.text('Status', 230, y); y += 7;
  doc.setFont('helvetica', 'normal');
  for (const x of lijst) { if (y > 195) { nieuwBlad(297, 210); y = 20; } doc.text(String(x.naam || 'Concept').slice(0, 70), 15, y); doc.text(afmetingTekst(x.concept.W, x.concept.H), 150, y); doc.text(String(x.aantal ?? ''), 205, y); doc.text(statusNaam(x.status), 230, y); y += 6.5; }
  for (const x of lijst) {
    const c = x.concept; const b = (c.bleed || 0) * k; const W = c.W * k + 2 * (b + rand); const H = c.H * k + 2 * (b + rand) + 10;
    for (const metMaten of [false, true]) {
      nieuwBlad(W, H); const ox = rand + b; const oy = rand + b;
      pdfConcept(doc, c, ox, oy, k, { maten: metMaten }); pdfKader(doc, c, ox, oy, k);
      doc.setTextColor(16, 24, 40); doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
      doc.text(`${x.naam || 'Concept'} · ${afmetingTekst(c.W, c.H)} · ${x.aantal ?? 0}×${metMaten ? ' · met maten (niet drukken)' : ` · bleed ${cm(c.bleed || 0)} cm`}`, rand, H - 8);
    }
  }
  if (bewaar) doc.save(bestand);
  return doc;
}
