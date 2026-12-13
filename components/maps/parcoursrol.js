import { stellingAnker, delenVan, stellingMaten, stellingAfgeleid, RAND, HOEKEN } from './stellingbouw';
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
// Stap 2: welke afsluiting mag bekleed worden. Per soort drager een regel (plan.instellingen.inbeeld.dragers[k]);
// per lijn kan je ervan afwijken (velden.parcours.bekleed) en stukken uitsluiten (velden.parcours.uit).
export const DOEKEN = [['spandoek', 'Spandoek'], ['boarding', 'Boarding'], ['herasdoek', 'Herasdoek'], ['paneel', 'Paneel'], ['doek', 'Doek']];
export const ZIJDEN = [['parcours', 'Parcours'], ['publiek', 'Publiek'], ['beide', 'Beide']];
export const UIT_REDENEN = ['Doorgang', 'Nooduitgang', 'Opening voor camera', 'Kruising'];
export const DRAGERS = [
  { k: 'schuin', naam: 'Schuine nadar', test: /schuin/i, hoogte: 0.95, doek: 'boarding', zijde: 'parcours', mag: true },
  { k: 'marathon', naam: 'Marathonhek', test: /marathon/i, hoogte: 1.1, doek: 'spandoek', zijde: 'beide', mag: true },
  { k: 'heras', naam: 'Heras', test: /heras|bouwhek/i, hoogte: 2, doek: 'herasdoek', zijde: 'publiek', mag: true },
  { k: 'net', naam: 'Paal en net', test: /paal en net|aardappel|\bnet\b/i, hoogte: 1, doek: 'spandoek', zijde: 'parcours', mag: true },
  { k: 'koord', naam: 'Paal en koord', test: /koord|lint/i, hoogte: 0.9, doek: 'spandoek', zijde: 'parcours', mag: true },
  { k: 'drape', naam: 'Pipe & drape', test: /drape/i, hoogte: 3, doek: 'doek', zijde: 'parcours', mag: false },
  { k: 'nadar', naam: 'Nadar', test: /nadar|dranghek/i, hoogte: 1.1, doek: 'spandoek', zijde: 'beide', mag: true },
  { k: 'brug', naam: 'Brugleuning', test: null, hoogte: 1.1, doek: 'spandoek', zijde: 'beide', mag: true },
  { k: 'ander', naam: 'Andere afsluiting', test: null, hoogte: 1, doek: 'spandoek', zijde: 'beide', mag: true },
];
export const dragerSoort = (it, el) => { const n = `${el?.naam || ''} ${it?.naam || ''}`; return (DRAGERS.find((d) => d.test && d.test.test(n)) || DRAGERS[DRAGERS.length - 1]).k; };
// Spandoeken hangen altijd aan de parcourskant (afspraak 13-12-2026); een oude keuze voor publiek of beide telt niet meer.
export const dragerRegel = (inst, k) => { const d = DRAGERS.find((x) => x.k === k) || DRAGERS[DRAGERS.length - 1]; const eigen = inst?.dragers?.[k] || {}; return { mag: eigen.mag ?? d.mag, zijde: 'parcours', doek: eigen.doek || d.doek, hoogte: Number(eigen.hoogte) > 0 ? Number(eigen.hoogte) : d.hoogte }; };
// Wat geldt voor deze lijn: de regel van haar soort, met wat op de lijn zelf gezet is erover.
export const lijnRegel = (it, inst, k) => { const b = dragerRegel(inst, k); const e = it?.velden?.parcours?.bekleed || {}; return { mag: e.mag ?? b.mag, zijde: 'parcours', doek: e.doek || b.doek, hoogte: Number(e.hoogte) > 0 ? Number(e.hoogte) : b.hoogte, eigen: Object.keys(e).length > 0 }; };
const overlap = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
// Van en tot langs het parcours; op een gesloten parcours kan een lijn over start en finish lopen.
function bereik(ms, L, gesloten) {
  const s = [...ms].sort((a, b) => a - b);
  if (gesloten && s.length > 1) {
    let gat = 0; let bij = -1;
    for (let i = 1; i < s.length; i++) if (s[i] - s[i - 1] > gat) { gat = s[i] - s[i - 1]; bij = i; }
    if (gat > L / 2) return { van: s[bij], tot: s[bij - 1], overStart: true };
  }
  return { van: s[0], tot: s[s.length - 1], overStart: false };
}
const STAP = 2.5; // monsters langs een hekkenlijn (een nadar is 2,5 m)
const VAK = 5; // het parcours in vakken van 5 m, per kant
const isHekStandaard = (el) => !!el && ((el.tekenwijze === 'lijn' && /hek|afsluit|barrier|nadar|heras/i.test(`${el.categorie || ''} ${el.naam || ''}`)) || el.eigenschappen?.drager === 'hek');
// Een kabelbrug of kabelgoot is geen brug over het parcours.
// De eigen naam van het item beslist; alleen zonder eigen naam telt de naam van het element (een stelling uit een
// brugsjabloon die "Cleaning station" heet, is geen brug).
const heetBrug = (it, el) => { const n = (it?.naam || '').trim() || el?.naam || ''; return /brug|tunnel|onderdoor|passerelle|overgang|kruising/i.test(n) && !/kabel|goot/i.test(n); };
// Lengte en breedte van een stelling uit haar vakken (standaard 2,07 m per vak, st.maten voor halve vakken).
function stellingMaat(st) {
  const sleutels = Object.keys(st?.vakken || {}).map((k) => k.split(',').map(Number)).filter((k) => k.length === 2 && k.every(Number.isFinite));
  if (!sleutels.length) return null;
  const som = (as, maten) => { const v = sleutels.map((k) => k[as]); let t = 0; for (let i = Math.min(...v); i <= Math.max(...v); i++) t += Number(maten?.[i]) || 2.07; return t; };
  return [som(0, st.maten?.x), som(1, st.maten?.y)];
}
const heeftDoorgang = (it) => Object.values(it?.velden?.stelling?.vakken || {}).some((v) => v?.doorgang);
const isBrugStandaard = (it, el) => heetBrug(it, el) || heeftDoorgang(it);

const hoogteStandaard = (it, el) => Number(it?.velden?.hoogte) || Number(el?.hoogte_m) || 0;
const platStandaard = (it, el) => (it?.velden?.vloer != null ? !!it.velden.vloer : !!(el?.eigenschappen?.vloer ?? el?.eigenschappen?.module));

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

// Het punt op een afsluiting op l meter langs de lijn zelf, met de richting naar het parcours van het dichtste monster.
function puntOpLijn(a, l) {
  if (!a.opLijn?.length) return null;
  let best = a.opLijn[0]; for (const x of a.opLijn) if (Math.abs(x.l - l) < Math.abs(best.l - l)) best = x;
  return { l, p: puntOp(a.ml, Math.max(0, Math.min(a.lengte, l))).p, naar: best.naar };
}
// Het punt op een afsluiting bij parcoursmeter m (tussen twee monsters in), met de richting naar het parcours.
function puntBij(a, m) {
  const ms = a.monsters; if (!ms.length) return null;
  if (m <= ms[0].m) return verleng(ms[0], ms[1], m); if (m >= ms[ms.length - 1].m) return verleng(ms[ms.length - 1], ms[ms.length - 2], m);
  for (let i = 1; i < ms.length; i++) if (ms[i].m >= m) { const a0 = ms[i - 1]; const a1 = ms[i]; const t = (m - a0.m) / ((a1.m - a0.m) || 1); return { m, p: [a0.p[0] + (a1.p[0] - a0.p[0]) * t, a0.p[1] + (a1.p[1] - a0.p[1]) * t], naar: a0.naar }; }
  return null;
}
// Voorbij het eerste of laatste monster: een halve stap verder in dezelfde richting (hoogstens 1,5 m).
function verleng(rand, buur, m) {
  if (!buur || buur.m === rand.m) return { m, p: rand.p, naar: rand.naar };
  const t = Math.max(-0.6, Math.min(0.6, (m - rand.m) / (buur.m - rand.m)));
  return { m, p: [rand.p[0] + (buur.p[0] - rand.p[0]) * t, rand.p[1] + (buur.p[1] - rand.p[1]) * t], naar: rand.naar };
}
// Waar klik je met het penseel: de dichtste afsluiting (binnen tol meter), de zijde (parcours of publiek) en het
// vak van 5 m. Het raster begint aan het begin van de lijn (een naad) en telt in meter langs de lijn zelf;
// rest = 'leeg' laat een korter laatste vak weg.
export function doekTreffer(r, lngLat, tol = 3, rest = 'afsnijden') {
  if (!r?.hoofd || !r.lijn) return null;
  const S = stelsel(r.lijn.coordinates[0]); const k = S.naar(lngLat);
  let best = null;
  for (const a of r.afsluitingen) {
    if (!a.regel.mag) continue;
    // Afstand tot de lijn zelf (niet tot een monster om de 2,5 m): diep ingezoomd klik je er anders naast.
    const q = dichtste(a.ml, k); if (!q || q.d > tol || (best && q.d >= best.d)) continue;
    let x = a.opLijn[0]; for (const y of a.opLijn) if (Math.abs(y.l - q.m) < Math.abs(x.l - q.m)) x = y;
    if (Math.abs(x.l - q.m) > a.perMonster) continue; // dit stuk van de lijn ligt niet langs het parcours
    best = { d: q.d, a, x, l: q.m };
  }
  if (!best) return null;
  const { a, x, l } = best;
  // Het doek hangt aan de parcourskant. Ligt er aan beide kanten parcours (x.beide), dan telt de kant waar je klikt:
  // aan de andere kant is het de tweede parcourskant (zijde 'publiek').
  const qk = dichtste(a.ml, k); const geklikt = qk && qk.kruis > 0 ? 1 : -1;
  const zijde = x.beide && geklikt !== (x.zl || 1) ? 'publiek' : 'parcours';
  if (a.uit.some((u) => x.m >= u.van && x.m <= u.tot)) return { id: a.id, a, zijde, mag: false };
  // In meter langs de lijn zelf: een lijn die om een bocht plooit, ligt twee keer langs dezelfde parcoursmeter.
  const begin = 0; const einde = Math.round(a.lengte * 100) / 100;
  const n = Math.max(0, Math.floor(Math.min(l, einde - 0.01) / VAK)); const van = n * VAK; const tot = Math.min(einde, van + VAK);
  if (rest === 'leeg' && tot - van < VAK - 0.05) return { id: a.id, a, zijde, mag: false };
  return { id: a.id, a, zijde, mag: true, vak: n, van, tot, begin, einde, beide: !!x.beide };
}
// De doeken van een lijn na het zetten van een partner (of null = weghalen) op [van, tot] aan de gegeven zijden.
export function doekZet(doeken, { partner, van, tot, zijden }) {
  const uit = [];
  for (const d of doeken || []) {
    if (!zijden.includes(d.zijde) || d.tot <= van + 0.01 || d.van >= tot - 0.01) { uit.push({ ...d }); continue; }
    if (d.van < van - 0.01) uit.push({ ...d, tot: van });
    if (d.tot > tot + 0.01) uit.push({ ...d, van: tot });
  }
  if (partner) for (const z of zijden) uit.push({ p: partner, van, tot, zijde: z });
  // Stukken van dezelfde partner aan dezelfde zijde die aansluiten, samennemen.
  uit.sort((a, b) => (a.zijde === b.zijde ? a.van - b.van : a.zijde < b.zijde ? -1 : 1));
  const samen = [];
  for (const d of uit) { const l = samen[samen.length - 1]; if (l && l.zijde === d.zijde && l.p === d.p && Math.abs(l.tot - d.van) < 0.05) l.tot = d.tot; else samen.push({ p: d.p, van: Math.round(d.van * 100) / 100, tot: Math.round(d.tot * 100) / 100, zijde: d.zijde }); }
  for (const d of samen) d.tot = Math.round(d.tot * 100) / 100;
  return samen;
}
// Hangt op [van, tot] aan deze zijde al overal deze partner?
export const doekVol = (doeken, { partner, van, tot, zijde }) => (doeken || []).some((d) => d.p === partner && d.zijde === zijde && d.van <= van + 0.05 && d.tot >= tot - 0.05);

// Een verdeling van partners over het parcours inlezen (bv. de zones uit de Publitool): elke zone is een stuk van
// een eigen parcourslijn met een partner. Het stuk wordt op het hoofdparcours van het plan gelegd; de binnenste
// afsluiting aan elke kant krijgt daar de partner, aan de parcourskant, per vak van 5 m op de lijn.
// bestand = { parcours: [[lng, lat]], gesloten, eenheid: 'punt' | 'meter', partners: [{ id, naam, kleur }], zones: [{ partner, van, tot }] }
// eenheid 'punt': van en tot = nummer van het punt + het deel van het stuk tot het volgende punt.
// Geeft { partners (de nieuwe lijst voor het plan), items: [{ id, doeken }], zones, niet, meter }.
export function verdelingInlezen(r, bestand, bestaande = [], { maxAfstand = 25 } = {}) {
  if (!r?.hoofd || !r.lijn || !Array.isArray(bestand?.parcours) || bestand.parcours.length < 2 || !Array.isArray(bestand.zones)) return null;
  const S = stelsel(r.lijn.coordinates[0]); const P = meetlat(r.lijn.coordinates.map(S.naar));
  const ruw = bestand.parcours.map(S.naar); if (bestand.gesloten && Math.hypot(ruw[0][0] - ruw[ruw.length - 1][0], ruw[0][1] - ruw[ruw.length - 1][1]) > 0.5) ruw.push(ruw[0]);
  const B = meetlat(ruw);
  const naarM = (v) => { if (bestand.eenheid !== 'punt') return Number(v) || 0; const i = Math.max(0, Math.min(B.som.length - 2, Math.floor(v))); return B.som[i] + (B.som[i + 1] - B.som[i]) * Math.max(0, Math.min(1, v - i)); };
  // Partners: wie al bestaat (zelfde naam) blijft, de rest komt erbij met de kleur uit het bestand.
  const partners = (bestaande || []).map((x) => ({ ...x })); const pid = new Map();
  for (const x of bestand.partners || []) {
    const naam = String(x.naam || '').trim(); if (!naam) continue;
    let p = partners.find((y) => String(y.naam || '').trim().toLowerCase() === naam.toLowerCase());
    if (!p) { p = { id: `p${partners.length.toString(36)}${Math.abs(hashTekst(naam)).toString(36)}`, naam, kleur: /^#[0-9a-f]{6}$/i.test(x.kleur || '') ? x.kleur.toUpperCase() : '#1D4ED8', contract: 0 }; partners.push(p); }
    pid.set(x.id, p.id);
  }
  // De binnenste afsluiting per kant en per vak van 5 m parcours.
  const binnen = new Map();
  for (const a of r.afsluitingen) { if (!a.regel.mag) continue; for (const x of a.opLijn) { const k = `${a.kant}:${Math.floor(x.m / VAK)}`; if (!binnen.has(k) || x.d < binnen.get(k)) binnen.set(k, x.d); } }
  const doeken = new Map(r.afsluitingen.map((a) => [a.id, a.doeken.map((d) => ({ ...d }))])); const geraakt = new Set();
  let zones = 0; let niet = 0;
  for (const z of bestand.zones) {
    const partner = pid.get(z.partner); if (!partner) { niet += 1; continue; }
    const van = naarM(z.van); let tot = naarM(z.tot); if (tot < van) tot += B.L;
    const ms = new Set();
    for (let s = van; s <= tot + 0.01; s += 0.5) { const q = dichtste(P, puntOp(B, s % B.L).p); if (q && q.d <= maxAfstand) ms.add(Math.floor(q.m)); }
    let raak = false;
    for (const a of r.afsluitingen) {
      if (!a.regel.mag || !(a.regel.zijde === 'beide' || a.regel.zijde === 'parcours')) continue;
      const cellen = new Set();
      for (const x of a.opLijn) { if (!ms.has(Math.floor(x.m)) || x.d > binnen.get(`${a.kant}:${Math.floor(x.m / VAK)}`) + 0.75 || a.uit.some((u) => x.m >= u.van && x.m <= u.tot)) continue; cellen.add(Math.floor(x.l / VAK)); }
      if (!cellen.size) continue;
      let lijst = doeken.get(a.id); const einde = Math.round(a.lengte * 100) / 100;
      for (const c of cellen) lijst = doekZet(lijst, { partner, van: c * VAK, tot: Math.min(einde, (c + 1) * VAK), zijden: ['parcours'] });
      doeken.set(a.id, lijst); geraakt.add(a.id); raak = true;
    }
    if (raak) zones += 1; else niet += 1;
  }
  const items = [...geraakt].map((id) => ({ id, doeken: doeken.get(id) }));
  return { partners, items, zones, niet, meter: items.reduce((t, x) => t + x.doeken.reduce((u, d) => u + (d.tot - d.van), 0), 0) };
}
function hashTekst(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }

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

// De richting naar de parcourskant op het eerste stuk van het doek (links = 1, rechts = -1 van de lijn): in een bocht
// telt de lijn op die plek, niet de rechte van begin naar einde. zk op het doek: 1 = rechts, -1 = links (kaart, camerabeeld).
function kantNormaal(pts, zl) { const a = pts[0]; const b = pts[1] || pts[0]; const dx = b[0] - a[0]; const dy = b[1] - a[1]; const L = Math.hypot(dx, dy) || 1; return [(-dy / L) * zl, (dx / L) * zl]; }
// Hoogte van het dek onder een leuning van een brug op l meter langs die leuning.
function opHoogte(a, l) { const s = a.ml.som; const h = a.hoogtes; for (let i = 1; i < s.length; i++) if (l <= s[i] + 1e-6) { const t = s[i] > s[i - 1] ? (l - s[i - 1]) / (s[i] - s[i - 1]) : 0; return (h[i - 1] ?? 0) + ((h[i] ?? 0) - (h[i - 1] ?? 0)) * Math.max(0, Math.min(1, t)); } return h[h.length - 1] ?? 0; }

// De leuningen van een brug uit de stellingbouwer als lijnen waarop je doeken kan hangen: de randen met een leuning
// (stellingAfgeleid) en het passtuk tussen delen, aan elkaar geregen zolang ze ongeveer rechtdoor lopen.
// id = brug-id + '~' + sleutel; de doeken staan op de brug in velden.parcours.leuningen[sleutel].
export function brugLeuningen(items, el = () => null) {
  const uit = [];
  for (const it of items || []) {
    if (it.verborgen || it.geometrie?.type !== 'LineString' || !it.velden?.stelling?.vakken || !heetBrug(it, el(it))) continue;
    const st = it.velden.stelling; const Si = stelsel(it.geometrie.coordinates[0]); const A = stellingAnker(it.geometrie.coordinates.map(Si.naar));
    let delen; try { delen = delenVan(st); } catch { continue; }
    const seg = [];
    for (const dl of delen) {
      const M = stellingMaten(dl.d); let af; try { af = stellingAfgeleid(dl.d, { verbonden: dl.verbonden }); } catch { continue; }
      const W = (i, j, c) => A.naarWereld(dl.T([M.x(i + HOEKEN[c][0]), M.y(j + HOEKEN[c][1])]));
      for (const r of af.randen || []) { if (!r.leuning || r.k >= 4) continue; const [ca, cb] = RAND[r.k]; seg.push({ a: W(r.i, r.j, ca), b: W(r.i, r.j, cb), ha: Number(r.ha) || 0, hb: Number(r.hb) || 0, s: `${dl.id}:${r.s}` }); }
      (dl.wig?.randen || []).forEach(([q1, q2], n) => seg.push({ a: A.naarWereld(q1), b: A.naarWereld(q2), ha: Number(dl.wig.h) || 0, hb: Number(dl.wig.h) || 0, s: `${dl.id}:wig${n}` }));
    }
    const gelijk = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.08;
    const recht = (u, v) => { const lu = Math.hypot(u[0], u[1]); const lv = Math.hypot(v[0], v[1]); return lu > 0 && lv > 0 && (u[0] * v[0] + u[1] * v[1]) / (lu * lv) > 0.8; };
    const vrij = new Set(seg.map((_, i) => i));
    while (vrij.size) {
      const i0 = vrij.values().next().value; vrij.delete(i0);
      const k = [{ p: seg[i0].a, h: seg[i0].ha }, { p: seg[i0].b, h: seg[i0].hb }]; const sleutels = [seg[i0].s];
      let groei = true;
      while (groei) {
        groei = false;
        for (const i of vrij) {
          const g = seg[i]; const e = k[k.length - 1].p; const vo = k[k.length - 2].p; const b = k[0].p; const na = k[1].p;
          const rEind = [e[0] - vo[0], e[1] - vo[1]]; const rBegin = [na[0] - b[0], na[1] - b[1]];
          if (gelijk(g.a, e) && recht(rEind, [g.b[0] - g.a[0], g.b[1] - g.a[1]])) k.push({ p: g.b, h: g.hb });
          else if (gelijk(g.b, e) && recht(rEind, [g.a[0] - g.b[0], g.a[1] - g.b[1]])) k.push({ p: g.a, h: g.ha });
          else if (gelijk(g.b, b) && recht([g.b[0] - g.a[0], g.b[1] - g.a[1]], rBegin)) k.unshift({ p: g.a, h: g.ha });
          else if (gelijk(g.a, b) && recht([g.a[0] - g.b[0], g.a[1] - g.b[1]], rBegin)) k.unshift({ p: g.b, h: g.hb });
          else continue;
          sleutels.push(g.s); vrij.delete(i); groei = true; break;
        }
      }
      const sleutel = sleutels.sort()[0];
      uit.push({ id: `${it.id}~${sleutel}`, naam: `${it.naam || 'Brug'} · leuning`, element_id: it.element_id, geometrie: { type: 'LineString', coordinates: k.map((x) => Si.terug(x.p)) }, velden: { parcours: { rol: 'afsluiting', doeken: it.velden?.parcours?.leuningen?.[sleutel] || [] } }, _brug: it.id, _sleutel: sleutel, _hoogtes: k.map((x) => x.h) });
    }
  }
  return uit;
}
// Doeken van een lijn lezen en schrijven; een leuning van een brug (id met ~) bewaart ze op de brug zelf.
export function doekenVan(items, id) {
  const [basis, sleutel] = String(id).split('~'); const it = (items || []).find((x) => x.id === basis); if (!it) return null;
  const lijst = sleutel ? it.velden?.parcours?.leuningen?.[sleutel] : it.velden?.parcours?.doeken;
  return { it, huidig: Array.isArray(lijst) ? lijst : [] };
}
export function metDoeken(it, id, doeken) {
  const sleutel = String(id).split('~')[1]; const parcours = { ...(it.velden?.parcours || {}) };
  if (sleutel) { const l = { ...(parcours.leuningen || {}) }; if (doeken.length) l[sleutel] = doeken; else delete l[sleutel]; if (Object.keys(l).length) parcours.leuningen = l; else delete parcours.leuningen; }
  else if (doeken.length) parcours.doeken = doeken; else delete parcours.doeken;
  const velden = { ...(it.velden || {}) }; if (Object.keys(parcours).length) velden.parcours = parcours; else delete velden.parcours;
  return { ...it, velden };
}

export function parcoursRollen({ items, lagen, elementenMap, inst = INBEELD_STANDAARD, isHek = isHekStandaard, isBrug = isBrugStandaard, hoogteVan = hoogteStandaard }) {
  const leeg = { hoofd: null, voorstel: false, varianten: 0, lengte: 0, afsluitingen: [], safety: 0, publiek: 0, geenPubliek: { totaal: 0, afgeleid: 0, object: 0, getekend: 0, stukken: [] }, bruggen: [], banden: { safety: [], publiek: [], geen: [] }, lijn: null, partners: [], doekStukken: [], gehangen: 0, bekleed: { mag: 0, lijn: 0, niet: 0, perSoort: [] }, gesloten: false, merken: [] };
  const { item: hoofd, voorstel, varianten } = hoofdParcours(items, lagen);
  if (!hoofd) return leeg;
  const S = stelsel(hoofd.geometrie.coordinates[0]);
  const P = meetlat(hoofd.geometrie.coordinates.map(S.naar));
  if (!(P.L > 1)) return leeg;
  const el = (it) => (it.element_id ? elementenMap?.get(it.element_id) : null);
  const maxHoek = Math.cos((Number(inst.hoek) || INBEELD_STANDAARD.hoek) * (Math.PI / 180));
  const maxD = Number(inst.afstand) || INBEELD_STANDAARD.afstand;
  const eerste = P.pts[0]; const laatste = P.pts[P.pts.length - 1];
  const gesloten = P.L > 60 && Math.hypot(eerste[0] - laatste[0], eerste[1] - laatste[1]) < 15;
  // Wat hoog genoeg is om publiek weg te houden: tenten, containers, stellingen (geen vloeren of rijplaten).
  const objecten = [];
  for (const it of items || []) {
    if (it.verborgen || it.geometrie?.type !== 'Polygon' || !it.element_id || rolVan(it)) continue;
    const e = el(it); if (platStandaard(it, e) || hoogteVan(it, e) < 1.5) continue;
    const ring = it.geometrie.coordinates[0].map(S.naar); const xs = ring.map((c) => c[0]); const ys = ring.map((c) => c[1]);
    objecten.push({ ring, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) });
  }
  const inObject = (q) => objecten.some((o) => q[0] >= o.x0 && q[0] <= o.x1 && q[1] >= o.y0 && q[1] <= o.y1 && inVlak(q, o.ring));
  const nVak = Math.max(1, Math.ceil((P.L - 0.5) / VAK));
  // vak → kant → Map(lijn-id → kleinste afstand)
  const vakken = new Map();
  const zet = (kant, i, id, d) => { const k = `${kant}:${i}`; if (!vakken.has(k)) vakken.set(k, new Map()); const m = vakken.get(k); if (!m.has(id) || d < m.get(id)) m.set(id, d); };
  const afsluitingen = [];
  // Alle hekkenlijnen als muurtjes (rooster van 10 m): een doek kijkt niet door een ander hek heen naar het parcours.
  // Zo hangt in een smalle tong tussen twee doorgangen elk been aan zijn eigen kant, niet aan de kant van het dichtste stuk.
  const ROOSTER = 10; const muren = new Map();
  for (const it of items || []) {
    if (it.id === hoofd.id || it.verborgen || it.geometrie?.type !== 'LineString') continue;
    const rl = rolVan(it); if (rl === 'parcours' || rl === 'geen' || (rl !== 'afsluiting' && !isHek(el(it)))) continue;
    const pts = it.geometrie.coordinates.map(S.naar);
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1]; const b = pts[i];
      for (let ix = Math.floor(Math.min(a[0], b[0]) / ROOSTER); ix <= Math.floor(Math.max(a[0], b[0]) / ROOSTER); ix++)
        for (let iy = Math.floor(Math.min(a[1], b[1]) / ROOSTER); iy <= Math.floor(Math.max(a[1], b[1]) / ROOSTER); iy++) { const k = `${ix},${iy}`; if (!muren.has(k)) muren.set(k, []); muren.get(k).push([a, b]); }
    }
  }
  const geblokt = (a, b) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!(L > 0.6)) return false; const gezien = new Set();
    for (let ix = Math.floor(Math.min(a[0], b[0]) / ROOSTER); ix <= Math.floor(Math.max(a[0], b[0]) / ROOSTER); ix++)
      for (let iy = Math.floor(Math.min(a[1], b[1]) / ROOSTER); iy <= Math.floor(Math.max(a[1], b[1]) / ROOSTER); iy++) {
        for (const m of muren.get(`${ix},${iy}`) || []) {
          if (gezien.has(m)) continue; gezien.add(m);
          const [c, d] = m; const rx = b[0] - a[0]; const ry = b[1] - a[1]; const sx = d[0] - c[0]; const sy = d[1] - c[1];
          const n = rx * sy - ry * sx; if (Math.abs(n) < 1e-9) continue;
          const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / n; const u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / n;
          if (u >= 0 && u <= 1 && t * L > 0.3 && (1 - t) * L > 0.3) return true;
        }
      }
    return false;
  };
  for (const it of [...(items || []), ...brugLeuningen(items, el)]) {
    if (it.id === hoofd.id || it.verborgen || it.geometrie?.type !== 'LineString' || rolVan(it) === 'parcours') continue;
    const rol = rolVan(it);
    if (rol === 'geen' || (rol !== 'afsluiting' && !isHek(el(it)))) continue;
    const ml = meetlat(it.geometrie.coordinates.map(S.naar));
    if (!(ml.L > 0.5)) continue;
    const n = Math.max(1, Math.round(ml.L / STAP)); const raak = []; const los = [];
    for (let k = 0; k < n; k++) {
      const { p, r } = puntOp(ml, ((k + 0.5) * ml.L) / n);
      let q = dichtste(P, p);
      if (!q) continue;
      let qp = puntOp(P, q.m).p;
      // Staat er een ander hek tussen deze plek en het dichtste stuk parcours? Zoek dan het parcours aan de andere kant.
      if (q.d <= maxD && !it._brug && geblokt(p, qp)) {
        const links = r[0] * (qp[1] - p[1]) - r[1] * (qp[0] - p[0]) > 0; const o = links ? [r[1], -r[0]] : [-r[1], r[0]];
        for (const sAf of [q.d, q.d * 2, maxD]) {
          const q2 = dichtste(P, [p[0] + o[0] * sAf, p[1] + o[1] * sAf]); if (!q2) continue;
          const qp2 = puntOp(P, q2.m).p; const links2 = r[0] * (qp2[1] - p[1]) - r[1] * (qp2[0] - p[0]) > 0;
          if (links2 === links || geblokt(p, qp2)) continue;
          q = { ...q2, d: Math.hypot(qp2[0] - p[0], qp2[1] - p[1]), kruis: q2.r[0] * (p[1] - qp2[1]) - q2.r[1] * (p[0] - qp2[0]) }; qp = qp2; break;
        }
      }
      if (q.d > maxD || q.d < 0.2) continue;
      // Dwars op het parcours (bv. in de hoek): onthouden; tot 5 m naast een stuk dat wel langs het parcours ligt telt
      // het mee, zodat een doek tot in de hoek kan hangen.
      if (Math.abs(r[0] * q.r[0] + r[1] * q.r[1]) < maxHoek) { los.push({ l: ((k + 0.5) * ml.L) / n, d: q.d, c: S.terug(p), p }); continue; }
      const nl = Math.hypot(qp[0] - p[0], qp[1] - p[1]) || 1;
      const naar = [(qp[0] - p[0]) / nl, (qp[1] - p[1]) / nl];
      // zl: ligt het parcours links (1) of rechts (-1) van de lijn, in haar eigen richting op deze plek.
      const zl = r[0] * naar[1] - r[1] * naar[0] >= 0 ? 1 : -1;
      // Ligt er aan de andere kant van de lijn ook parcours (evenwijdig, binnen bereik, geen hek ertussen)? Dan mag
      // daar een tweede doek hangen (zijde 'publiek' = de tweede parcourskant).
      let beide = false;
      if (!it._brug) {
        const o = [-naar[0], -naar[1]];
        for (const sAf of [1.5, maxD / 2, maxD]) {
          const q2 = dichtste(P, [p[0] + o[0] * sAf, p[1] + o[1] * sAf]); if (!q2) continue;
          const qp2 = puntOp(P, q2.m).p; const d2 = Math.hypot(qp2[0] - p[0], qp2[1] - p[1]);
          const zl2 = r[0] * (qp2[1] - p[1]) - r[1] * (qp2[0] - p[0]) >= 0 ? 1 : -1;
          if (zl2 === zl || d2 > maxD || d2 < 0.2 || Math.abs(r[0] * q2.r[0] + r[1] * q2.r[1]) < maxHoek || geblokt(p, qp2)) continue;
          beide = true; break;
        }
      }
      raak.push({ m: q.m, l: ((k + 0.5) * ml.L) / n, d: q.d, kant: q.kruis > 0 ? 'links' : 'rechts', c: S.terug(p), p, naar, zl, beide });
    }
    if (raak.length) for (const x of los) {
      let b = raak[0]; for (const y of raak) if (Math.abs(y.l - x.l) < Math.abs(b.l - x.l)) b = y;
      if (Math.abs(b.l - x.l) <= VAK) raak.push({ ...x, m: b.m, kant: b.kant, naar: b.naar, zl: b.zl, hoek: true });
    }
    const langs = (raak.length * ml.L) / n;
    if (rol !== 'afsluiting' && (raak.length / n < 0.5 || langs < VAK)) continue;
    if (!raak.length) continue;
    const kant = raak.filter((x) => x.kant === 'links').length * 2 >= raak.length ? 'links' : 'rechts';
    const eigen = raak.filter((x) => x.kant === kant);
    for (const x of eigen) zet(kant, Math.min(Math.floor(x.m / VAK), nVak - 1), it.id, x.d);
    const ds = eigen.map((x) => x.d).sort((a, b) => a - b);
    const b = bereik(eigen.map((x) => x.m), P.L, gesloten);
    const drager = it._brug ? 'brug' : dragerSoort(it, el(it)); const regel = lijnRegel(it, inst, drager);
    const uit = (Array.isArray(it.velden?.parcours?.uit) ? it.velden.parcours.uit : []).filter((u) => Number(u.tot) > Number(u.van));
    const perMonster = ml.L / n;
    const inUit = (m) => uit.some((u) => m >= u.van && m <= u.tot);
    const magM = regel.mag ? eigen.filter((x) => !inUit(x.m)).length * perMonster : 0;
    afsluitingen.push({ id: it.id, naam: it.naam || el(it)?.naam || 'Hekkenlijn', kant, van: b.van, tot: b.tot, overStart: b.overStart, lengte: ml.L, langs: eigen.length * perMonster, afstand: ds[Math.floor(ds.length / 2)], bron: it._brug ? 'brug' : rol === 'afsluiting' ? 'zelf' : 'vanzelf', geometrie: it.geometrie, brug: it._brug || null, sleutel: it._sleutel || null, hoogtes: it._hoogtes || null, publiekUit: it.velden?.parcours?.publiek === false, binnen: 0, buiten: 0,
      monsters: [...eigen].sort((x, y) => x.m - y.m), opLijn: [...eigen].sort((x, y) => x.l - y.l), ml, perMonster, doeken: (Array.isArray(it.velden?.parcours?.doeken) ? it.velden.parcours.doeken : []).filter((d) => d && d.p && Number(d.tot) > Number(d.van) && (d.zijde === 'parcours' || d.zijde === 'publiek')),
      drager, regel, uit, magM, magZ: magM + (regel.mag ? eigen.filter((x) => x.beide && !inUit(x.m)).length * perMonster : 0), nietM: eigen.length * perMonster - magM, uitLijnen: regel.mag ? uit.map((u) => eigen.filter((x) => x.m >= u.van && x.m <= u.tot).sort((x, y) => x.m - y.m).map((x) => x.c)).filter((c) => c.length > 1) : [] });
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
      if (perId.get(buiten[0]).publiekUit) geenV.push({ kant, i, reden: 'lijn', buiten: buiten[1], binnen: buiten[1] });
      else if (verboden.some((v) => inVlak(achter, v))) geenV.push({ kant, i, reden: 'vlak', buiten: buiten[1], binnen: buiten[1] });
      else if (inObject(achter) || inObject([p[0] - r[1] * teken * (buiten[1] + 4), p[1] + r[0] * teken * (buiten[1] + 4)])) geenV.push({ kant, i, reden: 'object', buiten: buiten[1], binnen: buiten[1] });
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
    const ring = it.geometrie.type === 'Polygon' ? it.geometrie.coordinates[0].map(S.naar) : null;
    const c = ring ? [ring.reduce((t, x) => t + x[0], 0) / ring.length, ring.reduce((t, x) => t + x[1], 0) / ring.length] : S.naar(it.geometrie.type === 'Point' ? it.geometrie.coordinates : it.geometrie.coordinates[0]);
    const q = dichtste(P, c);
    if (!q || q.d > 12) continue;
    // Loopt het parcours door de voetafdruk? (bij een punt: binnen 3 m)
    let kruist = false;
    if (ring) for (let m = q.m - 20; m <= q.m + 20 && !kruist; m += 1) kruist = inVlak(puntOp(P, m).p, ring);
    // Wat brug heet telt altijd; een stelling met een doorgang alleen als het parcours erdoor loopt.
    if (!heetBrug(it, el(it)) && isBrug === isBrugStandaard && !kruist) continue;
    const sm = !ring ? stellingMaat(it.velden?.stelling) : null;
    // Leuning aan beide kanten: de omtrek min de twee korte kopse kanten.
    let leuning = 0;
    if (ring && ring.length > 3) { const z = []; for (let i = 1; i < ring.length; i++) z.push(Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1])); const lang = z.filter((x) => x > 0.05); leuning = Math.max(0, lang.reduce((t, x) => t + x, 0) - 2 * Math.min(...lang)); }
    if (sm) leuning = 2 * Math.max(sm[0], sm[1]);
    const trappen = Object.values(it.velden?.stelling?.vakken || {}).filter((v) => ['trap', 'vtrap', 'trapblok'].includes(v?.soort)).length;
    bruggen.push({ id: it.id, naam: it.naam || el(it)?.naam || 'Brug', m: q.m, kruist, leuning, trappen });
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
  // Stap 3: wat er per partner hangt. Een doek telt waar de lijn bekleed mag worden, aan een zijde die mag, buiten de vrijgelaten stukken.
  const partners = (Array.isArray(inst.partners) ? inst.partners : []).map((x) => ({ ...x, contract: Number(x.contract) || 0, gehangen: 0, stukken: 0, perDoek: {} }));
  const perPartner = new Map(partners.map((x) => [x.id, x]));
  const doekStukken = [];
  for (const a of afsluitingen) {
    a.hangt = 0;
    for (const d of a.doeken) {
      const pt = perPartner.get(d.p); if (!pt || !a.regel.mag || !(d.zijde === 'parcours' || d.zijde === 'publiek')) continue;
      const tweede = d.zijde === 'publiek'; // de tweede parcourskant: enkel waar er aan beide kanten parcours ligt
      // Per vak van 5 m (het ontwerp is opgemaakt per 5 m en wordt herhaald): een vak telt voor zijn volle lengte
      // als er daar lijn langs het parcours ligt die niet vrijgelaten is; een stuk lijn dat dwars staat, telt en
      // tekent niet. Op de kaart ligt het vakje 0,8 m naast de lijn.
      const teken = d.zijde === 'parcours' ? 1 : -1; let m = 0;
      for (let v0 = d.van; v0 < d.tot - 0.01; v0 += VAK) {
        const v1 = Math.min(d.tot, v0 + VAK);
        const in0 = a.opLijn.filter((x) => x.l >= v0 - 0.01 && x.l < v1 + 0.01 && (!tweede || x.beide) && !a.uit.some((u) => x.m >= u.van && x.m <= u.tot));
        if (!in0.length) continue;
        // Het doek volgt de lijn zelf, om de 1,25 m een punt, van rand tot rand: vakken sluiten naadloos aan en buigen mee.
        // Elk knikpunt van de lijn zit erin, zodat het doek in een bocht niet afsnijdt; daartussen om de 1,25 m.
        const ls = [v0, ...a.ml.som.filter((x) => x > v0 + 0.02 && x < v1 - 0.02), v1]; const lijnL = [];
        for (let k = 0; k < ls.length; k++) { if (k) { const n = Math.max(1, Math.ceil((ls[k] - ls[k - 1]) / 1.25)); for (let q = 1; q < n; q++) lijnL.push(ls[k - 1] + ((ls[k] - ls[k - 1]) * q) / n); } lijnL.push(ls[k]); }
        const pts = lijnL.map((l) => puntOpLijn(a, l)).filter(Boolean);
        if (pts.length < 2) continue;
        m += v1 - v0;
        // Aan welke kant van de lijn ligt het parcours, op elk punt (het dichtste meetpunt): in een haarspeld die binnen
        // dit vak omkeert, wisselt dat. Daar splitsen we het doek, zodat elk stuk aan zijn eigen parcourskant hangt.
        const zlVan = (l) => { let b = a.opLijn[0]; for (const y of a.opLijn) if (Math.abs(y.l - l) < Math.abs(b.l - l)) b = y; return b.zl || 1; };
        const zls = lijnL.map((l) => (tweede ? -zlVan(l) : zlVan(l))); const hs = a.hoogtes ? lijnL.map((l) => opHoogte(a, l)) : null;
        let i0 = 0;
        for (let i = 1; i <= pts.length; i++) {
          if (i < pts.length && zls[i] === zls[i0]) continue;
          const e = Math.min(pts.length - 1, i); const sub = pts.slice(i0, e + 1); if (sub.length >= 2) {
            const zl = zls[i0]; const len = lijnL[e] - lijnL[i0];
            doekStukken.push({ id: a.id, p: d.p, kleur: pt.kleur || '#1D4ED8', zijde: d.zijde, len, lijn: sub.map((x) => S.terug(x.p)), zk: -zl, kijkt: kantNormaal(sub.map((x) => x.p), zl), hs: hs ? hs.slice(i0, e + 1) : null, c: sub.map((x) => S.terug([x.p[0] + x.naar[0] * teken * 0.8, x.p[1] + x.naar[1] * teken * 0.8])) });
          }
          i0 = e;
        }
      }
      if (!(m > 0)) continue;
      pt.gehangen += m; pt.stukken += 1; pt.perDoek[a.regel.doek] = (pt.perDoek[a.regel.doek] || 0) + m; a.hangt += m;
    }
  }
  const safetyS = perKant(safetyV); const publiekS = perKant(publiekV);
  const brugRegel = dragerRegel(inst, 'brug'); const echteBrug = afsluitingen.filter((a) => a.drager === 'brug');
  // De leuningen uit de stellingbouwer tellen als afsluiting; alleen bruggen zonder bouwer krijgen nog de schatting.
  const brugM = bruggen.filter((b) => !echteBrug.some((a) => a.brug === b.id)).reduce((t, b) => t + b.leuning, 0);
  // Geen publiek achter een lijn, een vlak of een object: als band voor de kaart (zonder afsluiting is er geen afstand).
  const geenS = perKant(geenV.filter((v) => v.reden !== 'afsluiting'));
  return {
    hoofd, voorstel, varianten: varianten.length, lengte: P.L,
    afsluitingen: afsluitingen.sort((a, b) => a.van - b.van),
    safety: safetyV.length * VAK, publiek: publiekV.length * VAK,
    geenPubliek: { totaal: geenV.length * VAK, afgeleid: geenV.filter((v) => v.reden === 'afsluiting').length * VAK, object: geenV.filter((v) => v.reden === 'object').length * VAK, getekend: verboden.length, stukken: geenStukken },
    bruggen: bruggen.sort((a, b) => a.m - b.m),
    banden: {
      safety: safetyS.map((s) => ({ ...s, geometrie: band(s.kant, s.van, Math.min(s.tot, P.L), s.binnen, s.buiten) })),
      publiek: publiekS.map((s) => ({ ...s, geometrie: band(s.kant, s.van, Math.min(s.tot, P.L), s.buiten + 0.5, s.buiten + 3.5) })),
      geen: geenS.map((s) => ({ ...s, geometrie: band(s.kant, s.van, Math.min(s.tot, P.L), s.buiten + 0.5, s.buiten + 3.5) })),
    },
    lijn: hoofd.geometrie, gesloten, partners, doekStukken, gehangen: partners.reduce((t, x) => t + x.gehangen, 0),
    bekleed: {
      // mag = meter doek (een lijn die aan beide zijden bekleed mag worden telt twee keer); lijn = meter hek.
      mag: afsluitingen.reduce((t, a) => t + a.magZ, 0) + (brugRegel.mag ? brugM * (brugRegel.zijde === 'beide' ? 2 : 1) : 0), lijn: afsluitingen.reduce((t, a) => t + a.magM, 0) + (brugRegel.mag ? brugM : 0), niet: afsluitingen.reduce((t, a) => t + a.nietM, 0) + (brugRegel.mag ? 0 : brugM),
      perSoort: [...DRAGERS.filter((d) => d.k !== 'brug').map((d) => { const l = afsluitingen.filter((a) => a.drager === d.k); return { k: d.k, naam: d.naam, lijnen: l.length, eenheid: ['lijn', 'lijnen'], meter: l.reduce((t, a) => t + a.langs, 0), regel: dragerRegel(inst, d.k) }; }), { k: 'brug', naam: 'Brugleuning', lijnen: bruggen.filter((b) => b.leuning > 0).length, eenheid: ['brug', 'bruggen'], meter: brugM + echteBrug.reduce((t, a) => t + a.langs, 0), regel: brugRegel }].filter((x) => x.lijnen > 0),
    },
    // Meters langs het parcours voor de kaart: om de 100 m, bij een lang parcours om de 250 of 500 m.
    merken: (() => { const st = P.L > 6000 ? 500 : P.L > 2500 ? 250 : 100; const uit2 = []; for (let m = st; m < P.L - st / 4; m += st) uit2.push({ m, c: S.terug(puntOp(P, m).p) }); return uit2; })(),
  };
}

// Kaartlaag van de werkplek: het parcours, de afsluitingen, de safetyzone en de strook met publiek.
export function inbeeldGeojson(r, items) {
  const f = [];
  if (!r?.hoofd) return { type: 'FeatureCollection', features: f };
  for (const s of r.banden.publiek) f.push({ type: 'Feature', geometry: s.geometrie, properties: { soort: 'publiek' } });
  for (const s of r.banden.geen || []) f.push({ type: 'Feature', geometry: s.geometrie, properties: { soort: 'geen' } });
  for (const it of items || []) if (rolVan(it) === 'geenpubliek' && it.geometrie?.type === 'Polygon' && !it.verborgen) f.push({ type: 'Feature', geometry: it.geometrie, properties: { soort: 'geen' } });
  for (const s of r.banden.safety) f.push({ type: 'Feature', geometry: s.geometrie, properties: { soort: 'safety' } });
  const perId = new Map((items || []).map((x) => [x.id, x]));
  for (const a of r.afsluitingen) {
    const g = perId.get(a.id)?.geometrie || a.geometrie; if (!g) continue;
    f.push({ type: 'Feature', geometry: g, properties: { soort: 'afsluiting', id: a.id, mag: a.regel.mag ? 1 : 0 } });
    for (const c of a.uitLijnen) f.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: c }, properties: { soort: 'uit' } });
  }
  for (const d of r.doekStukken || []) f.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: d.lijn || d.c }, properties: { soort: 'doek', kleur: d.kleur, zk: d.zk || 1 } });
  for (const m of r.merken || []) f.push({ type: 'Feature', geometry: { type: 'Point', coordinates: m.c }, properties: { soort: 'merk', t: `${m.m.toLocaleString('nl-BE')} m` } });
  f.push({ type: 'Feature', geometry: r.lijn, properties: { soort: r.voorstel ? 'voorstel' : 'parcours' } });
  return { type: 'FeatureCollection', features: f };
}

export function inbeeldCijfers(r) {
  if (!r?.hoofd) return 'Nog geen parcours gekozen';
  const m = (v) => `${Math.round(v).toLocaleString('nl-BE')} m`;
  return [`Parcours ${m(r.lengte)}`, `${r.afsluitingen.length} afsluiting${r.afsluitingen.length === 1 ? '' : 'en'}`, `Bekleedbaar ${m(r.bekleed.mag)}`, ...(r.partners.length ? [`Gehangen ${m(r.gehangen)}`] : []), `Safetyzone ${m(r.safety)}`, `Publiek ${m(r.publiek)}`].join(' · ');
}
