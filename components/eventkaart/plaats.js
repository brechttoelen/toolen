// Iconen op de digitale kaart hebben hun eigen plaats, los van de drukkaart. Alles in meter, zodat het blijft kloppen bij een
// andere schaal: wijs = hoeveel het wijspunt verschoof, schuif = waar het icoon staat tegenover dat wijspunt.
const r1 = (n) => Math.round(n * 10) / 10; const r2 = (n) => Math.round(n * 100) / 100;
export function eigenPlaats(q, bi, k) {
  const w = bi.wijs?.[q.id]; const s = bi.schuif?.[q.id]; if (w) { q.x = r2(q.x + w[0] * k); q.y = r2(q.y + w[1] * k); }
  if (s) { q.ix = r2(q.x + s[0] * k); q.iy = r2(q.y + s[1] * k); } else if (bi.iconenPlek === 'plek') { delete q.ix; delete q.iy; }
  if (q.ix != null && Math.hypot(q.ix - q.x, q.iy - q.y) < 0.2) { delete q.ix; delete q.iy; } return q;
}
// Wat er na het slepen bewaard wordt. punt/oud: het wijspunt nu en voordien; icoon: waar het icoon staat, of null als het op de plek ligt.
export function naSlepen(bi, { id, punt, oud, icoon }, k) {
  const w = bi.wijs?.[id] || [0, 0]; const n = [r1(w[0] + (punt[0] - oud[0]) / k), r1(w[1] + (punt[1] - oud[1]) / k)]; const wijs = { ...(bi.wijs || {}) }; if (n[0] || n[1]) wijs[id] = n; else delete wijs[id];
  return { wijs, schuif: { ...(bi.schuif || {}), [id]: icoon ? [r1((icoon[0] - punt[0]) / k), r1((icoon[1] - punt[1]) / k)] : [0, 0] } };
}
export const zonderPlaats = (bi, id) => { const wijs = { ...(bi.wijs || {}) }; const schuif = { ...(bi.schuif || {}) }; delete wijs[id]; delete schuif[id]; return { wijs, schuif }; };
export const aantalEigen = (bi) => new Set([...Object.keys(bi.wijs || {}), ...Object.keys(bi.schuif || {})]).size;
