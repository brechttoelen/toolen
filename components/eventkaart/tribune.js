// Een tribune zoals je ze herkent: oplopende rijen met de lage kant naar het parcours. ring en kijk in mm.
// Zitten: op elke rij stoeltjes. Staan: bredere treden met om de andere trede leunbeugels, die per rij verspringen.
import { doorsnede, inVlak } from './meetkunde';

const g = (n) => String(Math.round(n * 100) / 100); const S = 40;
export function tribuneVormen(ring, { vul = '#ffffff', stoel = '#124c8c', hoog = 1.2, kijk = null, blok, rand = null, staan = false }) {
  let u = [1, 0]; let best = 0; for (let i = 0; i < ring.length; i++) { const q = ring[(i + 1) % ring.length]; const dx = q[0] - ring[i][0]; const dy = q[1] - ring[i][1]; const l = Math.hypot(dx, dy); if (l > best) { best = l; u = [dx / l, dy / l]; } }
  const v = [-u[1], u[0]]; const s = ring.map((p) => p[0] * u[0] + p[1] * u[1]); const t = ring.map((p) => p[0] * v[0] + p[1] * v[1]); const [s0, s1, t0, t1] = [Math.min(...s), Math.max(...s), Math.min(...t), Math.max(...t)]; const diep = t1 - t0; if (!(diep > 0.05) || !(s1 - s0 > 0.05)) return [];
  const n = Math.max(2, Math.min(14, Math.round(diep / (staan ? 0.95 : 0.74)))); const op = (a, b) => [a * u[0] + b * v[0], a * u[1] + b * v[1]]; const laagBijT0 = kijk ? kijk[0] * v[0] + kijk[1] * v[1] < (t0 + t1) / 2 : false;
  const uit = blok([ring], hoog, vul).filter((x) => x.vul === '#000000'); const rijen = [];
  for (let i = 0; i < n; i++) {
    const a = t0 + (diep * i) / n; const b = t0 + (diep * (i + 1)) / n; const h = (hoog * ((laagBijT0 ? i : n - 1 - i) + 1)) / n; const vak = [op(s0 - 1, a), op(s1 + 1, a), op(s1 + 1, b), op(s0 - 1, b)]; const groot = (r) => r.map((p) => [p[0] * S, p[1] * S]); const stuk = doorsnede([groot(ring)], [groot(vak)]).map((r) => r.map((p) => [p[0] / S, p[1] / S])); if (!stuk.length) continue;
    const y = Math.max(...stuk.flat().map((p) => p[1])); const w = blok(stuk, h, vul).filter((x) => x.vul !== '#000000'); const dak = w[w.length - 1]; if (dak) { dak.lijn = rand || '#aab2c0'; dak.dikte = 0.1; }
    if (staan) { const trede = laagBijT0 ? i : n - 1 - i; if (trede % 2 === 0) { const m = (a + b) / 2; const L = 2.1; const om = L + 1.3; const hb = Math.min(0.62, 0.3 + diep / n * 0.35); let d = ''; for (let x = s0 + 0.35 + (trede % 4 ? om / 2 : 0); x + L <= s1 - 0.25; x += om) { const e = op(x, m); const f = op(x + L, m); if (!inVlak(e, [ring]) || !inVlak(f, [ring])) continue; const mid = op(x + L / 2, m); d += `M${g(e[0])} ${g(e[1] - h)}L${g(e[0])} ${g(e[1] - h - hb)}L${g(f[0])} ${g(f[1] - h - hb)}L${g(f[0])} ${g(f[1] - h)}M${g(mid[0])} ${g(mid[1] - h)}L${g(mid[0])} ${g(mid[1] - h - hb)}`; } if (d) w.push({ d, lijn: stoel, dikte: 0.17, kap: 'round' }); } rijen.push({ y, w }); continue; }
    // Stoeltjes in blokken, met een trapje ertussen.
    const m = (a + b) / 2; const br = s1 - s0; const bl = Math.max(1, Math.round(br / 6.5)); const maat = Math.min(0.36, (diep / n) * 0.5); let d = ''; for (let k = 0; k < bl; k++) { const x0 = s0 + (br * k) / bl + 0.42; const x1 = s0 + (br * (k + 1)) / bl - 0.42; const aantal = Math.floor((x1 - x0) / (maat * 1.65)); for (let j = 0; j < aantal; j++) { const x = x0 + ((x1 - x0) * (j + 0.5)) / aantal; const p = op(x, m); if (!inVlak(p, [ring])) continue; const q = maat * 0.36; const e = op(x - q, m); const f = op(x + q, m); d += `M${g(e[0])} ${g(e[1] - h)}L${g(f[0])} ${g(f[1] - h)}`; } }
    if (d) w.push({ d, lijn: stoel, dikte: maat, kap: 'butt' }); rijen.push({ y, w });
  }
  return [...uit, ...rijen.sort((a, b) => a.y - b.y).flatMap((r) => r.w)];
}
