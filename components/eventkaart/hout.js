// Houtlook voor vloeren en terrassen: planken in drie tinten met naden, als echte vectoren. Losse platen die tegen elkaar
// liggen, worden eerst één vloer, zodat de planken gewoon doorlopen.
import { buffer, kaderVan, padRecht, polygonen, unie } from './meetkunde';
import { meng } from './kleur';

export const HOUTKLEUR = '#c89b62';
const g = (n) => String(Math.round(n * 100) / 100);
// Kieren tot 0,3 mm op het blad gaan dicht. Geeft per vloer [buitenrand, ...gaten].
export function vloeren(ringen, kier = 0.15) { const u = buffer(buffer(unie(ringen.map((r) => r.slice())), kier, { scherp: true }), -kier, { scherp: true }); return polygonen(u); }
// De richting waarin de randen samen het langst zijn.
export function richting(ring) { const t = new Map(); let best = 0; let hoek = 0; ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 1e-6) return; const h = (Math.atan2(q[1] - p[1], q[0] - p[0]) + Math.PI) % Math.PI; const k = Math.round((h * 180) / Math.PI) % 180; const v = (t.get(k)?.l || 0) + l; t.set(k, { l: v }); if (v > best) { best = v; hoek = h; } }); return hoek; }
const toeval = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
// ringen = één vloer in mm. breed = plankbreedte in mm op het blad.
export function houtVormen(ringen, { vul = HOUTKLEUR, dekking = 1, breed = 0.9, dwars = false } = {}) {
  const d = ringen.map((r) => padRecht(r, true)).join(''); const [a, b, c, e] = kaderVan(ringen); const mx = (a + c) / 2; const my = (b + e) / 2; const h = richting(ringen[0]) + (dwars ? Math.PI / 2 : 0); const co = Math.cos(h); const si = Math.sin(h);
  const P = (x, y) => `${g(mx + x * co - y * si)} ${g(my + x * si + y * co)}`; const loc = ringen[0].map((p) => [(p[0] - mx) * co + (p[1] - my) * si, -(p[0] - mx) * si + (p[1] - my) * co]); const [x0, y0, x1, y1] = kaderVan([loc]);
  const n = Math.max(1, Math.min(600, Math.round((y1 - y0) / Math.max(0.3, Number(breed) || 0.9)))); const w = (y1 - y0) / n; const lang = Math.max(w * 9, (x1 - x0) / 400); let licht = ''; let donker = ''; let naad = '';
  for (let i = 0; i < n; i++) { const y = y0 + i * w; if (i) naad += `M${P(x0, y)}L${P(x1, y)}`; let x = x0 - lang * toeval(i, 1); for (let j = 0; x < x1; j++) { const v = x + lang * (0.8 + 0.4 * toeval(i, j + 7)); const t = toeval(i + 3, j + 13); if (x > x0) naad += `M${P(x, y)}L${P(x, y + w)}`; if (t < 0.34 || t > 0.67) { const s = `M${P(Math.max(x, x0), y)}L${P(Math.min(v, x1), y)}L${P(Math.min(v, x1), y + w)}L${P(Math.max(x, x0), y + w)}Z`; if (t < 0.34) licht += s; else donker += s; } x = v; } }
  return [{ d, vul, dekking, even: true }, { klip: d, vormen: [...(licht ? [{ d: licht, vul: meng(vul, '#ffffff', 0.13), dekking }] : []), ...(donker ? [{ d: donker, vul: meng(vul, '#000000', 0.09), dekking }] : []), ...(naad ? [{ d: naad, lijn: meng(vul, '#000000', 0.34), dikte: Math.min(0.14, w * 0.16), dekking }] : [])] }];
}
