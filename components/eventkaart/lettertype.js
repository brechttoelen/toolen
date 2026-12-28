// Lettertypen voor de eventkaart. Alle tekst wordt als contour getekend: op het scherm, in de SVG en in de PDF
// staat dus exact hetzelfde, en de drukker heeft geen lettertypen nodig.
import opentype from 'opentype.js';
import { kubisch } from './kubisch';

const MAP = '/fonts/kaart/';
export const FAMILIES = [
  { id: 'montserrat', naam: 'Montserrat', gewichten: [400, 500, 600, 700, 800], cursief: [500, 600, 700] },
  { id: 'barlowcondensed', naam: 'Barlow Condensed', gewichten: [500, 600, 700], cursief: [] },
];
const geladen = new Map(); const bezig = new Map(); const eigen = new Map(); // eigen: id → { naam, url }
export function zetEigenLettertypen(lijst) { for (const l of lijst || []) eigen.set(l.id, l); }
export const alleFamilies = () => [...FAMILIES, ...[...eigen.values()].map((l) => ({ id: l.id, naam: l.naam, gewichten: [400], cursief: [], eigen: true }))];
export function sleutelVan(familie, gewicht = 600, cursief = false) {
  if (eigen.has(familie)) return familie; const f = FAMILIES.find((x) => x.id === familie) || FAMILIES[0]; const uit = cursief && f.cursief.length ? f.cursief : f.gewichten; const g = uit.reduce((a, b) => (Math.abs(b - gewicht) < Math.abs(a - gewicht) ? b : a)); return `${f.id}-${g}${cursief && f.cursief.length ? '-cursief' : ''}`;
}
export function zetLettertype(sleutel, buffer) { geladen.set(sleutel, opentype.parse(buffer)); }
export async function laadLettertypen(sleutels) {
  await Promise.all([...new Set(sleutels)].map(async (s) => {
    if (geladen.has(s)) return; if (!bezig.has(s)) bezig.set(s, (async () => { const url = eigen.get(s)?.url || `${MAP}${s}.woff`; const r = await fetch(url); if (!r.ok) throw new Error(`Lettertype ${s} is niet geladen`); zetLettertype(s, await r.arrayBuffer()); })().finally(() => bezig.delete(s)));
    await bezig.get(s);
  }));
}
const letter = (familie, gewicht, cursief) => geladen.get(sleutelVan(familie, gewicht, cursief)) || geladen.get('montserrat-600') || [...geladen.values()][0] || null;
// Zit elk teken in het lettertype? Eigen lettertypen missen soms accenten.
export function ontbrekend(tekst, familie, gewicht, cursief) { const f = letter(familie, gewicht, cursief); return f ? [...new Set([...String(tekst || '')].filter((c) => c.trim() && f.charToGlyphIndex(c) === 0))].join('') : ''; }
export function tekstBreedte(tekst, { familie, gewicht, cursief, grootte, spatie = 0 }) { const f = letter(familie, gewicht, cursief); if (!f) return 0; const t = String(tekst); return f.getAdvanceWidth(t, grootte) + spatie * Math.max(0, t.length - 1); }

const g = (n) => { const s = n.toFixed(3); return s.replace(/\.?0+$/, '') || '0'; };
// Tekst als pad (mm). anker: 'start' | 'midden' | 'eind'; y = midden van de hoofdletters.
export function tekstPad(tekst, x, y, { familie = 'montserrat', gewicht = 600, cursief = false, grootte = 3, anker = 'midden', hoek = 0, spatie = 0, regel = 1.18 } = {}) {
  const f = letter(familie, gewicht, cursief); if (!f || tekst == null || tekst === '') return { d: '', b: 0, h: 0 };
  const regels = String(tekst).split('\n'); const kap = ((f.tables.os2?.sCapHeight || f.ascender * 0.72) / f.unitsPerEm) * grootte; const c = Math.cos((hoek * Math.PI) / 180); const s = Math.sin((hoek * Math.PI) / 180); let d = ''; let breed = 0;
  regels.forEach((r, i) => {
    const b = tekstBreedte(r, { familie, gewicht, cursief, grootte, spatie }); breed = Math.max(breed, b); let px = anker === 'midden' ? -b / 2 : anker === 'eind' ? -b : 0; const py = (i - (regels.length - 1) / 2) * grootte * regel + kap / 2;
    const P = (a, q) => { const X = a; const Y = q; return `${g(x + X * c - Y * s)} ${g(y + X * s + Y * c)}`; };
    const glyphs = f.stringToGlyphs(r); const sch = grootte / f.unitsPerEm;
    glyphs.forEach((gl, k) => {
      for (const o of gl.getPath(px, py, grootte).commands) { if (o.type === 'M') d += `M${P(o.x, o.y)}`; else if (o.type === 'L') d += `L${P(o.x, o.y)}`; else if (o.type === 'C') d += `C${P(o.x1, o.y1)} ${P(o.x2, o.y2)} ${P(o.x, o.y)}`; else if (o.type === 'Q') d += `Q${P(o.x1, o.y1)} ${P(o.x, o.y)}`; else if (o.type === 'Z') d += 'Z'; }
      px += (gl.advanceWidth || 0) * sch + spatie; if (k < glyphs.length - 1) px += f.getKerningValue(gl, glyphs[k + 1]) * sch;
    });
  });
  // Q naar C: PDF kent enkel kubische bezierkrommen.
  return { d: kubisch(d), b: breed, h: regels.length * grootte * regel };
}
export { kubisch };
