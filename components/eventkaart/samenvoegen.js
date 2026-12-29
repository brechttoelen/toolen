// Twee mensen wijzigen dezelfde kaart. basis = waar we van vertrokken, mijn = mijn stand, ander = wat er intussen bewaard is.
// Wat maar één van beide wijzigde, komt gewoon mee. Wijzigden we allebei net hetzelfde, dan telt wat er nu op het scherm staat.
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v); const gelijk = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const metId = (l) => l.every((x) => isObj(x) && x.id != null); const woorden = (l) => l.every((x) => typeof x === 'string');
export function drieweg(basis, mijn, ander) {
  if (gelijk(mijn, ander) || gelijk(ander, basis)) return mijn; if (gelijk(mijn, basis)) return ander;
  if (isObj(mijn) && isObj(ander)) { const b = isObj(basis) ? basis : {}; const uit = {}; for (const k of new Set([...Object.keys(mijn), ...Object.keys(ander)])) { const v = drieweg(b[k], mijn[k], ander[k]); if (v !== undefined) uit[k] = v; } return uit; }
  if (Array.isArray(mijn) && Array.isArray(ander) && Array.isArray(basis)) {
    const lijst = (op) => { const b = new Map(basis.map((x) => [op(x), x])); const m = new Map(mijn.map((x) => [op(x), x])); const a = new Map(ander.map((x) => [op(x), x])); const uit = []; for (const [k, x] of m) { if (a.has(k)) uit.push(drieweg(b.get(k), x, a.get(k))); else if (!b.has(k) || !gelijk(x, b.get(k))) uit.push(x); } for (const [k, x] of a) if (!m.has(k) && (!b.has(k) || !gelijk(x, b.get(k)))) uit.push(x); return uit; };
    if (metId(basis) && metId(mijn) && metId(ander)) return lijst((x) => x.id); if (woorden(basis) && woorden(mijn) && woorden(ander)) return lijst((x) => x);
  }
  return mijn;
}
