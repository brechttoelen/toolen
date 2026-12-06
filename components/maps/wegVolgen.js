// Een bestaande lijn (getekend of geïmporteerd uit My Maps) over de weg leggen.
//
// De lijn wordt in stukken van ongeveer een kilometer gesneden. Elk stuk wordt een route (OSRM van FOSSGIS) van zijn
// begin naar zijn einde, waarbij begin en einde op de dichtste weg komen in de rijrichting van de getekende lijn (dus
// op de juiste rijbaan en niet tegen een eenrichtingsstraat in). Wijkt de route binnen het stuk meer dan een
// dertigtal meter af van de lijn, dan komt er op die plek een stuurpunt bij. Een stuk dat alleen met een grote omweg
// kan (afgesloten strook, keren waar dat op de kaart niet mag) blijft zoals getekend.
import * as turf from '@turf/turf';

const M = { units: 'meters' };
const BASIS = (prof) => `https://routing.openstreetmap.de/routed-${prof}`;
const fmt = (p) => `${p[0].toFixed(6)},${p[1].toFixed(6)}`;
const wacht = (ms) => new Promise((r) => setTimeout(r, ms));
const STUK_M = 900; // lengte van een stuk
const AFWIJKING_M = 30; // zo ver mag de route van de getekende lijn liggen
const STRAAL_M = 45; // zo ver van de lijn mag de weg liggen

// Route langs stuurpunten { p, richting } (richting in graden, of null). Geeft { afstand, coords }.
async function route(prof, stuur) {
  let straal = stuur.map(() => STRAAL_M);
  let richting = stuur.map((s) => s.richting);
  for (let poging = 0; poging < 4; poging++) {
    const url = `${BASIS(prof)}/route/v1/driving/${stuur.map((s) => fmt(s.p)).join(';')}?overview=full&geometries=geojson&continue_straight=true`
      + `&radiuses=${straal.map((r) => (r == null ? 'unlimited' : r)).join(';')}&bearings=${richting.map((b) => (b == null ? '' : `${Math.round((b + 360) % 360)},50`)).join(';')}`;
    const r = await fetch(url);
    if (r.status === 429) { await wacht(1500 * (poging + 1)); continue; }
    const j = await r.json();
    if (j.code === 'Ok' && j.routes?.[0]) return { afstand: j.routes[0].distance, coords: j.routes[0].geometry.coordinates };
    // Geen weg binnen de straal of in die richting: eerst de richting loslaten, daarna de straal.
    if (j.code === 'NoSegment' || j.code === 'NoRoute') {
      if (richting.some((b) => b != null) && poging === 0) richting = richting.map((b, k) => (k === 0 || k === stuur.length - 1 ? b : null));
      else if (poging === 1) straal = straal.map(() => 120);
      else { richting = richting.map(() => null); straal = straal.map(() => null); }
      await wacht(200);
      continue;
    }
    throw new Error(j.message || j.code || 'geen route');
  }
  throw new Error('geen route');
}

// Geeft { coords, L0, L1, behouden, punten } terug; gooit een fout als niets lukt. voortgang(k, n) is optioneel.
export async function legLangsWeg(coords, prof = 'car', voortgang = null) {
  const ruw = coords.filter((p, k) => k === 0 || turf.distance(coords[k - 1], p, M) > 1);
  if (ruw.length < 2) throw new Error('te kort');
  // De vorm van de lijn, zonder de honderden punten van een eerdere route.
  let vorm = ruw;
  try { vorm = turf.simplify(turf.lineString(ruw), { tolerance: 0.00006, highQuality: true }).geometry.coordinates; } catch { /* zoals ze is */ }
  const lijn = turf.lineString(vorm);
  const L0 = turf.length(lijn, M);
  const n = Math.max(1, Math.round(L0 / STUK_M));
  const stap = L0 / n;
  const op = (m) => turf.along(lijn, Math.max(0, Math.min(L0, m)), M).geometry.coordinates;
  const richtingOp = (m) => { const a = op(Math.max(0, m - 8)); const b = op(Math.min(L0, m + 8)); return turf.bearing(a, b); };
  const uit = []; let behouden = 0; const punten = [];
  for (let k = 0; k < n; k++) {
    voortgang?.(k + 1, n);
    const m0 = k * stap; const m1 = k === n - 1 ? L0 : (k + 1) * stap;
    const getekend = turf.lineSliceAlong(lijn, m0, m1, M).geometry.coordinates;
    const deel = turf.lineString(getekend); const Ld = turf.length(deel, M);
    // Proefpunten om de 40 m: liggen die allemaal dicht bij de route?
    const proef = []; for (let d = 40; d < Ld - 20; d += 40) proef.push(d);
    let stuur = [{ p: op(m0), richting: richtingOp(m0), d: 0 }, { p: op(m1), richting: richtingOp(m1), d: Ld }];
    let beste = null;
    for (let ronde = 0; ronde < 4; ronde++) {
      let r = null;
      try { r = await route(prof, stuur); } catch { r = null; }
      await wacht(180);
      if (!r || r.coords.length < 2) break;
      const rl = turf.lineString(r.coords);
      let slechtst = 0; let waar = null;
      for (const d of proef) { const q = turf.along(deel, d, M); const a = turf.pointToLineDistance(q, rl, M); if (a > slechtst) { slechtst = a; waar = d; } }
      const omweg = r.afstand > Ld * 1.5 + 60;
      if (!omweg && (!beste || slechtst < beste.slechtst)) beste = { ...r, slechtst };
      if ((!omweg && slechtst <= AFWIJKING_M) || waar == null || stuur.some((s) => Math.abs(s.d - waar) < 30)) break;
      const a = turf.along(deel, Math.max(0, waar - 8), M).geometry.coordinates; const b = turf.along(deel, Math.min(Ld, waar + 8), M).geometry.coordinates;
      stuur = [...stuur, { p: turf.along(deel, waar, M).geometry.coordinates, richting: turf.bearing(a, b), d: waar }].sort((x, y) => x.d - y.d);
    }
    if (beste && beste.slechtst <= 90) { uit.push(...beste.coords); punten.push(op(m0)); }
    else { behouden += 1; uit.push(...getekend); punten.push(op(m0)); }
  }
  punten.push(op(L0));
  // Ontdubbelen van opeenvolgende (bijna) gelijke punten.
  const schoon = uit.filter((p, k) => k === 0 || Math.abs(p[0] - uit[k - 1][0]) > 1e-7 || Math.abs(p[1] - uit[k - 1][1]) > 1e-7);
  if (schoon.length < 2) throw new Error('geen weg gevonden');
  const L1 = turf.length(turf.lineString(schoon), M);
  return { coords: schoon, L0, L1, behouden, punten };
}
