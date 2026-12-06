'use client';

// Mobiliteit: parkings, shuttles en fietsstallingen, met hun capaciteit. Dezelfde aanpak als de stroomplanning:
// eerst een plek met een schatting (een parking als vlak), daarna het echte materiaal erin (rijen wagens), en
// de planning telt mee.
//
// plan.instellingen.mobiliteit = {
//   groepen: [{ id, naam, kleur, nodig, laag_ids }]   doelgroepen (VIP, pers, vrijwilligers …), zelf in te stellen;
//                                                      laag_ids: wagens in die lagen tellen bij de groep
//   bezoekers: aantal per uur dat de shuttles moeten vervoeren (op het drukste moment)
// }
// items.velden.mob = {
//   soort: 'parking'      (vlak) groep, plaatsen (zelf), m2_per_plaats, open, steward, inrit
//        | 'halte'        (punt) naam
//        | 'shuttle'      (lijn) rittijd (min, enkele rit), bussen, zitplaatsen (per bus), wachttijd (min per halte)
//        | 'fietsstalling' (vlak) plaatsen (zelf)
// }
import * as turf from '@turf/turf';
import { middelpunt, oppervlakte } from './geo';
import { maten } from './stijl';
import { isVoertuig, isParkeerlijn, lijnStukken } from './parkeren';

export const MOB_MODI = [['parkeren', 'Parkeren'], ['shuttle', 'Shuttle'], ['fiets', 'Fiets'], ['verkeer', 'Verkeer'], ['wegwijzers', 'Wegwijzers']];
export const M2_PER_PLAATS = 25; // parkeerplaats + aandeel rijweg (gangbare richtwaarde)
export const ZIT_BUS = (el) => (/geleed|18 ?m/i.test(el?.naam || '') ? 120 : /bus/i.test(el?.naam || '') ? 80 : 0);
export const KLEUREN = ['#EAB308', '#7C3AED', '#EC4899', '#2563EB', '#DC2626', '#16A34A', '#F97316', '#0EA5E9'];

export const mobInst = (plan) => ({ groepen: [], bezoekers: null, ...(plan?.instellingen?.mobiliteit || {}) });
export const mobVan = (it) => it?.velden?.mob || null;

// Hoort dit item bij mobiliteit? Lagen in de map "Mobiliteit" of met "MOB" vooraan, voertuigen, fietsen,
// parkeerrijen en alles wat de werkplek zelf tekent.
export function isMobItem(it, laag, el) {
  if (mobVan(it)) return true;
  if (laag && (laag.map === 'Mobiliteit' || /^mob\b/i.test(laag.naam || ''))) return true;
  if (isParkeerlijn(it)) return true;
  if (el && (el.categorie === 'Vervoer' || el.categorie === 'Fietsenstalling' || el.eigenschappen?.fietsen_per_stuk > 0)) return true;
  return false;
}

// Aantal wagens dat een item voorstelt: een parkeerrij langs een lijn, een rij naast elkaar, of één wagen.
export function aantalWagens(it, el) {
  if (!el || !isVoertuig(el)) return 0;
  if (isParkeerlijn(it)) return lijnStukken(it, el).length;
  return Math.max(1, Math.round(Number(it.parameters?.aantal) || 1));
}
const isBus = (el) => /bus/i.test(el?.naam || '');

// Alles samen: per groep de plaatsen (gepland tegenover nodig), de parkings, de shuttles en de fietsplaatsen.
export function mobBerekening({ plan, items, lagenMap, elementenMap }) {
  const inst = mobInst(plan);
  const elVan = (it) => (it.element_id ? elementenMap.get(it.element_id) : null);
  const zichtbaar = items.filter((i) => !i.verborgen && i.geometrie && !i.velden?.binnen);
  // Elke wagen apart, op zijn eigen plek: een parkeerrij langs een lijn telt per wagen (de lijn zelf kan langs of net
  // buiten de parking lopen), een rij "naast elkaar" telt met haar aantal op haar midden.
  const wagens = zichtbaar.map((it) => ({ it, el: elVan(it) })).filter(({ el }) => el && isVoertuig(el) && !isBus(el)).map(({ it, el }) => {
    if (isParkeerlijn(it)) { const st = lijnStukken(it, el); return { it, n: st.length, plekken: st.map((x) => ({ m: x.midden, n: 1 })) }; }
    const n = aantalWagens(it, el); return { it, n, plekken: [{ m: middelpunt(it.geometrie), n }] };
  });
  const binnenGeteld = new Map(); // item-id → aantal wagens dat al in een parking geteld is
  const parkings = zichtbaar.filter((i) => mobVan(i)?.soort === 'parking' && i.geometrie.type === 'Polygon').map((it) => {
    const mob = mobVan(it); let n = 0;
    try {
      const poly = turf.polygon(it.geometrie.coordinates); const [x0, y0, x1, y1] = turf.bbox(poly);
      for (const w of wagens) for (const pl of w.plekken) {
        if (pl.geteld || !pl.m || pl.m[0] < x0 || pl.m[0] > x1 || pl.m[1] < y0 || pl.m[1] > y1) continue;
        if (turf.booleanPointInPolygon(pl.m, poly)) { pl.geteld = true; n += pl.n; binnenGeteld.set(w.it.id, (binnenGeteld.get(w.it.id) || 0) + pl.n); }
      }
    } catch { /* ongeldig vlak */ }
    const opp = oppervlakte(it.geometrie);
    const geschat = Math.floor(opp / (Number(mob.m2_per_plaats) || M2_PER_PLAATS));
    const zelf = Number(mob.plaatsen) > 0 ? Number(mob.plaatsen) : null;
    // Zonder eigen keuze: de doelgroep waaraan de laag van de parking gekoppeld is.
    const groepId = mob.groep || (inst.groepen || []).find((g) => (g.laag_ids || []).includes(it.laag_id))?.id || null;
    return { it, mob, naam: it.naam || 'Parking', groep: groepId, opp, geteld: n, geschat, zelf, plaatsen: zelf ?? (n || geschat), bron: zelf != null ? 'opgegeven' : n ? 'geteld' : 'geschat', pos: middelpunt(it.geometrie) };
  });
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
  const shuttles = zichtbaar.filter((i) => mobVan(i)?.soort === 'shuttle').map((it) => {
    const m = mobVan(it); const rit = Number(m.rittijd) > 0 ? Number(m.rittijd) : null; const wacht = Number(m.wachttijd) >= 0 && m.wachttijd !== '' && m.wachttijd != null ? Number(m.wachttijd) : 5;
    const bussen = Number(m.bussen) > 0 ? Number(m.bussen) : null; const zit = Number(m.zitplaatsen) > 0 ? Number(m.zitplaatsen) : zitStd;
    const omloop = rit ? 2 * rit + 2 * wacht : null; // minuten voor één rondje
    const perUur = omloop && bussen ? Math.floor(bussen * zit * (60 / omloop)) : null;
    const interval = omloop && bussen ? Math.round((omloop / bussen) * 10) / 10 : null;
    return { it, naam: it.naam || 'Shuttle', rit, wacht, bussen, zit, omloop, perUur, interval, km: turf.length(it.geometrie, { units: 'kilometers' }) };
  });
  const haltes = zichtbaar.filter((i) => mobVan(i)?.soort === 'halte').map((it) => ({ it, naam: it.naam || 'Halte', pos: middelpunt(it.geometrie) }));
  const perUur = shuttles.reduce((t, s) => t + (s.perUur || 0), 0);
  // Fiets: rekken (fietsen per stuk uit de bibliotheek) en stallingen met een eigen aantal.
  const rekken = zichtbaar.map((it) => ({ it, el: elVan(it) })).filter(({ el }) => el?.eigenschappen?.fietsen_per_stuk > 0).map(({ it, el }) => ({ it, el, fietsen: maten(it, el).fietsen || Number(el.eigenschappen.fietsen_per_stuk) }));
  const stallingen = zichtbaar.filter((i) => mobVan(i)?.soort === 'fietsstalling').map((it) => {
    let n = 0; try { const poly = turf.polygon(it.geometrie.coordinates); for (const r of rekken) { const m = middelpunt(r.it.geometrie); if (m && turf.booleanPointInPolygon(m, poly)) n += r.fietsen; } } catch { /* ongeldig vlak */ }
    const zelf = Number(mobVan(it).plaatsen) > 0 ? Number(mobVan(it).plaatsen) : null;
    return { it, naam: it.naam || 'Fietsstalling', geteld: n, zelf, plaatsen: zelf ?? n, pos: middelpunt(it.geometrie) };
  });
  const fietsen = rekken.reduce((t, r) => t + r.fietsen, 0) + stallingen.filter((s) => s.zelf != null).reduce((t, s) => t + Math.max(0, s.zelf - s.geteld), 0);
  return {
    inst, groepen, parkings, zonderGroep, shuttles, haltes, rekken, stallingen, bussenGetekend: bussenGetekend.length, zitStd,
    plaatsen: groepen.reduce((t, g) => t + g.plaatsen, 0) + zonderGroep.reduce((t, p) => t + p.plaatsen, 0),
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
