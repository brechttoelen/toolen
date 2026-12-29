'use client';

// Mobiliteit: parkings, shuttles en fietsstallingen, met hun capaciteit. Dezelfde aanpak als de stroomplanning:
// eerst een plek met een schatting (een parking als vlak), daarna het echte materiaal erin (rijen wagens), en
// de planning telt mee.
//
// plan.instellingen.mobiliteit = {
//   groepen: [{ id, naam, kleur, nodig, laag_ids, afrit }]   zones of doelgroepen, zelf in te stellen (afrit = afrit van de snelweg);
//                                                      laag_ids: wagens in die lagen tellen bij de groep
//   bezoekers: aantal per uur dat de shuttles moeten vervoeren (op het drukste moment)
//   dagen: [{ id, naam }]                              dagen van het evenement (vrijdag, zaterdag …), zelf in te stellen
//   marge: meter rond een parking waarbinnen materiaal vanzelf bij die parking hoort (standaard 5)
// }
// items.velden.mob = {
//   soort: 'parking'      (vlak) groep, plaatsen (zelf), m2_per_plaats, open, steward, inrit,
//                                deel_van (id van de parking waarvan dit vlak een deel is),
//                                plaatsen_samen (op het hoofdvlak: één aantal voor alle delen samen),
//                                dagen: { [dag-id]: { open: false, plaatsen, uren } }  wat op die dag anders is,
//                                type (Park & Walk …), doelgroep, opstap (opstappunt van de shuttle),
//                                telt: 'wagens' (standaard) | 'fietsen' | 'bussen' | 'campers'
//                                route (id van een eigen aanrijroute; leeg = die van de zone)
//        | 'zone'         (vlak) groep: het gebied van een kleurzone (telt geen plaatsen)
//        | 'aanrijroute'  (lijn) groep, op: [dag-id] (leeg = elke dag)
//        | 'halte'        (punt) naam, groep, op
//        | 'shuttle'      (lijn) rittijd (min, enkele rit), bussen, zitplaatsen (per bus), wachttijd (min per halte)
//        | 'looproute'    (lijn) wijze: 'voet' | 'fiets', van (id van de parking; leeg = alle parkings van de zone),
//                                naar (id van de ingang), minuten (zelf; anders berekend uit de afstand), groep, op
//        | 'fietsstalling' (vlak) plaatsen (zelf)
// }
// items.velden.mob_bij = id van de parking waar dit materiaal bij hoort | 'geen' | leeg (vanzelf, op plaats)
import * as turf from '@turf/turf';
import { middelpunt, oppervlakte } from './geo';
import { maten } from './stijl';
import { isVoertuig, isParkeerlijn, lijnStukken, isParkeervak, vakStukken, parkeerStukken } from './parkeren';

// Wandel- en fietsroute van een parking naar de site: gemiddelde snelheid voor de tijd, en hoe ze heet.
export const LOOP_KMU = { voet: 4.5, fiets: 15 };
export const LOOP_NAAM = { voet: 'Te voet', fiets: 'Fiets' };
export const loopTekst = (x) => `${LOOP_NAAM[x.wijze]} · ${String(Math.round(x.km * 10) / 10).replace('.', ',')} km · ${x.minuten} min`;
export const MOB_MODI = [['parkeren', 'Parkeren'], ['shuttle', 'Naar de site'], ['fiets', 'Fiets'], ['verkeer', 'Verkeer'], ['wegwijzers', 'Wegwijzers']];
export const M2_PER_PLAATS = 25; // parkeerplaats + aandeel rijweg (gangbare richtwaarde)
export const ZIT_BUS = (el) => (/geleed|18 ?m/i.test(el?.naam || '') ? 120 : /bus/i.test(el?.naam || '') ? 80 : 0);
export const KLEUREN = ['#EAB308', '#7C3AED', '#EC4899', '#2563EB', '#DC2626', '#16A34A', '#F97316', '#0EA5E9'];

// Wat een parking telt: wagens (standaard), of fietsen, bussen of campers. Alleen wagens gaan in het totaal.
export const TELT = [['wagens', 'Wagens'], ['fietsen', 'Fietsen'], ['bussen', 'Bussen'], ['campers', 'Campers en teamvoertuigen']];
// Status van een parking: bevestigd (standaard) of nog te bevestigen (TBC). TBC telt apart, niet bij het vaste totaal.
export const isTbc = (p) => p?.mob?.status === 'tbc';
// Types parking: de drie gebruikelijke, plus elk type dat in dit plan al op een parking staat. Een nieuw type maak je
// door het op een parking te zetten; een type dat nergens meer gebruikt wordt, verdwijnt vanzelf uit de keuzelijst.
// Een parking kan op een dag een andere functie hebben (bv. zondag busparking, de andere dagen accreditatie): per dag
// mogen voor wie, type, telt als en zone afwijken (mob.dagen[dag].doelgroep / type / telt / groep).
export const DAG_FUNCTIE = ['doelgroep', 'type', 'telt', 'groep'];
export const heeftDagFunctie = (mob, dag) => { const d = mob?.dagen?.[dag]; return !!d && DAG_FUNCTIE.some((k) => d[k]); };
const mobOpDag = (mob, dag) => (dag && heeftDagFunctie(mob, dag) ? { ...mob, ...Object.fromEntries(DAG_FUNCTIE.filter((k) => mob.dagen[dag][k]).map((k) => [k, mob.dagen[dag][k]])), dagFunctie: true } : mob);
export const MOB_TYPES = ['Park & Shuttle', 'Park & Walk', 'Park & Bike'];
export const mobTypes = (r, extra = null) => [...new Set([...MOB_TYPES, ...((r?.parkings || []).flatMap((p) => [p.mob?.type, ...Object.values(p.mob?.dagen || {}).map((d) => d?.type)])), extra].filter(Boolean))];
export const teltAls = (p) => (TELT.some(([k]) => k === p?.mob?.telt) ? p.mob.telt : 'wagens');
// Zelf opgegeven aantal plaatsen: ook 0 telt (dan geen schatting uit de oppervlakte); leeg = niet opgegeven.
export const opgegeven = (v) => { if (v == null || v === '') return null; const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : null; };
export const MARGE_M = 5; // materiaal binnen deze afstand van een parking hoort er vanzelf bij
export const mobInst = (plan) => ({ groepen: [], bezoekers: null, dagen: [], ...(plan?.instellingen?.mobiliteit || {}) });
export const mobVan = (it) => it?.velden?.mob || null;
// Geldt dit item op de gekozen dag? Zonder dag, of zonder eigen dagen, altijd.
export const geldtOp = (it, dag) => { const op = it?.velden?.mob?.op; return !dag || !Array.isArray(op) || !op.length || op.includes(dag); };

// Hoort dit item bij mobiliteit? Lagen in de map "Mobiliteit" of met "MOB" vooraan, voertuigen, fietsen,
// parkeerrijen en alles wat de werkplek zelf tekent.
export function isMobItem(it, laag, el) {
  if (mobVan(it)) return true;
  if (laag && (laag.map === 'Mobiliteit' || /^mob\b/i.test(laag.naam || ''))) return true;
  if (isParkeerlijn(it) || isParkeervak(it)) return true;
  if (el && (el.categorie === 'Vervoer' || el.categorie === 'Fietsenstalling' || el.eigenschappen?.fietsen_per_stuk > 0)) return true;
  return false;
}

// Aantal wagens dat een item voorstelt: een parkeerrij langs een lijn, een rij naast elkaar, of één wagen.
export function aantalWagens(it, el) {
  if (!el || !isVoertuig(el)) return 0;
  if (isParkeerlijn(it)) return lijnStukken(it, el).length;
  if (isParkeervak(it)) return vakStukken(it, el).wagens.length;
  return Math.max(1, Math.round(Number(it.parameters?.aantal) || 1));
}
const isBus = (el) => /bus/i.test(el?.naam || '');

// Kortste afstand (m) van een item tot een parkingvlak: 0 als het erin ligt of het vlak snijdt.
function hoekpunten(g) {
  if (!g) return [];
  if (g.type === 'Point') return [g.coordinates];
  if (g.type === 'LineString') return g.coordinates;
  if (g.type === 'Polygon') return g.coordinates[0] || [];
  return [];
}
export function afstandTotVlak(geom, poly, rand) {
  const pts = hoekpunten(geom); if (!pts.length) return Infinity;
  if (pts.some((q) => turf.booleanPointInPolygon(q, poly))) return 0;
  let min = Infinity;
  for (const q of pts) min = Math.min(min, turf.pointToLineDistance(q, rand, { units: 'meters' }));
  if (pts.length > 1) {
    const lijn = turf.lineString(pts);
    for (const q of rand.geometry.coordinates) min = Math.min(min, turf.pointToLineDistance(q, lijn, { units: 'meters' }));
    if (min > 0 && turf.booleanIntersects(lijn, poly)) min = 0;
  }
  return min;
}

// Alles samen: per groep de plaatsen (gepland tegenover nodig), de parkings, de shuttles en de fietsplaatsen.
// De berekening wordt door het paneel, de kaart van een parking of zone, de dagtabs en de focus op de kaart gevraagd:
// per stand van het plan en per dag maar één keer rekenen, de rest krijgt dezelfde uitkomst.
const uitkomsten = new WeakMap(); // items → [{ plan, lagenMap, elementenMap, dag, r }]
export function mobBerekening(arg) {
  const { plan, items, lagenMap, elementenMap, dag = null } = arg;
  let lijst = uitkomsten.get(items);
  if (!lijst) { lijst = []; uitkomsten.set(items, lijst); }
  const inst0 = plan?.instellingen?.mobiliteit || null;
  // Elk onderdeel maakt zijn eigen kaart van dezelfde lagen: gelijk als er dezelfde laag-objecten in zitten.
  // (De bibliotheek is voor iedereen dezelfde kaart; alleen de lagen worden per onderdeel opnieuw in een kaart gezet.)
  const zelfde = (a, b) => { if (a === b) return true; if (!a || !b || a.size !== b.size) return false; for (const [k, v] of a) if (b.get(k) !== v) return false; return true; };
  const hit = lijst.find((x) => x.inst === inst0 && x.dag === (dag || null) && x.elementenMap === elementenMap && zelfde(x.lagenMap, lagenMap));
  if (hit) return hit.r;
  const r = mobReken(arg);
  lijst.push({ inst: inst0, lagenMap, elementenMap, dag: dag || null, r });
  if (lijst.length > 12) lijst.shift();
  return r;
}
// Afstand van een item tot een parkingvlak verandert alleen als een van beide vormen verandert: onthouden per vorm.
const afstanden = new WeakMap(); // geometrie van het item → WeakMap(geometrie van het vlak → meter)
function afstandOnthouden(geom, v) {
  let per = afstanden.get(geom);
  if (!per) { per = new WeakMap(); afstanden.set(geom, per); }
  let a = per.get(v.it.geometrie);
  if (a === undefined) { try { a = afstandTotVlak(geom, v.poly, v.rand); } catch { a = Infinity; } per.set(v.it.geometrie, a); }
  return a;
}
const stukkenCache = new WeakMap(); // item → wagens langs een parkeerlijn
const plekCache = new WeakMap(); // item → { ms: middens van de wagens, per, n, bbox }
const matenCache = new WeakMap(); // item → { el, stuks, meter }
function mobReken({ plan, items, lagenMap, elementenMap, dag = null }) {
  const inst = mobInst(plan);
  const elVan = (it) => (it.element_id ? elementenMap.get(it.element_id) : null);
  const zichtbaar = items.filter((i) => !i.verborgen && i.geometrie && !i.velden?.binnen);
  // Elke wagen apart, op zijn eigen plek: een parkeerrij langs een lijn telt per wagen (de lijn zelf kan langs of net
  // buiten de parking lopen), een rij "naast elkaar" telt met haar aantal op haar midden.
  // Bussen tellen enkel in een parking die bussen telt; in een gewone parking tellen ze niet als wagen.
  const voertuigen = zichtbaar.map((it) => ({ it, el: elVan(it) })).filter(({ el }) => el && isVoertuig(el)).map(({ it, el }) => {
    const bus = isBus(el);
    // De plekken van een voertuig (en hun kader) hangen alleen van het item af: één keer rekenen, niet bij elke wijziging elders in het plan.
    let pk = plekCache.get(it);
    if (!pk || pk.el !== el) {
      const rij = isParkeerlijn(it) || isParkeervak(it);
      let st = null; if (rij) { st = stukkenCache.get(it); if (!st) { st = parkeerStukken(it, el); stukkenCache.set(it, st); } }
      const ms = rij ? st.map((x) => x.midden) : [middelpunt(it.geometrie)]; const per = rij ? 1 : aantalWagens(it, el);
      let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
      for (const m of ms) { if (!m) continue; if (m[0] < x0) x0 = m[0]; if (m[0] > x1) x1 = m[0]; if (m[1] < y0) y0 = m[1]; if (m[1] > y1) y1 = m[1]; }
      pk = { el, ms, per, n: rij ? st.length : per, bbox: [x0, y0, x1, y1] }; plekCache.set(it, pk);
    }
    return { it, bus, n: pk.n, pk, geteld: null };
  });
  const wagens = voertuigen.filter((w) => !w.bus);
  const binnenGeteld = new Map(); // item-id → aantal wagens dat al in een parking geteld is
  const dagId = dag && (inst.dagen || []).some((d) => d.id === dag) ? dag : null;
  // Elk getekend vlak apart; daarna worden de delen van één parking samengeteld.
  const vlakken = zichtbaar.filter((i) => mobVan(i)?.soort === 'parking' && i.geometrie.type === 'Polygon').map((it) => {
    const mob = mobOpDag(mobVan(it), dagId); let n = 0; let poly = null; let rand = null; let bbox = null; const wagenIds = new Set();
    try {
      poly = turf.polygon(it.geometrie.coordinates); rand = turf.lineString(it.geometrie.coordinates[0]); bbox = turf.bbox(poly);
      const [x0, y0, x1, y1] = bbox;
      const hoofd = mob.deel_van ? zichtbaar.find((i) => i.id === mob.deel_van) : null; // een deel telt wat zijn parking telt
      const metBus = (mob.telt || (hoofd ? mobOpDag(mobVan(hoofd), dagId)?.telt : null)) === 'bussen';
      for (const w of voertuigen) {
        if (w.bus !== metBus) continue;
        const kb = w.pk.bbox; if (kb[0] > x1 || kb[2] < x0 || kb[1] > y1 || kb[3] < y0) continue; // het hele voertuig (of de hele rij) ligt ernaast
        const ms = w.pk.ms;
        for (let k = 0; k < ms.length; k++) {
          const m = ms[k];
          if (!m || (w.geteld && w.geteld[k]) || m[0] < x0 || m[0] > x1 || m[1] < y0 || m[1] > y1) continue;
          if (turf.booleanPointInPolygon(m, poly)) { if (!w.geteld) w.geteld = new Uint8Array(ms.length); w.geteld[k] = 1; n += w.pk.per; wagenIds.add(w.it.id); binnenGeteld.set(w.it.id, (binnenGeteld.get(w.it.id) || 0) + w.pk.per); }
        }
      }
    } catch { poly = null; /* ongeldig vlak */ }
    const opp = oppervlakte(it.geometrie);
    const geschat = Math.floor(opp / (Number(mob.m2_per_plaats) || M2_PER_PLAATS));
    const zelf = opgegeven(mob.plaatsen);
    // Op de gekozen dag kan het vlak dicht zijn of een ander aantal plaatsen hebben.
    const d = dagId ? mob.dagen?.[dagId] : null;
    // Zonder gekozen dag ("Alle"): een vlak dat op elke dag dicht staat, telt niet mee.
    const altijdDicht = !dagId && (inst.dagen || []).length > 0 && inst.dagen.every((x) => mob.dagen?.[x.id]?.open === false);
    const dicht = d?.open === false || altijdDicht; const dagPlaatsen = Number(d?.plaatsen) > 0 ? Number(d.plaatsen) : null;
    const plaatsen = dicht ? 0 : dagPlaatsen ?? zelf ?? (n || geschat);
    const bron = dicht ? 'dicht' : dagPlaatsen != null ? 'deze dag' : zelf != null ? 'opgegeven' : n ? 'geteld' : 'geschat';
    return { it, mob, naam: it.naam || 'Parking', opp, geteld: n, geschat, zelf, dicht, plaatsen, standaard: zelf ?? (n || geschat), bron, pos: middelpunt(it.geometrie), poly, rand, bbox, wagenIds };
  });
  // Deel van een andere parking: het hoofdvlak draagt de naam, de doelgroep en de som.
  const vlakVan = new Map(vlakken.map((v) => [v.it.id, v]));
  const hoofdVan = (v) => { const h = v.mob.deel_van && v.mob.deel_van !== v.it.id ? vlakVan.get(v.mob.deel_van) : null; if (!h) return v; const hh = h.mob.deel_van && h.mob.deel_van !== h.it.id ? vlakVan.get(h.mob.deel_van) : null; return hh && hh !== v ? hh : h; };
  const parkingVan = new Map(); // id van een vlak → de parking waar het in zit
  const parkings = [];
  for (const v of vlakken) {
    if (hoofdVan(v) !== v) continue;
    const delen = [v, ...vlakken.filter((x) => x !== v && hoofdVan(x) === v)];
    const som = (k) => delen.reduce((t, x) => t + (x[k] || 0), 0);
    // Zonder eigen keuze: de doelgroep waaraan de laag van de parking gekoppeld is.
    const groepId = v.mob.groep || (inst.groepen || []).find((g) => (g.laag_ids || []).includes(v.it.laag_id))?.id || null;
    const meer = delen.length > 1; const dicht = delen.every((x) => x.dicht);
    // Eén aantal voor alle delen samen (bv. "249 plaatsen" voor twee vlakken): dat gaat voor op de som van de delen.
    const samen = meer && Number(v.mob.plaatsen_samen) > 0 ? Number(v.mob.plaatsen_samen) : null;
    const samenDag = samen != null && dagId && Number(v.mob.dagen?.[dagId]?.plaatsen) > 0 ? Number(v.mob.dagen[dagId].plaatsen) : null;
    const p = { it: v.it, mob: v.mob, naam: v.naam, groep: groepId, delen, opp: som('opp'), geteld: som('geteld'), geschat: som('geschat'), zelf: meer ? samen : v.zelf, samen, dicht,
      plaatsen: samen != null ? (dicht ? 0 : samenDag ?? samen) : som('plaatsen'), standaard: samen ?? som('standaard'), bron: meer ? (dicht ? 'dicht' : samen != null ? `${delen.length} delen, opgegeven` : `${delen.length} delen`) : v.bron, pos: v.pos, materiaal: [] };
    // Alle namen van de delen (bv. Northlaan & Nieuwpoortsesteenweg), voor de deellink; op een dag enkel de delen die open zijn.
    const openDelen = delen.filter((x) => !x.dicht);
    const namen = [...new Set((openDelen.length ? openDelen : delen).map((x) => String(x.it.naam || '').trim()).filter(Boolean))];
    p.namen = namen.length > 1 ? namen.join(' & ') : p.naam;
    for (const x of delen) parkingVan.set(x.it.id, p);
    parkings.push(p);
  }
  // Parkings die nog niet getekend zijn (toegevoegd in de fiche, plan.instellingen.mobiliteit.los): ze tellen mee met
  // het aantal dat opgegeven is en staan in elke lijst, maar hebben geen vlak, dus geen plek op de kaart.
  for (const l of Array.isArray(inst.los) ? inst.los : []) {
    if (!l || !l.id) continue;
    const mob = mobOpDag({ ...(l.mob || {}), soort: 'parking' }, dagId);
    const it = { id: `los:${l.id}`, naam: l.naam || 'Parking', geometrie: null, laag_id: null, velden: { mob }, los: l.id };
    const zelf = opgegeven(mob.plaatsen);
    const d = dagId ? mob.dagen?.[dagId] : null;
    const altijdDicht = !dagId && (inst.dagen || []).length > 0 && inst.dagen.every((x) => mob.dagen?.[x.id]?.open === false);
    const dicht = d?.open === false || altijdDicht; const dagPlaatsen = Number(d?.plaatsen) > 0 ? Number(d.plaatsen) : null;
    const v = { it, mob, naam: it.naam, opp: 0, geteld: 0, geschat: 0, zelf, dicht, plaatsen: dicht ? 0 : dagPlaatsen ?? zelf ?? 0, standaard: zelf ?? 0,
      bron: dicht ? 'dicht' : dagPlaatsen != null ? 'deze dag' : zelf != null ? 'opgegeven' : 'nog te tekenen', pos: null, poly: null, rand: null, bbox: null, wagenIds: new Set() };
    const p = { ...v, groep: mob.groep || null, delen: [v], samen: null, materiaal: [], los: l.id };
    parkingVan.set(it.id, p); parkings.push(p);
  }
  // Materiaal per parking: elementen in de MOB-lagen (geen voertuigen) die in of vlak naast een deel staan, of die
  // met de hand aan een parking gekoppeld zijn. Tussen twee parkings: de dichtste.
  const marge = Number(inst.marge) >= 0 && inst.marge != null && inst.marge !== '' ? Number(inst.marge) : MARGE_M;
  const graad = (marge + 1) / 70000; // ruime marge in graden voor de snelle voorselectie
  const bijVan = new Map(); // item-id → { parking, hand }
  const los = new Map(); const totaal = new Map();
  const tel = (kaart, it, el) => {
    // Stuks en meters van een item veranderen alleen als het item zelf verandert: één keer uitrekenen.
    let sm = matenCache.get(it);
    if (!sm || sm.el !== el) {
      const m = maten(it, el);
      sm = { el, stuks: m.stuks != null ? m.stuks : Math.max(1, Math.round(Number(it.parameters?.aantal) || 1)), meter: it.geometrie.type === 'LineString' && el.tekenwijze === 'lijn' ? m.lengte || 0 : 0 };
      matenCache.set(it, sm);
    }
    const { stuks, meter } = sm;
    const r0 = kaart.get(el.id) || { el, naam: el.naam, stuks: 0, meter: 0, ids: [] };
    r0.stuks += stuks; r0.meter += meter; r0.ids.push(it.id); kaart.set(el.id, r0);
  };
  const perParking = new Map(parkings.map((p) => [p, new Map()]));
  for (const it of zichtbaar) {
    if (mobVan(it)) continue;
    const el = elVan(it); if (!el || isVoertuig(el)) continue;
    const hand = it.velden?.mob_bij || null;
    const laag = lagenMap?.get?.(it.laag_id);
    const inMob = !!laag && (laag.map === 'Mobiliteit' || /^mob\b/i.test(laag.naam || ''));
    const handP = hand && hand !== 'geen' ? parkingVan.get(hand) : null;
    if (!inMob && !handP) continue;
    tel(totaal, it, el);
    if (hand === 'geen') { bijVan.set(it.id, { parking: null, hand: true }); continue; }
    let doel = handP; let best = Infinity;
    if (!doel) {
      const pts = hoekpunten(it.geometrie); if (!pts.length) continue;
      const xs = pts.map((q) => q[0]); const ys = pts.map((q) => q[1]);
      const b = [Math.min(...xs) - graad, Math.min(...ys) - graad, Math.max(...xs) + graad, Math.max(...ys) + graad];
      for (const v of vlakken) {
        if (!v.poly || v.bbox[0] > b[2] || v.bbox[2] < b[0] || v.bbox[1] > b[3] || v.bbox[3] < b[1]) continue;
        const a = afstandOnthouden(it.geometrie, v);
        if (a <= marge && a < best) { best = a; doel = parkingVan.get(v.it.id); }
      }
    }
    if (doel) { bijVan.set(it.id, { parking: doel, hand: !!handP }); tel(perParking.get(doel), it, el); } else tel(los, it, el);
  }
  const lijst = (kaart) => [...kaart.values()].sort((a, b) => a.naam.localeCompare(b.naam, 'nl'));
  for (const p of parkings) p.materiaal = lijst(perParking.get(p));
  // Omgeving van een parking (voor de focus op een zone): alles in een MOB-laag binnen 150 m van een van haar vlakken,
  // ook wat te ver staat om bij het materiaal van de parking te tellen (vlaggen aan de inrit, een tent, toiletten).
  const OMGEVING_M = 150; const graadOm = (OMGEVING_M + 5) / 70000;
  const nabijVan = new Map(); // item-id → parking
  for (const it of zichtbaar) {
    if (mobVan(it)) continue;
    const laag = lagenMap?.get?.(it.laag_id);
    if (!(laag && (laag.map === 'Mobiliteit' || /^mob\b/i.test(laag.naam || '')))) continue;
    const pts = hoekpunten(it.geometrie); if (!pts.length) continue;
    const xs = pts.map((q) => q[0]); const ys = pts.map((q) => q[1]);
    const b = [Math.min(...xs) - graadOm, Math.min(...ys) - graadOm, Math.max(...xs) + graadOm, Math.max(...ys) + graadOm];
    let best = Infinity; let doel = null;
    for (const v of vlakken) {
      if (!v.poly || v.bbox[0] > b[2] || v.bbox[2] < b[0] || v.bbox[1] > b[3] || v.bbox[3] < b[1]) continue;
      const a = afstandOnthouden(it.geometrie, v);
      if (a <= OMGEVING_M && a < best) { best = a; doel = parkingVan.get(v.it.id); }
    }
    if (doel) nabijVan.set(it.id, doel);
  }
  // Groepen: hun parkings, plus losse wagens in de gekoppelde lagen (bv. "MOB Parking Rood" zonder vlak).
  const groepen = (inst.groepen || []).map((g) => {
    const pk = parkings.filter((p) => p.groep === g.id);
    const lagen = new Set(g.laag_ids || []);
    const los = wagens.filter((w) => lagen.has(w.it.laag_id)).reduce((t, w) => t + Math.max(0, w.n - (binnenGeteld.get(w.it.id) || 0)), 0);
    const plaatsen = pk.reduce((t, p) => t + p.plaatsen, 0) + los;
    const nodig = Number(g.nodig) > 0 ? Number(g.nodig) : null;
    return { ...g, parkings: pk, los, plaatsen, nodig, tekort: nodig != null ? Math.max(0, nodig - plaatsen) : null };
  });
  const zonderGroep = parkings.filter((p) => !p.groep || !groepen.some((g) => g.id === p.groep));
  // Shuttles: zitplaatsen per uur = bussen × zitplaatsen × ritten per uur (heen en terug + wachten aan beide haltes).
  const bussenGetekend = zichtbaar.map((it) => ({ it, el: elVan(it) })).filter(({ el }) => el && isVoertuig(el) && isBus(el));
  const zitStd = bussenGetekend.length ? Math.round(bussenGetekend.reduce((t, b) => t + ZIT_BUS(b.el), 0) / bussenGetekend.length) : 80;
  const shuttles = zichtbaar.filter((i) => mobVan(i)?.soort === 'shuttle' && geldtOp(i, dagId)).map((it) => {
    const m = mobVan(it); const rit = Number(m.rittijd) > 0 ? Number(m.rittijd) : null; const wacht = Number(m.wachttijd) >= 0 && m.wachttijd !== '' && m.wachttijd != null ? Number(m.wachttijd) : 5;
    const bussen = Number(m.bussen) > 0 ? Number(m.bussen) : null; const zit = Number(m.zitplaatsen) > 0 ? Number(m.zitplaatsen) : zitStd;
    const omloop = rit ? 2 * rit + 2 * wacht : null; // minuten voor één rondje
    const perUur = omloop && bussen ? Math.floor(bussen * zit * (60 / omloop)) : null;
    const interval = omloop && bussen ? Math.round((omloop / bussen) * 10) / 10 : null;
    return { it, naam: it.naam || 'Shuttle', groep: m.groep || null, rit, wacht, bussen, zit, omloop, perUur, interval, km: turf.length(it.geometrie, { units: 'kilometers' }) };
  });
  // Alle shuttlelijnen (ook die op de gekozen dag niet rijden), voor de lijst in het paneel.
  const dagKort = (id) => (inst.dagen || []).find((d) => d.id === id)?.naam?.slice(0, 2).toLowerCase() || id;
  const alleShuttles = zichtbaar.filter((i) => mobVan(i)?.soort === 'shuttle').map((it) => { const m = mobVan(it); return { it, naam: it.naam || 'Shuttle', groep: m.groep || null, rijdt: geldtOp(it, dagId), dagen: Array.isArray(m.op) && m.op.length ? m.op.map(dagKort).join(', ') : '' }; });
  const haltes = zichtbaar.filter((i) => mobVan(i)?.soort === 'halte' && geldtOp(i, dagId)).map((it) => ({ it, naam: it.naam || 'Halte', groep: mobVan(it).groep || null, pos: middelpunt(it.geometrie) }));
  // Aanrijroutes en zones: per kleurzone (doelgroep). Een parking volgt de route van haar zone, tenzij ze een eigen route heeft.
  const routes = zichtbaar.filter((i) => mobVan(i)?.soort === 'aanrijroute' && i.geometrie.type === 'LineString' && geldtOp(i, dagId)).map((it) => ({ it, naam: it.naam || 'Aanrijroute', groep: mobVan(it).groep || null, op: mobVan(it).op || [], km: turf.length(it.geometrie, { units: 'kilometers' }) }));
  const zones = zichtbaar.filter((i) => mobVan(i)?.soort === 'zone').map((it) => ({ it, naam: it.naam || 'Zone', groep: mobVan(it).groep || null }));
  // Wandel- en fietsroutes naar de site: bij één parking (van), of bij alle parkings van de zone.
  const looproutes = zichtbaar.filter((i) => mobVan(i)?.soort === 'looproute' && i.geometrie.type === 'LineString' && geldtOp(i, dagId)).map((it) => {
    const m = mobVan(it); const wijze = m.wijze === 'fiets' ? 'fiets' : 'voet'; const km = turf.length(it.geometrie, { units: 'kilometers' });
    const berekend = Math.max(1, Math.round((km / LOOP_KMU[wijze]) * 60));
    return { it, naam: it.naam || LOOP_NAAM[wijze], wijze, groep: m.groep || null, van: m.van || null, naar: m.naar || null, km, berekend, minuten: Number(m.minuten) > 0 ? Number(m.minuten) : berekend };
  });
  for (const p of parkings) {
    const eigen = p.mob.route ? routes.filter((x) => x.it.id === p.mob.route) : [];
    p.eigenRoute = eigen.length > 0;
    p.routes = eigen.length ? eigen : p.groep ? routes.filter((x) => x.groep === p.groep) : [];
    p.shuttles = p.groep ? shuttles.filter((x) => x.groep === p.groep) : [];
    p.looproutes = looproutes.filter((x) => (x.van ? p.delen.some((d) => d.it.id === x.van) || p.it.id === x.van : !!p.groep && x.groep === p.groep));
    p.haltes = p.groep ? haltes.filter((x) => x.groep === p.groep) : [];
  }
  for (const g of groepen) { g.routes = routes.filter((x) => x.groep === g.id); g.shuttles = shuttles.filter((x) => x.groep === g.id); g.looproutes = looproutes.filter((x) => x.groep === g.id || g.parkings.some((q) => q.looproutes.includes(x))); g.haltes = haltes.filter((x) => x.groep === g.id); g.zones = zones.filter((x) => x.groep === g.id); }
  const perUur = shuttles.reduce((t, s) => t + (s.perUur || 0), 0);
  // Fiets: rekken (fietsen per stuk uit de bibliotheek) en stallingen met een eigen aantal.
  const rekken = zichtbaar.map((it) => ({ it, el: elVan(it) })).filter(({ el }) => el?.eigenschappen?.fietsen_per_stuk > 0).map(({ it, el }) => ({ it, el, fietsen: maten(it, el).fietsen || Number(el.eigenschappen.fietsen_per_stuk) }));
  const stallingen = zichtbaar.filter((i) => mobVan(i)?.soort === 'fietsstalling').map((it) => {
    let n = 0; try { const poly = turf.polygon(it.geometrie.coordinates); for (const r of rekken) { const m = middelpunt(r.it.geometrie); if (m && turf.booleanPointInPolygon(m, poly)) n += r.fietsen; } } catch { /* ongeldig vlak */ }
    const zelf = Number(mobVan(it).plaatsen) > 0 ? Number(mobVan(it).plaatsen) : null;
    return { it, naam: it.naam || 'Fietsstalling', geteld: n, zelf, plaatsen: zelf ?? n, pos: middelpunt(it.geometrie) };
  });
  // Eventzones (het terrein waar men naartoe gaat; er kunnen er meerdere zijn) met hun ingangen. Een ingang hoort bij
  // de eventzone waar ze in of het dichtst bij ligt. Een parking of zone kán naar een ingang verwijzen; het hoeft niet.
  const eventzones = zichtbaar.filter((i) => mobVan(i)?.soort === 'eventzone' && i.geometrie.type === 'Polygon').map((it) => ({ it, naam: it.naam || 'Eventzone', ingangen: [] }));
  const ingangen = zichtbaar.filter((i) => mobVan(i)?.soort === 'ingang' && i.geometrie.type === 'Point').map((it) => { const m = mobVan(it); return { it, naam: it.naam || 'Ingang', voor: m.voor || '', uren: m.uren || '', pos: it.geometrie.coordinates, eventzone: null }; });
  for (const x of ingangen) {
    let best = null; let bd = Infinity;
    for (const e of eventzones) {
      let d = Infinity;
      try { d = turf.booleanPointInPolygon(x.pos, e.it.geometrie) ? 0 : turf.pointToLineDistance(x.pos, turf.lineString(e.it.geometrie.coordinates[0]), { units: 'meters' }); } catch {}
      if (d < bd) { bd = d; best = e; }
    }
    if (best && bd <= 250) { x.eventzone = best; best.ingangen.push(x); }
  }
  const ingangVan = (id) => (id ? ingangen.find((x) => x.it.id === id) || null : null);
  for (const p of parkings) p.ingang = ingangVan(p.mob.ingang) || ingangVan(groepen.find((g) => g.id === p.groep)?.ingang);
  const fietsen = rekken.reduce((t, r) => t + r.fietsen, 0) + stallingen.filter((s) => s.zelf != null).reduce((t, s) => t + Math.max(0, s.zelf - s.geteld), 0);
  return {
    // Voertuigen met hun middelpunten (voor de deellink: wagens in een zone die die dag niet actief is, verbergen).
    voertuigen: voertuigen.map((w) => ({ id: w.it.id, ms: w.pk?.ms || [] })),
    lagenMap, inst, dag: dagId, marge, eventzones, ingangen, groepen, parkings, parkingVan, bijVan, nabijVan, items: zichtbaar, materiaalLos: lijst(los), materiaalTotaal: lijst(totaal), zonderGroep, shuttles, looproutes, alleShuttles, haltes, routes, zones, rekken, stallingen, bussenGetekend: bussenGetekend.length, zitStd,
    // Het totaal telt alleen parkeerplaatsen voor wagens; fietsen, bussen en campers staan er apart naast.
    plaatsen: parkings.filter((p) => teltAls(p) === 'wagens').reduce((t, p) => t + p.plaatsen, 0),
    plaatsenTbc: parkings.filter((p) => teltAls(p) === 'wagens' && isTbc(p)).reduce((t, p) => t + p.plaatsen, 0),
    andere: TELT.filter(([k]) => k !== 'wagens').map(([k, naam]) => ({ k, naam, plaatsen: parkings.filter((p) => teltAls(p) === k).reduce((t, p) => t + p.plaatsen, 0), n: parkings.filter((p) => teltAls(p) === k && !p.dicht).length })).filter((x) => x.plaatsen > 0),
    perDoelgroep: (() => { const m = new Map(); for (const p of parkings) { if (teltAls(p) !== 'wagens' || p.dicht) continue; const k = (p.mob.doelgroep || '').trim() || 'Zonder doelgroep'; const x = m.get(k) || { naam: k, plaatsen: 0, n: 0 }; x.plaatsen += p.plaatsen; x.n += 1; m.set(k, x); }
      // Verwacht aantal voertuigen per doelgroep op deze dag (ingevuld in de fiche): staat naast wat er beschikbaar is.
      for (const [k, n] of Object.entries((dagId && inst.verwacht?.[dagId]) || {})) { if (!(Number(n) > 0)) continue; const x = m.get(k) || { naam: k, plaatsen: 0, n: 0 }; x.verwacht = Number(n); m.set(k, x); }
      return samenvoegen([...m.values()], inst.doelgroepSamen); })(),
    // Wat daarvan alleen een schatting uit de oppervlakte is (parkings zonder opgegeven of geteld aantal).
    plaatsenGeschat: parkings.filter((p) => teltAls(p) === 'wagens').reduce((t, p) => t + (p.samen != null ? 0 : p.delen.reduce((u, x) => u + (x.bron === 'geschat' ? x.plaatsen : 0), 0)), 0),
    parkingsGeschat: parkings.filter((p) => teltAls(p) === 'wagens' && p.samen == null && p.delen.some((x) => x.bron === 'geschat')).length,
    parkingsWagens: parkings.filter((p) => teltAls(p) === 'wagens'),
    nodig: groepen.reduce((t, g) => t + (g.nodig || 0), 0) || null,
    perUur, bezoekers: Number(inst.bezoekers) > 0 ? Number(inst.bezoekers) : null, fietsen,
    lagenMap,
  };
}

// Groepen voorstellen uit de lagen "MOB Parking …" (kleur uit de naam: geel, paars, roze, blauw, rood …).
const NAAMKLEUR = { geel: '#EAB308', paars: '#7C3AED', roze: '#EC4899', blauw: '#2563EB', rood: '#DC2626', groen: '#16A34A', oranje: '#F97316', zwart: '#1d1d1b', wit: '#9CA3AF' };
export function groepenUitLagen(lagen, bestaand = []) {
  const uit = [];
  for (const l of lagen) {
    if (!/^mob\s+parking/i.test(l.naam || '')) continue;
    if (bestaand.some((g) => (g.laag_ids || []).includes(l.id))) continue;
    const kw = Object.keys(NAAMKLEUR).find((k) => new RegExp(k, 'i').test(l.naam));
    const naam = l.naam.replace(/^mob\s+parkings?\s*/i, '').trim();
    uit.push({ id: `g${Math.random().toString(36).slice(2, 8)}`, naam: naam ? `Parking ${naam.toLowerCase()}` : 'Parking', kleur: kw ? NAAMKLEUR[kw] : l.kleur || KLEUREN[uit.length % KLEUREN.length], nodig: null, laag_ids: [l.id] });
  }
  return uit;
}

// Alles wat bij één parking hoort (voor de focus op de kaart): haar delen, de wagens erin, haar materiaal,
// haar aanrijroute en de shuttle en haltes van haar zone. `id` mag ook een deel zijn.
export function parkingFocus(r, id) {
  const p = r?.parkingVan?.get(id); if (!p) return null;
  const set = new Set();
  for (const d of p.delen) { set.add(d.it.id); for (const w of d.wagenIds || []) set.add(w); }
  for (const m of p.materiaal) for (const x of m.ids) set.add(x);
  for (const x of [...p.routes, ...p.shuttles, ...(p.looproutes || []), ...p.haltes]) set.add(x.it.id);
  for (const [id, q] of r.nabijVan || []) if (q === p) set.add(id);
  // Waar men naartoe gaat blijft in beeld: is er een ingang gekoppeld, dan alleen die; anders alle ingangen.
  for (const x of r.eventzones || []) set.add(x.it.id);
  for (const x of p.ingang ? [p.ingang] : r.ingangen || []) set.add(x.it.id);
  return set;
}

// Tekst bij een item in de KML-export: wat de werkplek erover weet, gevolgd door de eigen notitie.
export function mobOmschrijving(it, r, el) {
  const m = mobVan(it); const d = []; const groep = (id) => r.groepen.find((g) => g.id === id)?.naam;
  const dagNaam = (id) => (r.inst.dagen || []).find((x) => x.id === id)?.naam || id;
  const op = Array.isArray(m?.op) && m.op.length ? `Geldt op: ${m.op.map(dagNaam).join(', ')}` : null;
  if (m?.soort === 'parking') {
    const p = r.parkingVan.get(it.id); const hoofd = p?.it.id === it.id;
    if (p?.groep && groep(p.groep)) d.push(`Zone: ${groep(p.groep)}`);
    if (p && hoofd) d.push(`Plaatsen: ${p.plaatsen} (${p.bron})`); else if (p) d.push(`Deel van ${p.naam}`);
    if (m.type) d.push(`Type: ${m.type}`); if (m.doelgroep) d.push(`Doelgroep: ${m.doelgroep}`);
    for (const [k, v] of Object.entries(m.dagen || {})) d.push(`${dagNaam(k)}: ${v.open === false ? 'dicht' : [v.uren, v.plaatsen ? `${v.plaatsen} plaatsen` : null].filter(Boolean).join(', ') || 'open'}`);
    if (m.opstap) d.push(`Opstappunt shuttle: ${m.opstap}`);
    if (m.open) d.push(`Open: ${m.open}`); if (m.steward) d.push(`Steward: ${m.steward}`);
    { const afrit = r.groepen.find((x) => x.id === p?.groep)?.afrit; if (p && hoofd && afrit) d.push(`Afrit snelweg: ${afrit}`); }
    if (p && hoofd && p.routes.length) d.push(`Aanrijroute: ${p.routes.map((x) => x.naam).join(', ')}`);
    if (p && hoofd && p.materiaal.length) d.push(`Materiaal: ${p.materiaal.map((x) => `${x.stuks} × ${x.naam}${x.meter > 0 ? ` (${Math.round(x.meter)} m)` : ''}`).join(', ')}`);
  } else if (m?.soort === 'shuttle') {
    const s = r.shuttles.find((x) => x.it.id === it.id);
    if (groep(m.groep)) d.push(`Zone: ${groep(m.groep)}`); if (op) d.push(op);
    if (m.uren) d.push(`Rijdt: ${m.uren}`);
    if (s?.perUur) d.push(`${s.perUur} personen per uur, ${s.bussen} bussen, rit ${s.rit} min`);
  } else if (m) {
    if (groep(m.groep)) d.push(`Zone: ${groep(m.groep)}`); if (op) d.push(op);
    { const afrit = r.groepen.find((x) => x.id === m.groep)?.afrit; if (m.soort === 'aanrijroute' && afrit) d.push(`Afrit snelweg: ${afrit}`); }
  } else if (el) {
    const mt = maten(it, el); const stuks = mt.stuks != null ? mt.stuks : Math.max(1, Math.round(Number(it.parameters?.aantal) || 1));
    d.push(`${stuks} × ${el.naam}${it.geometrie.type === 'LineString' && mt.lengte ? ` (${Math.round(mt.lengte)} m)` : ''}`);
    const bij = r.bijVan.get(it.id)?.parking; if (bij) d.push(`Hoort bij: ${bij.naam}`);
  }
  if (it.notitie) d.push(it.notitie);
  return d.join('\n');
}

// Alles van één zone (voor de focus op de kaart): haar gebied, haar parkings met wat erbij hoort, routes, shuttles en haltes.
export function zoneFocus(r, groepId) {
  const g = r?.groepen?.find((x) => x.id === groepId); if (!g) return null;
  const set = new Set();
  for (const p of g.parkings) for (const id of parkingFocus(r, p.it.id) || []) set.add(id);
  for (const x of [...g.zones, ...g.routes, ...g.shuttles, ...(g.looproutes || []), ...g.haltes, ...(r.eventzones || []), ...(r.ingangen || [])]) set.add(x.it.id);
  // Zijn er ingangen gekoppeld (aan de zone of aan haar parkings), dan blijven alleen die in beeld.
  { const gekoppeld = new Set(g.parkings.map((p) => p.ingang?.it.id).filter(Boolean)); if (gekoppeld.size) for (const x of r.ingangen || []) if (!gekoppeld.has(x.it.id)) set.delete(x.it.id); }
  // Alles wat in de omgeving van haar parkings staat, in de lagen die aan de zone gekoppeld zijn, of binnen haar gebied.
  const lagen = new Set(g.laag_ids || []); const eigen = new Set(g.parkings);
  const gebieden = g.zones.map((z) => { try { return turf.polygon(z.it.geometrie.coordinates); } catch { return null; } }).filter(Boolean);
  for (const it of r.items || []) {
    if (set.has(it.id) || mobVan(it)) continue;
    if (eigen.has(r.nabijVan.get(it.id)) || lagen.has(it.laag_id)) { set.add(it.id); continue; }
    if (gebieden.length && r.lagenMap) {
      const laag = r.lagenMap.get(it.laag_id); if (!(laag && (laag.map === 'Mobiliteit' || /^mob\b/i.test(laag.naam || '')))) continue;
      const m = middelpunt(it.geometrie); if (m && gebieden.some((po) => turf.booleanPointInPolygon(m, po))) set.add(it.id);
    }
  }
  return set;
}


// ---------- Soorten in de deellink (aan en uit zoals lagen) en de keuze van zones en parkings per link ----------
export const MOB_SOORTEN = [['route', 'Aanrijroutes'], ['parking', 'Parkings'], ['ingang', 'Ingangen'], ['shuttle', 'Shuttleroutes en haltes'], ['voet', 'Wandelroutes'], ['fiets', 'Fietsroutes en stallingen'], ['verkeer', 'Afsluitingen en omleidingen'], ['crew', 'Crew en stewards']];
// Tot welke soort een item hoort; null voor wat altijd blijft staan (eventzones, de rest van het plan).
export function mobSoort(it) {
  // Crew- en stewardposten (punten met velden.post): in een deellink standaard uit.
  if (it?.velden?.post && !it.velden.post.algemeen && it.geometrie?.type === 'Point') return 'crew';
  const m = mobVan(it);
  if (m) {
    if (m.soort === 'aanrijroute') return 'route';
    if (m.soort === 'shuttle' || m.soort === 'halte') return 'shuttle';
    if (m.soort === 'looproute') return m.wijze === 'fiets' ? 'fiets' : 'voet';
    if (m.soort === 'fietsstalling') return 'fiets';
    if (m.soort === 'parking') return 'parking';
    if (m.soort === 'ingang') return 'ingang';
    return null;
  }
  return it?.velden?.verkeer ? 'verkeer' : null;
}
// Is er een keuze gemaakt voor deze link (zones of parkings aangevinkt)?
export const heeftMobKeuze = (k) => !!k && ((k.zones || []).length > 0 || (k.parkings || []).length > 0);
// De items die in een link met een keuze zitten: alles van de gekozen zones en parkings (met hun routes, shuttles,
// haltes, ingangen en materiaal), zonder de soorten die uit staan. Wat hier niet in zit, wordt niet meegestuurd.
// Een route die bij meerdere zones hoort, zit erin zodra één van die zones gekozen is; routes zonder zone altijd.
export function mobKeuzeItems(r, keuze) {
  if (!heeftMobKeuze(keuze)) return null;
  const set = new Set(); const uit = keuze.soorten || {};
  for (const z of keuze.zones || []) for (const id of zoneFocus(r, z) || []) set.add(id);
  for (const p of keuze.parkings || []) for (const id of parkingFocus(r, p) || []) set.add(id);
  for (const it of r.items || []) {
    const srt = mobSoort(it); const m = mobVan(it);
    if (srt === 'verkeer') set.add(it.id); // afsluitingen en omleidingen horen bij geen zone
    if (m && !m.groep && ['route', 'shuttle', 'voet', 'fiets'].includes(srt) && !(m.soort === 'looproute' && m.van)) set.add(it.id); // routes zonder zone
    if (srt === 'crew') continue;
    if (srt && srt !== 'parking' && uit[srt] === false) set.delete(it.id);
  }
  // Crew en stewards: enkel als het aangevinkt is (standaard uit); de posten van de gekozen zones (laag met de naam van de zone).
  if (uit.crew === true) {
    const zn = (keuze.zones || []).map((z) => (r.groepen || []).find((g) => g.id === z)?.naam).filter(Boolean).map((n) => n.toLowerCase());
    const lagen = r.lagenMap || new Map();
    for (const it of r.items || []) if (mobSoort(it) === 'crew') { const ln = (lagen.get(it.laag_id)?.naam || '').toLowerCase(); if (!zn.length || zn.some((n) => ln.includes(n))) set.add(it.id); }
  }
  return [...set];
}

// Doelgroepen samenvoegen (bv. Publiek + VIP = Bezoekers): de groep telt de delen op, de delen staan erin (leden).
// De parkings houden hun eigen doelgroep; dit is enkel een optelling voor het overzicht, de deellink en de PDF.
export function samenvoegen(rijen, samen = []) {
  const per = new Map(rijen.map((x) => [x.naam.trim().toLowerCase(), x]));
  const gebruikt = new Set(); const uit = [];
  for (const g of Array.isArray(samen) ? samen : []) {
    const leden = (g.leden || []).map((n) => per.get(String(n).trim().toLowerCase())).filter((x) => x && !gebruikt.has(x.naam));
    if (!g.naam || !leden.length) continue;
    leden.forEach((x) => gebruikt.add(x.naam));
    // Verwacht kan op de groep zelf ingevuld zijn (fiche › Mobiliteit › Voor wie); anders de som van de delen.
    const eigen = per.get(String(g.naam).trim().toLowerCase());
    if (eigen && !eigen.plaatsen) gebruikt.add(eigen.naam);
    const verwacht = eigen?.verwacht && !eigen.plaatsen ? eigen.verwacht : leden.reduce((t, x) => t + (x.verwacht || 0), 0);
    uit.push({ naam: g.naam, id: g.id, plaatsen: leden.reduce((t, x) => t + x.plaatsen, 0), n: leden.reduce((t, x) => t + x.n, 0), ...(verwacht ? { verwacht } : {}), leden: [...leden].sort((a, b) => b.plaatsen - a.plaatsen) });
  }
  for (const x of rijen) if (!gebruikt.has(x.naam)) uit.push(x);
  return uit.sort((a, b) => b.plaatsen - a.plaatsen);
}
