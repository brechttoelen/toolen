// Tekenstijlen voor lijnen en vlakken (gekozen op het keuzeblad van 29 december 2026). Alles schaalt mee met de lijndikte,
// en blijft een echte vector: merktekens zijn paden, geen lettertypen of beelden.
import { langs, lengteVan } from './lijn';
import { padRecht, kaderVan } from './meetkunde';
import { cirkelPad } from './icoon';
import { houtVormen } from './hout';

const g = (n) => String(Math.round(n * 100) / 100);
// lagen: [kleur, breedte, streep, rond]; kleur 'k' = gekozen kleur, 'w' = wit, 'd' = donker. merk: [soort, om de, grootte, kleur].
export const LIJNSTIJLEN = {
  vol: { naam: 'Volle lijn', lagen: [['k', 1]] },
  streep: { naam: 'Streeplijn', lagen: [['k', 1, [2.6, 1.6]]] },
  streeprand: { naam: 'Streeplijn met witte rand', lagen: [['w', 1.6], ['k', 1, [3.4, 1.8]]] },
  streeppunt: { naam: 'Streep-punt', lagen: [['k', 1, [4.7, 1.8, 0.6, 1.8]]] },
  stippen: { naam: 'Stippen', lagen: [['w', 1.45, [0.01, 2.2], true], ['k', 1, [0.01, 2.2], true]] },
  blokjes: { naam: 'Korte blokjes', lagen: [['k', 1, [3.5, 1]]] },
  palen: { naam: 'Lijn met palen', lagen: [['k', 1]], merk: ['o', 9, 1.4, 'd'] },
  kruis: { naam: 'Lijn met kruisjes', lagen: [['k', 1]], merk: ['x', 10, 2.5, 'k'] },
  dwars: { naam: 'Lijn met dwarsstreepjes', lagen: [['k', 1]], merk: ['|', 5, 2.2, 'k'] },
  schuin: { naam: 'Lijn met schuine streepjes', lagen: [['k', 1]], merk: ['/', 5, 2.4, 'k'] },
  dubbel: { naam: 'Dubbele lijn', lagen: [['k', 1], ['w', 0.5]], merk: ['|', 3.6, 0.65, 'k'] },
  band: { naam: 'Witte band met rand', lagen: [['k', 1], ['w', 0.68]] },
  lint: { naam: 'Lint, kleur en wit', lagen: [['k', 1], ['w', 1, [1.8, 1.8]]] },
  planken: { naam: 'Planken', lagen: [['d', 1.2], ['k', 1, [0.5, 0.14]]] },
  pijlen: { naam: 'Lijn met pijlen', lagen: [['w', 1.45], ['k', 1]], merk: ['>', 6, 0.62, 'w'] },
  spoor: { naam: 'Zwart-wit spoor', lagen: [['k', 1], ['w', 0.57, [1.5, 1.5]]] },
};
// Zit- en staantribune hebben dezelfde opbouw; enkel wat op de treden staat verschilt.
export const isTribune = (s) => s === 'rijen' || s === 'staan'; export const BEUGEL = { rijen: 'Stoeltjes', staan: 'Leunbeugels' };
export const VLAKSTIJLEN = { effen: 'Effen', gearceerd: 'Gearceerd', rijen: 'Tribune met stoeltjes', staan: 'Staantribune', plat: 'Rijen', hout: 'Houten planken', banen: 'Niet toegankelijk', rand: 'Enkel een rand' };

function merken(l, [soort, om, maat], d) {
  const T = lengteVan(l); const n = Math.max(soort === 'o' ? 1 : 0, Math.round(T / (om * d))); const uit = []; const z = maat * d; if (!n) return '';
  for (let i = 0; i < n + (soort === 'o' ? 1 : 0); i++) { const s = soort === 'o' ? (i * T) / n : ((i + 0.5) * T) / n; const p = langs(l, s).p; if (soort === 'o') { uit.push(cirkelPad(p[0], p[1], z)); continue; } const a = langs(l, Math.max(0, s - 0.3)).p; const b = langs(l, Math.min(T, s + 0.3)).p; const h = Math.atan2(b[1] - a[1], b[0] - a[0]); const c = Math.cos(h); const q = Math.sin(h); const P = (x, y) => `${g(p[0] + x * c - y * q)} ${g(p[1] + x * q + y * c)}`; uit.push(soort === 'x' ? `M${P(-z, -z)}L${P(z, z)}M${P(-z, z)}L${P(z, -z)}` : soort === '|' ? `M${P(0, -z)}L${P(0, z)}` : soort === '/' ? `M${P(-z * 0.6, z)}L${P(z * 0.6, -z)}` : `M${P(-z * 0.6, -z * 0.8)}L${P(z * 0.5, 0)}L${P(-z * 0.6, z * 0.8)}`); }
  return uit.join('');
}
// lijnen: [[x, y], ...] in mm.
export function lijnVormen(lijnen, { stijl = 'vol', kleur = '#211e2e', dikte = 0.8, donker = '#211e2e', dicht = false } = {}) {
  const S = LIJNSTIJLEN[stijl] || LIJNSTIJLEN.vol; const L = lijnen.filter((l) => l.length > 1).map((l) => (dicht ? [...l, l[0]] : l)); if (!L.length || !(dikte > 0)) return []; const kl = (c) => (c === 'k' ? kleur : c === 'w' ? '#ffffff' : donker); const d = L.map((l) => padRecht(l, false)).join(''); const uit = S.lagen.map(([c, w, streep, rond]) => ({ d, lijn: kl(c), dikte: w * dikte, ...(streep ? { streep: streep.map((x) => x * dikte) } : {}), ...(rond || (stijl === 'vol') ? { kap: 'round' } : {}) }));
  if (S.merk) { const m = L.map((l) => merken(l, S.merk, dikte)).join(''); if (m) uit.push(S.merk[0] === 'o' ? { d: m, vul: kl(S.merk[3]) } : { d: m, lijn: kl(S.merk[3]), dikte: Math.max(0.12, S.merk[0] === '>' ? dikte * 0.24 : Math.min(dikte * 0.75, 0.5)), kap: 'round' }); }
  return uit;
}
// Niet toegankelijk: brede zachte banen over een lichte waas. baan = van baan tot baan in mm, baanDekking in procent.
export const BANEN = { vlakStijl: 'banen', arceerKleur: '#9aa3af', dekking: 0.3, dikte: 0, baan: 4, baanDekking: 32, bordje: true }; export const BANENVUL = '#eef0f3';
// Het verbodsteken bij de naam: een cirkel met een balk, als vectoren.
export function verbodsteken(x, y, r, kleur = '#7b8490') { const rond = (q) => { const k = q * 0.5523; return `M${g(x + q)} ${g(y)}C${g(x + q)} ${g(y + k)} ${g(x + k)} ${g(y + q)} ${g(x)} ${g(y + q)}C${g(x - k)} ${g(y + q)} ${g(x - q)} ${g(y + k)} ${g(x - q)} ${g(y)}C${g(x - q)} ${g(y - k)} ${g(x - k)} ${g(y - q)} ${g(x)} ${g(y - q)}C${g(x + k)} ${g(y - q)} ${g(x + q)} ${g(y - k)} ${g(x + q)} ${g(y)}Z`; }; const b = r * 0.5; const h = r * 0.14; return [{ d: rond(r), vul: '#ffffff' }, { d: rond(r * 0.86), vul: kleur }, { d: `M${g(x - b)} ${g(y - h)}L${g(x + b)} ${g(y - h)}L${g(x + b)} ${g(y + h)}L${g(x - b)} ${g(y + h)}Z`, vul: '#ffffff' }]; }
// ringen in mm.
export function vlakVormen(ringen, { stijl = 'effen', vul = '#ffffff', arceer = '#da3649', dekking = 1, tussen = 1.7, lijn = null, lijnStijl = 'vol', dikte = 0.4, plank = 0.9, dwars = false, nerf, baan = BANEN.baan, baanDekking = BANEN.baanDekking } = {}) {
  const d = ringen.map((r) => padRecht(r, true)).join(''); const uit = []; if (stijl === 'hout') uit.push(...houtVormen(ringen, { vul, dekking, breed: plank, dwars, nerf })); else if (stijl !== 'rand') uit.push({ d, vul, dekking, even: true });
  const rij = isTribune(stijl) || stijl === 'plat'; if (stijl === 'gearceerd' || rij) { const [a, b, c, e] = kaderVan(ringen); const mx = (a + c) / 2; const my = (b + e) / 2; const R = Math.hypot(c - a, e - b) / 2 + 2; let h = -Math.PI / 4; if (rij) { let best = 0; const r = ringen[0]; for (let i = 0; i < r.length; i++) { const q = r[(i + 1) % r.length]; const l = Math.hypot(q[0] - r[i][0], q[1] - r[i][1]); if (l > best) { best = l; h = Math.atan2(q[1] - r[i][1], q[0] - r[i][0]); } } } const co = Math.cos(h); const s = Math.sin(h); const st = Math.max(0.4, tussen); let D = ''; for (let y = -R; y <= R; y += st) D += `M${g(mx - R * co - y * s)} ${g(my - R * s + y * co)}L${g(mx + R * co - y * s)} ${g(my + R * s + y * co)}`; uit.push({ klip: d, vormen: [{ d: D, lijn: arceer, dikte: rij ? (stijl === 'rijen' ? 0.4 : 0.18) : st * 0.34, ...(stijl === 'rijen' ? { streep: [0.45, 0.25] } : stijl === 'staan' ? { streep: [1.6, 0.8] } : {}) }] }); }
  if (stijl === 'banen') { const [a, b, c, e] = kaderVan(ringen); const st = Math.max(0.8, Number(baan) || 4); const H = e - b; let D = ''; for (let x = Math.floor((a - H + e) / (st * Math.SQRT2)) * st * Math.SQRT2 - e; x <= c; x += st * Math.SQRT2) D += `M${g(x)} ${g(e)}L${g(x + H)} ${g(b)}`; uit.push({ klip: d, vormen: [{ d: D, lijn: arceer, dikte: st * 0.375, dekking: Math.max(0, Math.min(100, Number(baanDekking))) / 100 }] }); }
  if (lijn && dikte > 0) uit.push(...lijnVormen(ringen, { stijl: lijnStijl, kleur: lijn, dikte, dicht: true })); return uit;
}
