// Houtlook voor vloeren en terrassen: planken in drie tinten met naden, als echte vectoren. Losse platen die tegen elkaar
// liggen, worden eerst één vloer, zodat de planken gewoon doorlopen.
import { buffer, doorsnede, kaderVan, padRecht, polygonen, strook, unie, verschil } from './meetkunde';
import { meng } from './kleur';

export const HOUTKLEUR = '#c89b62';
const g = (n) => String(Math.round(n * 100) / 100);
// Kieren tot 0,3 mm op het blad gaan dicht. Geeft per vloer [buitenrand, ...gaten].
export function vloeren(ringen, kier = 0.15) { const u = buffer(buffer(unie(ringen.map((r) => r.slice())), kier, { scherp: true }), -kier, { scherp: true }); return polygonen(u); }
// De richting waarin de randen samen het langst zijn.
export function richting(ring) { const t = new Map(); let best = 0; let hoek = 0; ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 1e-6) return; const h = (Math.atan2(q[1] - p[1], q[0] - p[0]) + Math.PI) % Math.PI; const k = Math.round((h * 180) / Math.PI) % 180; const v = (t.get(k)?.l || 0) + l; t.set(k, { l: v }); if (v > best) { best = v; hoek = h; } }); return hoek; }
const toeval = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
// ringen = één vloer in mm. breed = plankbreedte in mm op het blad.
export function houtVormen(ringen, { vul = HOUTKLEUR, dekking = 1, breed = 0.9, dwars = false, hoek = null } = {}) {
  const d = ringen.map((r) => padRecht(r, true)).join(''); const [a, b, c, e] = kaderVan(ringen); const mx = (a + c) / 2; const my = (b + e) / 2; const h = (hoek ?? richting(ringen[0])) + (dwars ? Math.PI / 2 : 0); const co = Math.cos(h); const si = Math.sin(h);
  const P = (x, y) => `${g(mx + x * co - y * si)} ${g(my + x * si + y * co)}`; const loc = ringen[0].map((p) => [(p[0] - mx) * co + (p[1] - my) * si, -(p[0] - mx) * si + (p[1] - my) * co]); const [x0, y0, x1, y1] = kaderVan([loc]);
  const n = Math.max(1, Math.min(600, Math.round((y1 - y0) / Math.max(0.3, Number(breed) || 0.9)))); const w = (y1 - y0) / n; const lang = Math.max(w * 9, (x1 - x0) / 400); let licht = ''; let donker = ''; let naad = '';
  for (let i = 0; i < n; i++) { const y = y0 + i * w; if (i) naad += `M${P(x0, y)}L${P(x1, y)}`; let x = x0 - lang * toeval(i, 1); for (let j = 0; x < x1; j++) { const v = x + lang * (0.8 + 0.4 * toeval(i, j + 7)); const t = toeval(i + 3, j + 13); if (x > x0) naad += `M${P(x, y)}L${P(x, y + w)}`; if (t < 0.34 || t > 0.67) { const s = `M${P(Math.max(x, x0), y)}L${P(Math.min(v, x1), y)}L${P(Math.min(v, x1), y + w)}L${P(Math.max(x, x0), y + w)}Z`; if (t < 0.34) licht += s; else donker += s; } x = v; } }
  return [{ d, vul, dekking, even: true }, { klip: d, vormen: [...(licht ? [{ d: licht, vul: meng(vul, '#ffffff', 0.13), dekking }] : []), ...(donker ? [{ d: donker, vul: meng(vul, '#000000', 0.09), dekking }] : []), ...(naad ? [{ d: naad, lijn: meng(vul, '#000000', 0.34), dikte: Math.min(0.14, w * 0.16), dekking }] : [])] }];
}

// Een pad van vlonders of platen staat in het plan als lijn met een aantal rijen. Zelfde regels als padMaat in maps/stijl.js,
// zonder de overlap: hoe breed is het, en liggen de planken dwars op de lijn? null: geen pad van modules.
export function padVan(it, el) {
  if (it?.soort !== 'element' || !el?.eigenschappen?.module) return null; const p = it.parameters || {}; const lang = Number(el.breedte_m) || 1; const kort = Number(el.diepte_m) || 1; const leg = p.leg || 'dwars'; const w = leg === 'dwars' ? lang : kort;
  if (leg === 'sporen') { const t = Math.max(0, Number(p.tussen ?? 1.2)); return { breed: 2 * w + t, sporen: w, dwars: false }; } return { breed: w * Math.max(1, Math.round(Number(p.rijen) || 1)), sporen: 0, dwars: leg === 'dwars' };
}
// Eén pad in stukken: per recht stuk een rechthoek met de richting van zijn planken. lijn en breed in mm.
export function padDelen(lijn, { breed, sporen, dwars }) {
  const L = lijn.filter((p, i) => !i || Math.hypot(p[0] - lijn[i - 1][0], p[1] - lijn[i - 1][1]) > 1e-3); if (L.length < 2) return { ringen: [], delen: [] }; let ringen = strook([L], breed, { rond: false, scherp: true }); if (sporen && breed > 2 * sporen) ringen = verschil(ringen, strook([L], breed - 2 * sporen, { rond: false, scherp: true }));
  const delen = L.slice(1).map((b, i) => { const a = L[i]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; const h = breed / 2 + 0.02; const v0 = i ? h : 0.02; const v1 = i < L.length - 2 ? h : 0.02; const P = (x, y, s, t) => [x + u[0] * s - u[1] * t, y + u[1] * s + u[0] * t]; return { ring: [P(...a, -v0, -h), P(...b, v1, -h), P(...b, v1, h), P(...a, -v0, h)], hoek: Math.atan2(u[1], u[0]) + (dwars ? Math.PI / 2 : 0) }; });
  return { ringen, delen };
}
// Alles wat aansluit wordt één vlonder met één rand; de planken volgen elk hun eigen pad en lopen niet over elkaar.
export function vlonders(ringen, delen, { vul = HOUTKLEUR, dekking = 1, breed = 0.6 } = {}) {
  const V = vloeren(ringen, 0.4); const vormen = []; let over = V.flat(); for (const { ring, hoek } of delen) { if (!over.length) break; const stuk = polygonen(doorsnede(over, [ring])); for (const s of stuk) { const [a, b, c, e] = kaderVan(s); if (c - a < 0.05 && e - b < 0.05) continue; vormen.push(...houtVormen(s, { vul, dekking, breed, hoek }).slice(1)); } over = verschil(over, [ring]); }
  const d = V.map((v) => v.map((r) => padRecht(r, true)).join('')).join(''); return { vloeren: V, vormen: d ? [{ d, vul, dekking, even: true }, ...vormen, { d, lijn: meng(vul, '#000000', 0.42), dikte: 0.16, dekking }] : [] };
}
