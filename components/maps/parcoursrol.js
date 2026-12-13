// Werkplek In beeld, stap 1: wat is het parcours, welke lijnen sluiten het af, waar ligt de safetyzone en waar
// staat publiek. De rol hangt aan het item zelf (velden.parcours), niet aan de naam van de laag:
//   velden.parcours = { rol: 'parcours', hoofd?: true }   de lijn is (een) parcours
//                     { rol: 'afsluiting' }               hekkenlijn telt altijd mee
//                     { rol: 'geen' }                     hekkenlijn telt nooit mee
//                     { rol: 'geenpubliek' }              vlak waar geen publiek mag staan
//                     { publiek: false }                  achter deze afsluiting staat geen publiek
// Zonder rol wordt een hekkenlijn vanzelf een afsluiting als ze dichtbij en ongeveer evenwijdig loopt.
// Alles rekent in meter rond het eerste punt van het parcours (goed tot een paar km).

export const INBEELD_STANDAARD = { afstand: 15, hoek: 25 };
export const inbeeldInst = (plan) => ({ ...INBEELD_STANDAARD, ...(plan?.instellingen?.inbeeld || {}) });
export const rolVan = (it) => it?.velden?.parcours?.rol || null;
// Een voorstel komt alleen uit een laag die echt naar het parcours heet; een laag met routes (aanrijroute, shuttle) telt niet.
const isParcoursNaam = (l) => /parcours|omloop|wedstrijd|koers/i.test(l?.naam || '') && !/aanrij|shuttle|route|parking|omleiding/i.test(l?.naam || '');
const STAP = 2.5; // monsters langs een hekkenlijn (een nadar is 2,5 m)
const VAK = 5; // het parcours in vakken van 5 m, per kant
const isHekStandaard = (el) => !!el && ((el.tekenwijze === 'lijn' && /hek|afsluit|barrier|nadar|heras/i.test(`${el.categorie || ''} ${el.naam || ''}`)) || el.eigenschappen?.drager === 'hek');
// Een kabelbrug of kabelgoot is geen brug over het parcours.
const isBrugStandaard = (it, el) => { const n = `${it?.naam || ''} ${el?.naam || ''}`; return (/brug/i.test(n) && !/kabel|goot/i.test(n)) || Object.values(it?.velden?.stelling?.vakken || {}).some((v) => v?.doorgang); };

function stelsel(ref) {
  const k = Math.cos((ref[1] * Math.PI) / 180) * 111320; const ky = 110540;
  return { naar: (c) => [(c[0] - ref[0]) * k, (c[1] - ref[1]) * ky], terug: (p) => [ref[0] + p[0] / k, ref[1] + p[1] / ky] };
}
function meetlat(pts) {
  const som = [0];
  for (let i = 1; i < pts.length; i++) som.push(som[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, som, L: som[som.length - 1] };
}
// Het dichtste punt op de meetlat: meter langs de lijn, afstand, richting daar en aan welke kant p ligt.
function dichtste(ml, p) {
  let best = null;
  for (let i = 1; i < ml.pts.length; i++) {
    const a = ml.pts[i - 1]; const b = ml.pts[i]; const dx = b[0] - a[0]; const dy = b[1] - a[1]; const l2 = dx * dx + dy * dy;
    if (!(l2 > 0)) continue;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
    const q = [a[0] + dx * t, a[1] + dy * t]; const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (!best || d < best.d) { const l = Math.sqrt(l2); best = { d, m: ml.som[i - 1] + l * t, r: [dx / l, dy / l], kruis: dx * (p[1] - a[1]) - dy * (p[0] - a[0]) }; }
  }
  return best;
}
function puntOp(ml, m) {
  const mm = Math.max(0, Math.min(ml.L, m));
  for (let i = 1; i < ml.pts.length; i++) {
    if (ml.som[i] >= mm || i === ml.pts.length - 1) {
      const a = ml.pts[i - 1]; const b = ml.pts[i]; const l = ml.som[i] - ml.som[i - 1] || 1; const t = (mm - ml.som[i - 1]) / l;
      return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], r: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] };
    }
  }
  return { p: ml.pts[0], r: [1, 0] };
}
function inVlak(p, ring) {
  let binnen = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]; const b = ring[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) binnen = !binnen;
  }
  return binnen;
}
// Opeenvolgende vakken samennemen tot stukken { van, tot, … }.
function stukken(vakken, gelijk = () => true) {
  const uit = [];
  for (const v of [...vakken].sort((a, b) => a.i - b.i)) {
    const l = uit[uit.length - 1];
    if (l && l.tot === v.i * VAK && gelijk(l, v)) { l.tot = (v.i + 1) * VAK; l.n += 1; l.binnen = (l.binnen * (l.n - 1) + (v.binnen || 0)) / l.n; l.buiten = (l.buiten * (l.n - 1) + (v.buiten || 0)) / l.n; } else uit.push({ kant: v.kant, van: v.i * VAK, tot: (v.i + 1) * VAK, n: 1, binnen: v.binnen || 0, buiten: v.buiten || 0, reden: v.reden });
  }
  return uit;
}

// De lijn die het parcours is: zelf gekozen (hoofd), anders de eerste lijn met rol parcours, anders een voorstel
// uit een laag die naar het parcours genoemd is (dat moet de gebruiker nog bevestigen).
export function hoofdParcours(items, lagen) {
  const lijnen = (items || []).filter((x) => !x.verborgen && x.geometrie?.type === 'LineString' && x.geometrie.coordinates.length > 1);
  const gekozen = lijnen.filter((x) => rolVan(x) === 'parcours');
  const hoofd = gekozen.find((x) => x.velden.parcours.hoofd) || gekozen[0];
  if (hoofd) return { item: hoofd, voorstel: false, varianten: gekozen.filter((x) => x.id !== hoofd.id) };
  const ids = new Set((lagen || []).filter(isParcoursNaam).map((l) => l.id));
  const uitLaag = lijnen.filter((x) => ids.has(x.laag_id) && !x.element_id && !x.velden?.mob && !x.velden?.route && !x.velden?.stroom && !x.velden?.water && !x.velden?.tvkabel);
  if (!uitLaag.length) return { item: null, voorstel: false, varianten: [] };
  const lengte = (x) => { const s = stelsel(x.geometrie.coordinates[0]); return meetlat(x.geometrie.coordinates.map(s.naar)).L; };
  const langste = [...uitLaag].sort((a, b) => lengte(b) - lengte(a))[0];
  return { item: langste, voorstel: true, varianten: uitLaag.filter((x) => x.id !== langste.id) };
}

export function parcoursRollen({ items, lagen, elementenMap, inst = INBEELD_STANDAARD, isHek = isHekStandaard, isBrug = isBrugStandaard }) {
  const leeg = { hoofd: null, voorstel: false, varianten: 0, lengte: 0, afsluitingen: [], safety: 0, publiek: 0, geenPubliek: { totaal: 0, afgeleid: 0, getekend: 0, stukken: [] }, bruggen: [], banden: { safety: [], publiek: [] }, lijn: null };
  const { item: hoofd, voorstel, varianten } = hoofdParcours(items, lagen);
  if (!hoofd) return leeg;
  const S = stelsel(hoofd.geometrie.coordinates[0]);
  const P = meetlat(hoofd.geometrie.coordinates.map(S.naar));
  if (!(P.L > 1)) return leeg;
  const el = (it) => (it.element_id ? elementenMap?.get(it.element_id) : null);
  const maxHoek = Math.cos((Number(inst.hoek) || INBEELD_STANDAARD.hoek) * (Math.PI / 180));
  const maxD = Number(inst.afstand) || INBEELD_STANDAARD.afstand;
  const nVak = Math.max(1, Math.ceil((P.L - 0.5) / VAK));
  // vak → kant → Map(lijn-id → kleinste afstand)
  const vakken = new Map();
  const zet = (kant, i, id, d) => { const k = `${kant}:${i}`; if (!vakken.has(k)) vakken.set(k, new Map()); const m = vakken.get(k); if (!m.has(id) || d < m.get(id)) m.set(id, d); };
  const afsluitingen = [];
  for (const it of items || []) {
    if (it.id === hoofd.id || it.verborgen || it.geometrie?.type !== 'LineString' || rolVan(it) === 'parcours') continue;
    const rol = rolVan(it);
    if (rol === 'geen' || (rol !== 'afsluiting' && !isHek(el(it)))) continue;
    const ml = meetlat(it.geometrie.coordinates.map(S.naar));
    if (!(ml.L > 0.5)) continue;
    const n = Math.max(1, Math.round(ml.L / STAP)); const raak = [];
    for (let k = 0; k < n; k++) {
      const { p, r } = puntOp(ml, ((k + 0.5) * ml.L) / n);
      const q = dichtste(P, p);
      if (!q || q.d > maxD || q.d < 0.2) continue;
      if (Math.abs(r[0] * q.r[0] + r[1] * q.r[1]) < maxHoek) continue;
      raak.push({ m: q.m, d: q.d, kant: q.kruis > 0 ? 'links' : 'rechts' });
    }
    const langs = (raak.length * ml.L) / n;
    if (rol !== 'afsluiting' && (raak.length / n < 0.5 || langs < VAK)) continue;
    if (!raak.length) continue;
    const kant = raak.filter((x) => x.kant === 'links').length * 2 >= raak.length ? 'links' : 'rechts';
    const eigen = raak.filter((x) => x.kant === kant);
    for (const x of eigen) zet(kant, Math.min(Math.floor(x.m / VAK), nVak - 1), it.id, x.d);
    const ds = eigen.map((x) => x.d).sort((a, b) => a - b);
    afsluitingen.push({ id: it.id, naam: it.naam || el(it)?.naam || 'Hekkenlijn', kant, van: Math.min(...eigen.map((x) => x.m)), tot: Math.max(...eigen.map((x) => x.m)), lengte: ml.L, langs, afstand: ds[Math.floor(ds.length / 2)], bron: rol === 'afsluiting' ? 'zelf' : 'vanzelf', publiekUit: it.velden?.parcours?.publiek === false, binnen: 0, buiten: 0 });
  }
  const perId = new Map(afsluitingen.map((a) => [a.id, a]));
  // Vlakken Geen publiek, in meter.
  const verboden = (items || []).filter((x) => !x.verborgen && rolVan(x) === 'geenpubliek' && x.geometrie?.type === 'Polygon').map((x) => x.geometrie.coordinates[0].map(S.naar));
  const safetyV = []; const publiekV = []; const geenV = [];
  for (const kant of ['links', 'rechts']) {
    const teken = kant === 'links' ? 1 : -1;
    for (let i = 0; i < nVak; i++) {
      const m = vakken.get(`${kant}:${i}`);
      if (!m || !m.size) { geenV.push({ kant, i, reden: 'afsluiting' }); continue; }
      const rij = [...m.entries()].sort((a, b) => a[1] - b[1]);
      const binnen = rij[0]; const buiten = rij[rij.length - 1];
      if (rij.length > 1 && buiten[1] - binnen[1] >= 1) {
        safetyV.push({ kant, i, binnen: binnen[1], buiten: buiten[1] });
        perId.get(binnen[0]).binnen += 1; perId.get(buiten[0]).buiten += 1;
      }
      const { p, r } = puntOp(P, (i + 0.5) * VAK);
      const achter = [p[0] - r[1] * teken * (buiten[1] + 1.5), p[1] + r[0] * teken * (buiten[1] + 1.5)];
      if (perId.get(buiten[0]).publiekUit) geenV.push({ kant, i, reden: 'lijn' });
      else if (verboden.some((v) => inVlak(achter, v))) geenV.push({ kant, i, reden: 'vlak' });
      else publiekV.push({ kant, i, buiten: buiten[1], binnen: buiten[1] });
    }
  }
  for (const a of afsluitingen) a.soort = a.buiten > a.binnen ? 'publiek' : a.binnen > a.buiten ? 'parcours' : 'afsluiting';
  const perKant = (v, gelijk) => ['links', 'rechts'].flatMap((k) => stukken(v.filter((x) => x.kant === k), gelijk));
  const geenStukken = perKant(geenV, (l, v) => l.reden === v.reden);
  // Bruggen en kruisingen: een stelling met een doorgang, of iets dat brug heet, vlak bij het parcours.
  const bruggen = [];
  for (const it of items || []) {
    if (it.verborgen || !it.geometrie || !isBrug(it, el(it))) continue;
    const c = it.geometrie.type === 'Point' ? it.geometrie.coordinates : it.geometrie.type === 'Polygon' ? it.geometrie.coordinates[0][0] : it.geometrie.coordinates[0];
    const q = dichtste(P, S.naar(c));
    if (q && q.d <= 12) bruggen.push({ id: it.id, naam: it.naam || el(it)?.naam || 'Brug', m: q.m });
  }
  // Banden voor de kaart: een vlak tussen twee afstanden van het parcours, van meter tot meter.
  const band = (kant, van, tot, d0, d1) => {
    const teken = kant === 'links' ? 1 : -1; const ene = []; const andere = [];
    for (let m = van; m <= tot + 0.01; m += STAP) {
      const { p, r } = puntOp(P, Math.min(m, P.L));
      ene.push(S.terug([p[0] - r[1] * teken * d0, p[1] + r[0] * teken * d0])); andere.push(S.terug([p[0] - r[1] * teken * d1, p[1] + r[0] * teken * d1]));
    }
    const ring = [...ene, ...andere.reverse()]; ring.push(ring[0]);
    return { type: 'Polygon', coordinates: [ring] };
  };
  const safetyS = perKant(safetyV); const publiekS = perKant(publiekV);
  return {
    hoofd, voorstel, varianten: varianten.length, lengte: P.L,
    afsluitingen: afsluitingen.sort((a, b) => a.van - b.van),
    safety: safetyV.length * VAK, publiek: publiekV.length * VAK,
    geenPubliek: { totaal: geenV.length * VAK, afgeleid: geenV.filter((v) => v.reden === 'afsluiting').length * VAK, getekend: verboden.length, stukken: geenStukken },
    bruggen: bruggen.sort((a, b) => a.m - b.m),
    banden: {
      safety: safetyS.map((s) => ({ ...s, geometrie: band(s.kant, s.van, Math.min(s.tot, P.L), s.binnen, s.buiten) })),
      publiek: publiekS.map((s) => ({ ...s, geometrie: band(s.kant, s.van, Math.min(s.tot, P.L), s.buiten + 0.5, s.buiten + 3.5) })),
    },
    lijn: hoofd.geometrie,
  };
}

// Kaartlaag van de werkplek: het parcours, de afsluitingen, de safetyzone en de strook met publiek.
export function inbeeldGeojson(r, items) {
  const f = [];
  if (!r?.hoofd) return { type: 'FeatureCollection', features: f };
  for (const s of r.banden.publiek) f.push({ type: 'Feature', geometry: s.geometrie, properties: { soort: 'publiek' } });
  for (const s of r.banden.safety) f.push({ type: 'Feature', geometry: s.geometrie, properties: { soort: 'safety' } });
  const perId = new Map((items || []).map((x) => [x.id, x]));
  for (const a of r.afsluitingen) { const it = perId.get(a.id); if (it) f.push({ type: 'Feature', geometry: it.geometrie, properties: { soort: 'afsluiting', id: a.id } }); }
  f.push({ type: 'Feature', geometry: r.lijn, properties: { soort: r.voorstel ? 'voorstel' : 'parcours' } });
  return { type: 'FeatureCollection', features: f };
}

export function inbeeldCijfers(r) {
  if (!r?.hoofd) return 'Nog geen parcours gekozen';
  const m = (v) => `${Math.round(v).toLocaleString('nl-BE')} m`;
  return [`Parcours ${m(r.lengte)}`, `${r.afsluitingen.length} afsluiting${r.afsluitingen.length === 1 ? '' : 'en'}`, `Safetyzone ${m(r.safety)}`, `Publiek ${m(r.publiek)}`].join(' · ');
}
