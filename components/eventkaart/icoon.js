// Iconen voor de eventkaart: elke SVG wordt teruggebracht tot paden in een vak van 100 bij 100, met een rol:
// 'teken' (het beeld zelf), 'gat' (uitsparing in de kleur van de achtergrond) of 'eigen' (vaste kleur uit het bestand).
import { padSegmenten } from '../maps/svgpad';
import { kubisch } from './kubisch';

const g = (n) => { const s = n.toFixed(2); return s.includes('.') ? s.replace(/\.?0+$/, '') : s; };
const maal = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
// Pad verplaatsen en schalen: matrix [a, b, c, d, e, f].
export function zetPad(d, M) {
  const p = (x, y) => `${g(M[0] * x + M[2] * y + M[4])} ${g(M[1] * x + M[3] * y + M[5])}`; let x = 0; let y = 0; let o = '';
  for (const s of padSegmenten(d)) { const k = s[0]; if (k === 'Z') { o += 'Z'; continue; } if (k === 'H') { x = s[1]; o += `L${p(x, y)}`; continue; } if (k === 'V') { y = s[1]; o += `L${p(x, y)}`; continue; } const a = s.slice(1); let r = ''; for (let i = 0; i < a.length; i += 2) r += `${i ? ' ' : ''}${p(a[i], a[i + 1])}`; o += k + r; x = a[a.length - 2]; y = a[a.length - 1]; }
  return kubisch(o);
}
export function kaderPad(d) { let a = Infinity; let b = Infinity; let c = -Infinity; let e = -Infinity; let x = 0; let y = 0; for (const s of padSegmenten(d)) { if (s[0] === 'Z') continue; if (s[0] === 'H') x = s[1]; else if (s[0] === 'V') y = s[1]; else { for (let i = 1; i < s.length; i += 2) { a = Math.min(a, s[i]); c = Math.max(c, s[i]); b = Math.min(b, s[i + 1]); e = Math.max(e, s[i + 1]); } x = s[s.length - 2]; y = s[s.length - 1]; } a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); e = Math.max(e, y); } return [a, b, c, e]; }

const NAMEN = { black: '#000000', white: '#ffffff', red: '#ff0000', blue: '#0000ff', green: '#008000', currentcolor: '#000000' };
export function kleurHex(k) {
  if (!k) return null; const s = String(k).trim().toLowerCase(); if (s === 'none' || s === 'transparent') return 'none'; if (NAMEN[s]) return NAMEN[s]; let m = s.match(/^#([0-9a-f]{3})$/); if (m) return `#${[...m[1]].map((c) => c + c).join('')}`; if (/^#[0-9a-f]{6}/.test(s)) return s.slice(0, 7);
  m = s.match(/^rgba?\(([^)]+)\)/); if (m) return `#${m[1].split(/[\s,/]+/).filter(Boolean).slice(0, 3).map((v) => Math.max(0, Math.min(255, Math.round(v.endsWith('%') ? parseFloat(v) * 2.55 : Number(v)))).toString(16).padStart(2, '0')).join('')}`; return null;
}
export const licht = (hex) => { const n = parseInt(String(hex).slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
function matrix(t) { let M = [1, 0, 0, 1, 0, 0]; for (const [, f, a] of String(t || '').matchAll(/(\w+)\(([^)]*)\)/g)) { const v = a.trim().split(/[\s,]+/).map(Number); const r = ((v[0] || 0) * Math.PI) / 180; const T = f === 'matrix' ? v : f === 'translate' ? [1, 0, 0, 1, v[0], v[1] || 0] : f === 'scale' ? [v[0], 0, 0, v[1] ?? v[0], 0, 0] : f === 'rotate' ? maal(maal([1, 0, 0, 1, v[1] || 0, v[2] || 0], [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]), [1, 0, 0, 1, -(v[1] || 0), -(v[2] || 0)]) : null; if (T && T.every(Number.isFinite)) M = maal(M, T); } return M; }
const attrs = (s) => Object.fromEntries([...s.matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)].map((m) => [m[1], m[3] ?? m[4] ?? '']));
const cirkelPad = (cx, cy, rx, ry = rx) => { const k = 0.5522847; return `M${g(cx + rx)} ${g(cy)}C${g(cx + rx)} ${g(cy + ry * k)} ${g(cx + rx * k)} ${g(cy + ry)} ${g(cx)} ${g(cy + ry)}C${g(cx - rx * k)} ${g(cy + ry)} ${g(cx - rx)} ${g(cy + ry * k)} ${g(cx - rx)} ${g(cy)}C${g(cx - rx)} ${g(cy - ry * k)} ${g(cx - rx * k)} ${g(cy - ry)} ${g(cx)} ${g(cy - ry)}C${g(cx + rx * k)} ${g(cy - ry)} ${g(cx + rx)} ${g(cy - ry * k)} ${g(cx + rx)} ${g(cy)}Z`; };
export { cirkelPad };
export const vakPad = (x, y, b, h, r = 0) => { const q = Math.max(0, Math.min(r, b / 2, h / 2)); if (!q) return `M${g(x)} ${g(y)}L${g(x + b)} ${g(y)}L${g(x + b)} ${g(y + h)}L${g(x)} ${g(y + h)}Z`; const k = q * 0.4477; return `M${g(x + q)} ${g(y)}L${g(x + b - q)} ${g(y)}C${g(x + b - k)} ${g(y)} ${g(x + b)} ${g(y + k)} ${g(x + b)} ${g(y + q)}L${g(x + b)} ${g(y + h - q)}C${g(x + b)} ${g(y + h - k)} ${g(x + b - k)} ${g(y + h)} ${g(x + b - q)} ${g(y + h)}L${g(x + q)} ${g(y + h)}C${g(x + k)} ${g(y + h)} ${g(x)} ${g(y + h - k)} ${g(x)} ${g(y + h - q)}L${g(x)} ${g(y + q)}C${g(x)} ${g(y + k)} ${g(x + k)} ${g(y)} ${g(x + q)} ${g(y)}Z`; };
function vormPad(tag, a) {
  const n = (k, s = 0) => (a[k] == null ? s : parseFloat(a[k]) || 0);
  if (tag === 'path') return a.d || ''; if (tag === 'circle') return n('r') > 0 ? cirkelPad(n('cx'), n('cy'), n('r')) : ''; if (tag === 'ellipse') return cirkelPad(n('cx'), n('cy'), n('rx'), n('ry')); if (tag === 'rect') return n('width') > 0 && n('height') > 0 ? vakPad(n('x'), n('y'), n('width'), n('height'), n('rx', n('ry'))) : ''; if (tag === 'line') return `M${n('x1')} ${n('y1')}L${n('x2')} ${n('y2')}`;
  if (tag === 'polygon' || tag === 'polyline') { const v = String(a.points || '').trim().split(/[\s,]+/).map(Number); if (v.length < 4) return ''; let d = ''; for (let i = 0; i + 1 < v.length; i += 2) d += `${i ? 'L' : 'M'}${v[i]} ${v[i + 1]}`; return d + (tag === 'polygon' ? 'Z' : ''); } return '';
}
// Ruwe vormen uit een SVG-tekst, met kleur en lijn. Scripts, beelden en links worden genegeerd: enkel paden blijven over.
export function leesSvgVormen(tekst) {
  const schoon = String(tekst).replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|foreignObject|image|metadata|title|desc)[\s\S]*?<\/\1>/gi, ''); const klas = {};
  for (const [, css] of schoon.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) for (const [, sel, r] of css.replace(/<!\[CDATA\[|\]\]>/g, '').matchAll(/([^{}]+)\{([^}]*)\}/g)) for (const s of sel.split(',')) { const c = s.trim().replace(/^\./, ''); klas[c] = { ...(klas[c] || {}), ...Object.fromEntries(r.split(';').map((x) => x.split(':').map((q) => q.trim())).filter((x) => x.length === 2)) }; }
  const uit = []; const stapel = [{ M: [1, 0, 0, 1, 0, 0], fill: '#000000', stroke: 'none', dikte: 1, op: 1, weg: false }]; let vb = null;
  for (const m of schoon.matchAll(/<(\/)?([a-zA-Z][\w:-]*)([^>]*?)(\/)?>/g)) {
    const [, eind, tagR, rest, zelf] = m; const tag = tagR.replace(/^svg:/, ''); if (eind) { if (['g', 'svg', 'a', 'defs', 'clipPath', 'mask', 'symbol', 'pattern', 'linearGradient', 'radialGradient'].includes(tag) && stapel.length > 1) stapel.pop(); continue; }
    const a = attrs(rest); const st = { ...(String(a.class || '').split(/\s+/).reduce((t, c) => ({ ...t, ...(klas[c] || {}) }), {})), ...Object.fromEntries(String(a.style || '').split(';').map((x) => x.split(':').map((q) => q.trim())).filter((x) => x.length === 2)) }; const P = stapel[stapel.length - 1]; const w = (k) => st[k] ?? a[k];
    const s = { M: a.transform ? maal(P.M, matrix(a.transform)) : P.M, fill: kleurHex(w('fill')) ?? P.fill, stroke: kleurHex(w('stroke')) ?? P.stroke, dikte: w('stroke-width') != null ? parseFloat(w('stroke-width')) : P.dikte, op: P.op * (w('opacity') != null ? parseFloat(w('opacity')) : 1), even: (w('fill-rule') || '') ? w('fill-rule') === 'evenodd' : P.even, weg: P.weg || w('display') === 'none' || w('visibility') === 'hidden' };
    if (tag === 'svg') { const v = String(a.viewBox || '').trim().split(/[\s,]+/).map(Number); vb = v.length === 4 && v[2] > 0 ? v : vb || [0, 0, parseFloat(a.width) || 100, parseFloat(a.height) || 100]; }
    if (['g', 'svg', 'a', 'defs', 'clipPath', 'mask', 'symbol', 'pattern', 'linearGradient', 'radialGradient'].includes(tag)) { if (!zelf) stapel.push({ ...s, weg: s.weg || !['g', 'svg', 'a'].includes(tag) }); continue; }
    if (s.weg || s.op < 0.02) continue; const d = vormPad(tag, a); if (!d) continue; const schaal = Math.sqrt(Math.abs(s.M[0] * s.M[3] - s.M[1] * s.M[2])) || 1; const pad = zetPad(d, s.M);
    if (s.fill !== 'none') uit.push({ d: pad, kleur: s.fill, ...(s.even ? { even: true } : {}) }); if (s.stroke !== 'none' && s.dikte > 0) uit.push({ d: pad, kleur: s.stroke, lijn: s.dikte * schaal });
  }
  return { vb: vb || [0, 0, 100, 100], vormen: uit };
}
// Van ruwe vormen naar een icoon. Een donkere of gekleurde schijf (of vlak) die het hele vak vult, is de achtergrond
// en krijgt later de kleur die je kiest; lichte vormen erop zijn het teken.
export function maakIcoon({ vb, vormen }, { eigenKleuren = false } = {}) {
  let V = vormen.map((v) => ({ ...v, k: kaderPad(v.d) })).filter((v) => Number.isFinite(v.k[0])); if (!V.length) return null; const groot = (v) => (v.k[2] - v.k[0]) * (v.k[3] - v.k[1]);
  // Witte vlakken achteraan die groter zijn dan de rest: papier, weglaten.
  while (V.length > 1 && !V[0].lijn && licht(V[0].kleur) > 0.96 && V.slice(1).every((v) => groot(v) <= groot(V[0]) * 1.02) && V[1].kleur !== V[0].kleur && licht(V[1].kleur) < 0.96) V = V.slice(1);
  const achter = V.length > 1 && !V[0].lijn && licht(V[0].kleur) < 0.75 && V.slice(1).some((v) => licht(v.kleur) > 0.75) && V.slice(1).every((v) => v.k[0] >= V[0].k[0] - groot(V[0]) ** 0.5 * 0.2 && v.k[2] <= V[0].k[2] + groot(V[0]) ** 0.5 * 0.2) ? V[0] : null;
  const rest = achter ? V.slice(1) : V; const k = achter ? achter.k : V.reduce((t, v) => [Math.min(t[0], v.k[0]), Math.min(t[1], v.k[1]), Math.max(t[2], v.k[2]), Math.max(t[3], v.k[3])], [Infinity, Infinity, -Infinity, -Infinity]);
  const maat = Math.max(k[2] - k[0], k[3] - k[1]) || Math.max(vb[2], vb[3]) || 1; const vak = achter ? 100 : eigenKleuren ? 100 : 62; const f = vak / maat; const M = [f, 0, 0, f, 50 - ((k[0] + k[2]) / 2) * f, 50 - ((k[1] + k[3]) / 2) * f];
  const uit = (eigenKleuren ? V : rest.filter((v) => !(achter && !v.lijn && licht(v.kleur) <= 0.75 && groot(v) > groot(achter) * 0.9))).map((v) => ({ d: zetPad(v.d, M), rol: eigenKleuren ? 'eigen' : achter && licht(v.kleur) <= 0.75 ? 'gat' : 'teken', ...(eigenKleuren ? { kleur: v.kleur } : {}), ...(v.even && !v.lijn ? { even: true } : {}), ...(v.lijn ? { lijn: Math.round(v.lijn * f * 100) / 100 } : {}) }));
  return uit.length ? uit : null;
}

// Een icoon tekenen: middelpunt x, y en maat in mm. achter: 'rond' | 'vierkant' | 'afgerond' | 'druppel' | 'geen'.
export function icoonVormen(vormen, x, y, maat, { kleur = '#124c8c', teken = '#ffffff', achter = 'rond', ring = 0.55, ringKleur = '#ffffff' } = {}) {
  const uit = []; const r = maat / 2; const f = maat / 100; const heleEigen = (vormen || []).length && vormen.every((v) => v.rol === 'eigen');
  const vak = (R) => (achter === 'rond' ? cirkelPad(x, y, R) : achter === 'druppel' ? `M${g(x)} ${g(y + R * 1.42)}C${g(x - R * 0.35)} ${g(y + R * 1.05)} ${g(x - R)} ${g(y + R * 0.62)} ${g(x - R)} ${g(y)}C${g(x - R)} ${g(y - R * 0.552)} ${g(x - R * 0.552)} ${g(y - R)} ${g(x)} ${g(y - R)}C${g(x + R * 0.552)} ${g(y - R)} ${g(x + R)} ${g(y - R * 0.552)} ${g(x + R)} ${g(y)}C${g(x + R)} ${g(y + R * 0.62)} ${g(x + R * 0.35)} ${g(y + R * 1.05)} ${g(x)} ${g(y + R * 1.42)}Z` : vakPad(x - R, y - R, 2 * R, 2 * R, achter === 'afgerond' ? R * 0.42 : 0));
  if (achter !== 'geen' && !(heleEigen && achter === 'rond' && vormen.length > 0 && vormen[0].vol)) { if (ring > 0) uit.push({ d: vak(r + ring), vul: ringKleur }); uit.push({ d: vak(r), vul: kleur }); }
  const M = [f, 0, 0, f, x - 50 * f, y - 50 * f]; const schaal = heleEigen && achter !== 'geen' ? 0.7 : 1; const N = schaal === 1 ? M : [f * schaal, 0, 0, f * schaal, x - 50 * f * schaal, y - 50 * f * schaal];
  for (const v of vormen || []) { const k = v.rol === 'eigen' ? v.kleur : v.rol === 'gat' ? (achter === 'geen' ? ringKleur : kleur) : achter === 'geen' ? kleur : teken; const d = zetPad(v.d, N); if (v.lijn) uit.push({ d, lijn: k, dikte: v.lijn * f * schaal, kap: 'round' }); else uit.push({ d, vul: k, ...(v.even ? { even: true } : {}) }); }
  return uit;
}
