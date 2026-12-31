// LED-schermen op een trailer, getekend zoals ze in het plan staan: de trailer in zijn eigen richting (parameters.rot) en het
// scherm los daarvan gedraaid (parameters.kop_rot). Een zachte gloed op de grond toont naar welke kant het beeld kijkt.
import { padRecht, opp } from './meetkunde';
import { omtrek } from './raak';

export const SCHERMGROOT = 1.8; const LICHT = '#4fb4f2'; const HOOG = 0.85;
const RAD = Math.PI / 180; const getal = (t) => Number(String(t).replace(',', '.'));
export const isLedTrailer = (el) => !!el?.eigenschappen?.kop_draaibaar && (el.familie === 'schermen' || /\bled|scherm/i.test(el.naam || ''));
// Maat van het beeld in meter: uit de naam ("7 × 4 m"), anders geschat uit de trailer.
export function schermMaat(el) { const q = String(el?.naam || '').match(/(\d+(?:[.,]\d+)?)\s*[×x]\s*(\d+(?:[.,]\d+)?)\s*m\b/i); const b = q ? getal(q[1]) : 0; const h = q ? getal(q[2]) : 0; return b > 0.5 && h > 0.3 && b < 40 ? [b, h] : [(Number(el?.breedte_m) || 7) * 0.65, (Number(el?.breedte_m) || 7) * 0.37]; }
export const schermAan = (r) => r.vorm === 'icoon' && r.scherm3d !== false;
export const schermKaal = (r) => schermAan(r) && !r.schermIcoon;
export const draaiVan = (it, eigen) => { const d = eigen?.[it.id]; return (((Number.isFinite(d) ? d : Number(it.parameters?.kop_rot) || 0) % 360) + 360) % 360; };

// naar: meter (y naar boven) → mm op het blad. k: mm per meter. draai: stand van het scherm tegenover de trailer, met de klok mee.
export function schermBouw(it, el, { m, naar, k, groot = SCHERMGROOT, licht = true, draai = 0, beeld = '#0e4c8d', hoog = 1 } = {}) {
  const p = it.parameters || {}; if (!Array.isArray(p.midden) || !isLedTrailer(el)) return null;
  const g = Math.max(1, Math.min(4, Number(groot) || SCHERMGROOT)); const t = g * 0.75; const [sb0, sh0] = schermMaat(el); const sb = sb0 * g; const sh = sh0 * g; const L = (Number(p.breedte) || Number(el.breedte_m) || 7) * t; const W = Math.min(2.6, Number(p.diepte) || 2.5) * t;
  const C = m(p.midden); const ri = (a) => [Math.cos(a * RAD), Math.sin(a * RAD)]; const op = k * HOOG * (hoog > 0 ? Math.min(1.2, hoog) : 0.6);
  const rot = Number(p.rot) || 0; const T = ri(-rot); const S = ri(-rot - draai); const F = [S[1], -S[0]]; // F: de kant waar het beeld is
  const P = (r, x, y, h = 0) => { const q = naar([C[0] + r[0] * x - r[1] * y, C[1] + r[1] * x + r[0] * y]); return [q[0], q[1] - h * op]; };
  const v = []; const vlak = (pt, vul, extra = {}) => v.push({ d: padRecht(pt, true), vul, ...extra });
  // Een doos: de zijden die naar de lezer kijken, en de bovenkant.
  const doos = (r, x0, x1, y0, y1, h0, h1, boven, zij) => { const h = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; const G = h.map((q) => P(r, ...q)); const mid = [(G[0][0] + G[2][0]) / 2, (G[0][1] + G[2][1]) / 2]; const uit = opp(G) > 0 ? 1 : -1; for (let i = 0; i < 4; i++) { const a = G[i]; const b = G[(i + 1) % 4]; if ((a[1] + b[1]) / 2 - mid[1] < 1e-6) continue; const n = (b[0] - a[0]) * uit; if (Math.abs(n) < 1e-6) continue; const A = h[i]; const B = h[(i + 1) % 4]; vlak([P(r, ...A, h0), P(r, ...B, h0), P(r, ...B, h1), P(r, ...A, h1)], zij); } vlak(h.map((q) => P(r, ...q, h1)), boven); };
  const voet = [[-L / 2, -W / 2], [L / 2, -W / 2], [L / 2, W / 2], [-L / 2, W / 2]].map((q) => P(T, ...q));
  v.push({ d: padRecht(rechts(voet.map((q) => [q[0] + t * k * 0.55, q[1] + t * k * 0.4])), true), vul: '#000000', dekking: 0.12 });
  for (const a of [-0.44, 0.44]) doos(T, a * L - 0.14 * t, a * L + 0.14 * t, -W * 0.72, W * 0.72, 0, 0.25 * t, '#aab2bd', '#8a94a3');
  v.push({ d: padRecht([P(T, L / 2, 0, 0.6 * t), P(T, L / 2 + 1.3 * t, 0, 0.4 * t)], false), lijn: '#8a94a3', dikte: 0.24 * t * k, kap: 'round' });
  for (const a of [-0.09, 0.09]) for (const z of [-1, 1]) doos(T, a * L - 0.38 * t, a * L + 0.38 * t, (z * W) / 2 - 0.14 * t, (z * W) / 2 + 0.14 * t, 0, 0.7 * t, '#39424f', '#262d37');
  doos(T, -L / 2, L / 2, -W * 0.42, W * 0.42, 0.5 * t, 0.95 * t, '#aab2bd', '#737d8c'); doos(S, -0.35 * t, 0.35 * t, -0.35 * t, 0.35 * t, 0.95 * t, 2 * t, '#aab2bd', '#8a94a3');
  // Het scherm zelf: -y is de kant van het beeld, zoals in de tekening van Toolen Maps.
  const h0 = 1.9 * t; const h1 = h0 + sh; const dk = 0.35 * t; const o = P(S, 0, 0); const voor = P(S, 0, -1)[1] - o[1] > 0.02 * k; const E = (s, u, y = 0) => P(S, (s - 0.5) * sb, y, h0 + u * sh);
  if (voor) { doos(S, -sb / 2, sb / 2, 0, dk, h0, h1, '#f4f5f7', '#c9ced6'); const spiegel = E(0, 0)[0] > E(1, 0)[0]; const r = 0.045; const rv = (r * sb) / sh; const I = (s, u) => E(r + (1 - 2 * r) * (spiegel ? 1 - s : s), rv + (1 - 2 * rv) * u);
    vlak([E(0, 0), E(1, 0), E(1, 1), E(0, 1)], '#ffffff', { lijn: '#c9ced6', dikte: 0.07 }); vlak([I(0, 0), I(1, 0), I(1, 1), I(0, 1)], beeld); vlak([I(0, 1), I(0.42, 1), I(0.16, 0), I(0, 0)], '#ffffff', { dekking: 0.2 });
  } else { doos(S, -sb / 2, sb / 2, 0, dk, h0, h1, '#f4f5f7', '#8a94a3'); const d = [0.25, 0.5, 0.75].map((s) => padRecht([E(s, 0.05, dk), E(s, 0.95, dk)], false)).join('') + padRecht([E(0.02, 0.5, dk), E(0.98, 0.5, dk)], false); v.push({ d, lijn: '#737d8c', dikte: 0.1 }); }
  // De gloed: vlakken in elkaar, zodat ze naar buiten uitdooft. Dat blijft gewoon vector, ook in de PDF.
  const gloed = []; const N = 9; if (licht) for (let i = N; i > 0; i--) { const f = i / N; const y = -sb * 1.15 * f; const w = (sb / 2) * (1 + 0.55 * f); gloed.push({ d: padRecht([P(S, -sb / 2, 0), P(S, sb / 2, 0), P(S, w, y), P(S, -w, y)], true), vul: LICHT, dekking: 0.09 }); }
  const kast = [E(0, 0), E(1, 0), E(1, 1), E(0, 1), E(0, 1, dk), E(1, 1, dk)]; const om = omtrek([...voet, ...kast]); const X = om.map((q) => q[0]); const Y = om.map((q) => q[1]);
  return { item: it.id, o: Math.max(...voet.map((q) => q[1])), ring: voet, v, gloed, om, x: (Math.min(...X) + Math.max(...X)) / 2, y: (Math.min(...Y) + Math.max(...Y)) / 2, m: Math.max(Math.max(...X) - Math.min(...X), Math.max(...Y) - Math.min(...Y)) * 0.85, breed: sb * k, voor, draai };
}
const rechts = (r) => (opp(r) < 0 ? r.slice().reverse() : r);
// Klein schermpje voor in de legende.
export function schermTeken(cx, cy, m, beeld = '#0e4c8d') { const b = m * 0.5; const h = m * 0.29; const y = cy - m * 0.08; const vak = (x0, y0, x1, y1) => padRecht([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], true); return [{ d: vak(cx - m * 0.3, y + h + m * 0.12, cx + m * 0.3, y + h + m * 0.2), vul: '#8a94a3' }, { d: vak(cx - m * 0.05, y + h, cx + m * 0.05, y + h + m * 0.13), vul: '#8a94a3' }, { d: vak(cx - b, y - h, cx + b, y + h), vul: '#ffffff', lijn: '#9aa3af', dikte: m * 0.03 }, { d: vak(cx - b + m * 0.05, y - h + m * 0.05, cx + b - m * 0.05, y + h - m * 0.05), vul: beeld }, { d: padRecht([[cx - b + m * 0.05, y - h + m * 0.05], [cx - m * 0.08, y - h + m * 0.05], [cx - m * 0.28, y + h - m * 0.05], [cx - b + m * 0.05, y + h - m * 0.05]], true), vul: '#ffffff', dekking: 0.2 }]; }
