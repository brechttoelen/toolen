// Een scene als SVG (met lagen, voor scherm en Illustrator) of als PDF voor de drukker (vector, afloop, snijtekens, CMYK).
import { padSegmenten } from '../maps/svgpad';
import { vormSvg, herstart } from './svgvorm';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
export { vormSvg };
export const lagenSvg = (scene) => scene.lagen.map((l) => `<g id="${esc(l.naam)}" data-laag="${l.id}">${l.vormen.map(vormSvg).join('')}</g>`).join('\n');
// Illustrator leest <g id="..."> op het hoogste niveau als laag.
export function svgBestand(scene, { titel = '' } = {}) { const A = scene.afloop; const B = scene.b + 2 * A; const H = scene.h + 2 * A; herstart(); return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${B}mm" height="${H}mm" viewBox="${-A} ${-A} ${B} ${H}">\n<title>${esc(titel)}</title>\n${lagenSvg(scene)}\n</svg>\n`; }

// RGB naar CMYK zonder kleurprofiel: eenvoudige omrekening met zwartvervanging. Voor huisstijlkleuren geef je zelf de drukwaarden op.
export function naarCmyk(hex, tabel = {}) { const eigen = tabel?.[hex.toLowerCase()]; if (Array.isArray(eigen) && eigen.length === 4) return eigen.map((v) => Math.max(0, Math.min(100, Number(v) || 0)) / 100); const n = parseInt(hex.slice(1), 16); const r = (n >> 16) / 255; const g = ((n >> 8) & 255) / 255; const b = (n & 255) / 255; const k = 1 - Math.max(r, g, b); if (k >= 0.999) return [0, 0, 0, 1]; return [(1 - r - k) / (1 - k), (1 - g - k) / (1 - k), (1 - b - k) / (1 - k), k].map((v) => Math.round(v * 100) / 100); }
export function kleurenIn(scene) { const t = new Map(); const loop = (l) => l.forEach((v) => { if (v.klip) return loop(v.vormen); if (v.vul) t.set(v.vul.toLowerCase(), (t.get(v.vul.toLowerCase()) || 0) + 1); if (v.lijn) t.set(v.lijn.toLowerCase(), (t.get(v.lijn.toLowerCase()) || 0) + 1); return null; }); scene.lagen.forEach((l) => loop(l.vormen)); return [...t.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k); }

export async function pdfBestand(scene, { titel = '', kleur = 'rgb', cmyk = {}, snijtekens = false, stap = () => {} } = {}) {
  const { jsPDF, GState } = await import('jspdf'); const A = scene.afloop; const M = snijtekens ? 8 : 0; const X = A + M; const B = scene.b + 2 * X; const H = scene.h + 2 * X; const doc = new jsPDF({ unit: 'mm', format: [B, H], orientation: B > H ? 'landscape' : 'portrait', compress: true, putOnlyUsedFonts: true, floatPrecision: 4 });
  doc.setProperties({ title: titel, creator: 'Toolen Maps' }); const pt = 72 / 25.4; const cm = kleur === 'cmyk'; const gs = new Map(); let nu = 1;
  const op = (v) => { const q = v == null ? 1 : Math.max(0, Math.min(1, v)); if (q === nu) return; if (!gs.has(q)) gs.set(q, new GState({ opacity: q, 'stroke-opacity': q })); doc.setGState(gs.get(q)); nu = q; };
  const vul = (h) => { if (cm) doc.setFillColor(...naarCmyk(h, cmyk).map((v) => v.toFixed(3))); else doc.setFillColor(h); }; const lijn = (h) => { if (cm) doc.setDrawColor(...naarCmyk(h, cmyk).map((v) => v.toFixed(3))); else doc.setDrawColor(h); };
  const buf = (d) => { const o = []; let x = 0; let y = 0; for (const s of padSegmenten(d)) { if (s[0] === 'M') { o.push({ op: 'm', c: [s[1] + X, s[2] + X] }); [, x, y] = s; } else if (s[0] === 'L') { o.push({ op: 'l', c: [s[1] + X, s[2] + X] }); [, x, y] = s; } else if (s[0] === 'H') { [, x] = s; o.push({ op: 'l', c: [x + X, y + X] }); } else if (s[0] === 'V') { [, y] = s; o.push({ op: 'l', c: [x + X, y + X] }); } else if (s[0] === 'C') { o.push({ op: 'c', c: s.slice(1).map((v) => v + X) }); x = s[5]; y = s[6]; } else if (s[0] === 'Z') o.push({ op: 'h' }); } return o; };
  const teken = (v) => {
    if (v.klip) { doc.saveGraphicsState(); const oud = nu; doc.path(buf(v.klip)); doc.clip(); doc.discardPath(); v.vormen.forEach(teken); doc.restoreGraphicsState(); nu = oud; return; }
    if (!v.d) return; op(v.dekking); if (v.vul) vul(v.vul); if (v.lijn) { lijn(v.lijn); doc.setLineWidth(v.dikte); doc.setLineCap(v.kap === 'round' ? 'round' : 'butt'); doc.setLineJoin('round'); doc.setLineDashPattern(v.streep || [], 0); } doc.path(buf(v.d)); if (v.vul && v.lijn) (v.even ? doc.fillStrokeEvenOdd() : doc.fillStroke()); else if (v.vul) (v.even ? doc.fillEvenOdd() : doc.fill()); else doc.stroke();
  };
  // Alles binnen de afloop houden: vormen lopen op de rand door.
  doc.saveGraphicsState(); doc.rect(M, M, scene.b + 2 * A, scene.h + 2 * A, null); doc.clip(); doc.discardPath(); let i = 0;
  for (const l of scene.lagen) { stap(l.naam, i++, scene.lagen.length); await new Promise((ok) => setTimeout(ok, 0)); l.vormen.forEach(teken); }
  doc.restoreGraphicsState(); nu = null; op(1);
  if (snijtekens) { if (cm) doc.setDrawColor('1', '1', '1', '1'); else doc.setDrawColor('#000000'); doc.setLineWidth(0.09); doc.setLineDashPattern([], 0); const l = 5; const u = A + 1; for (const [x, sx] of [[X, -1], [X + scene.b, 1]]) for (const [y, sy] of [[X, -1], [X + scene.h, 1]]) { doc.line(x, y + sy * u, x, y + sy * (u + l)); doc.line(x + sx * u, y, x + sx * (u + l), y); } }
  const c = doc.getPageInfo(1).pageContext; const vak = (m) => ({ bottomLeftX: m * pt, bottomLeftY: m * pt, topRightX: (B - m) * pt, topRightY: (H - m) * pt }); c.trimBox = vak(X); c.bleedBox = vak(M); return doc;
}
// Alle tekst is contour. jsPDF meldt toch de standaardlettertypen aan, en daar struikelt de controle bij de drukker over:
// die verwijzing wordt met spaties overschreven, zodat de adressen in het bestand blijven kloppen.
export function pdfBytes(doc) { const u = new Uint8Array(doc.output('arraybuffer')); const zoek = [...'/Font <<'].map((c) => c.charCodeAt(0)); for (let i = 0; i < u.length - 8; i++) { let k = 0; while (k < 8 && u[i + k] === zoek[k]) k += 1; if (k < 8) continue; let e = i + 8; while (e < u.length - 1 && !(u[e] === 62 && u[e + 1] === 62) && e - i < 2000) e += 1; if (u[e] === 62) u.fill(32, i, e + 2); break; } return u; }
export function bewaarBestand(inhoud, naam, type) { const url = URL.createObjectURL(inhoud instanceof Blob ? inhoud : new Blob([inhoud], { type })); const a = document.createElement('a'); a.href = url; a.download = naam; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); }
// Het drukbestand van één kaart, zoals ze zelf ingesteld is.
export const bestandsnaam = (...x) => x.join(' ').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/ +/g, ' ').trim();
export async function drukBestand(scene, druk, naam, stap) { const doc = await pdfBestand(scene, { titel: naam, kleur: druk.kleur, cmyk: druk.cmyk, snijtekens: druk.snijtekens, stap }); return { naam: `${naam}${druk.kleur === 'cmyk' ? ' CMYK' : ''}.pdf`, blob: new Blob([pdfBytes(doc)], { type: 'application/pdf' }) }; }
