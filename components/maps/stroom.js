'use client';

// Stroomplanning: bron → kast → verbruiker, als boom via velden.stroom.voeding.
// Dit is een planningshulp, geen keuring. Spanningsval, beveiliging en keuring
// blijven bij de elektricien of de verhuurder.
//
// items.velden.stroom = {
//   rol: 'bron' | 'kast' | 'verbruiker' | 'kabel',
//   kva, cosphi, liter_per_uur        (bron)
//   ampere                            (kast: ingang; verbruiker: aansluiting; kabel: max stroom)
//   kw, fase: 'L1'|'L2'|'L3'|'3F'     (verbruiker)
//   voeding: item_id                  (kast/verbruiker: wie voedt dit)
//   aansluitingen: [{ voeding, kw, fase }]  (verbruiker met meerdere aansluitingen, bv. podium 32 A + 63 A:
//                                     elke aansluiting is een eigen knoop '<item_id>#<i>' met eigen voeding en kabel)
//   ingang, uitgangen: [{ type, aantal, doorlus? }]  (kast/bron: stekker en stopcontacten; bron zonder opgave
//                                     krijgt de standaard volgens kVA, zie standaardUitgangen)
//   invoer: true                      (kast in een binnenplan waar de stroom het gebouw binnenkomt: één
//                                     doorlus-uitgang van het type van de ingang)
//   van, naar: item_id, kabeltype     (kabel; naar mag '<item_id>#<i>' zijn)
// }
// Een stekkerdoos (bibliotheek: eigenschappen.stekkerdoos) is een kleine kast: ingang Schuko of
// CEE 16A mono, uitgangen n × Schuko. Items in een binnenplan (velden.binnen) tellen gewoon mee;
// een kabel binnen wordt gemeten in het stelsel van het binnenplan (velden.binnen.lokaal).

import { lengte, middelpunt, verschuif } from './geo';
import * as turf from '@turf/turf';
import { alsStroomItem, UITGANG_A, netVan, isStroomVa } from './vasteAansluitingen';

export const ROLLEN = [['', 'Geen'], ['bron', 'Bron'], ['kast', 'Verdeelkast'], ['verbruiker', 'Verbruiker'], ['kabel', 'Kabel']];
export const FASEN_EL = [['L1', 'L1'], ['L2', 'L2'], ['L3', 'L3'], ['3F', '3 fasen']];
export const AANSLUITINGEN = [16, 32, 63, 125, 250, 400];
export const KABELTYPES = ['3G2,5 (16A)', '5G2,5 (16A)', '5G6 (32A)', '5G16 (63A)', '5G35 (125A)', 'Powerlock (400A)'];
const KABEL_A = { '3G2,5 (16A)': 16, '5G2,5 (16A)': 16, '5G6 (32A)': 32, '5G16 (63A)': 63, '5G35 (125A)': 125, 'Powerlock (400A)': 400 };
// Powerlock is enkelpolig: per verbinding vijf losse aders.
export const KABEL_ADERS = { 'Powerlock (400A)': 5 };
export const POWERLOCK_ADERS = 'L1 bruin, L2 zwart, L3 grijs, N blauw, PE geel-groen';
// Welke kabel past op een ingang (stekker van de kast).
export const INGANG_KABEL = { 'CEE 16A 3F': '5G2,5 (16A)', 'CEE 16A mono': '3G2,5 (16A)', Schuko: '3G2,5 (16A)', 'CEE 32A 3F': '5G6 (32A)', 'CEE 63A': '5G16 (63A)', 'CEE 125A': '5G35 (125A)', Powerlock: 'Powerlock (400A)' };
// Kabeltype voor een aansluiting: volgens de ingang, anders de kleinste kabel die groot genoeg is
// (mono tot 16 A: 3G2,5).
export function kabelVoor(ampere, ingang = null, fase = null) {
  if (ingang && INGANG_KABEL[ingang]) return INGANG_KABEL[ingang];
  const a = Number(ampere);
  if (fase && fase !== '3F' && !(a > 16)) return '3G2,5 (16A)';
  if (!(a > 0)) return null;
  return ['5G2,5 (16A)', '5G6 (32A)', '5G16 (63A)', '5G35 (125A)', 'Powerlock (400A)'].find((t) => KABEL_A[t] >= a) || null;
}

// Standaardlengtes die bestaan (huur): een getekende kabel wordt een combinatie van stukken.
// De bibliotheek is leidend (kabel-element met kabeltype + kabel_lengtes, zie kabelLengtesVan);
// dit is de terugval als de bibliotheek er niets over zegt. Zo tellen stuklijst en kabellijst gelijk.
export const KABEL_LENGTES = {
  '3G2,5 (16A)': [5, 10, 20, 50],
  '5G2,5 (16A)': [5, 10, 20, 50],
  '5G6 (32A)': [5, 10, 25, 50],
  '5G16 (63A)': [5, 10, 25, 50],
  '5G35 (125A)': [5, 10, 25, 50],
  'Powerlock (400A)': [5, 10, 25, 50],
};
// Lengtes per kabeltype uit de bibliotheek (eigenschappen.kabeltype + kabel_lengtes), aangevuld met de terugval.
export function kabelLengtesVan(elementenMap) {
  const uit = { ...KABEL_LENGTES };
  for (const el of elementenMap?.values?.() || []) {
    const e = el?.eigenschappen; if (!e?.kabeltype || !Array.isArray(e.kabel_lengtes)) continue;
    const ls = e.kabel_lengtes.map(Number).filter((x) => x > 0);
    if (ls.length && (el.actief ?? true)) uit[e.kabeltype] = ls;
  }
  return uit;
}
// Kleinste combinatie van stukken die samen lang genoeg is: zo weinig mogelijk stukken, daarna zo weinig
// mogelijk overlengte. Geeft { lengte: aantal }, bv. 63 m uit [5, 10, 25, 50] → { 50: 1, 25: 1 }.
export function kabelStukken(L, lengtes) {
  const ls = [...new Set((lengtes || []).map(Number).filter((x) => x > 0))].sort((a, b) => b - a);
  const uit = {};
  if (!ls.length || !(L > 0)) return uit;
  const max = ls[0];
  // Hele stukken van de langste lengte tot de rest in één stuk past: de rest zoeken we uitputtend.
  const vol = Math.max(0, Math.ceil(L / max) - 2);
  let rest = L - vol * max;
  if (vol) uit[max] = vol;
  let best = null;
  const zoek = (i, nog, telling, stuks, totaal) => {
    if (best && (stuks > best.stuks || (stuks === best.stuks && totaal >= best.totaal))) return;
    if (nog <= 1e-9) { best = { stuks, totaal, telling: { ...telling } }; return; }
    if (i >= ls.length) return;
    const l = ls[i];
    const maxN = Math.ceil(nog / l);
    for (let n = maxN; n >= 0; n--) {
      if (n) telling[l] = n; else delete telling[l];
      zoek(i + 1, nog - n * l, telling, stuks + n, totaal + n * l);
    }
    delete telling[l];
  };
  zoek(0, rest, {}, 0, 0);
  for (const [l, n] of Object.entries(best?.telling || {})) uit[l] = (uit[l] || 0) + n;
  return uit;
}
// Bestelling van één kabel: stukken, totaal meter en een tekst ("1 × 50 + 1 × 25").
// lengtesPerType: uit kabelLengtesVan(elementenMap); zonder opgave de terugval. Onbekend type: per 25 m.
export function kabelBestelling(meter, kabeltype, lengtesPerType = KABEL_LENGTES) {
  const lengtes = lengtesPerType?.[kabeltype] || KABEL_LENGTES[kabeltype];
  if (!lengtes) { const m = Math.ceil(meter / 25) * 25; return { stukken: { [m]: 1 }, meter: m, tekst: `${m} m (per 25 m)`, standaard: false }; }
  const stukken = kabelStukken(meter, lengtes);
  const totaal = Object.entries(stukken).reduce((t, [l, n]) => t + Number(l) * n, 0);
  return { stukken, meter: totaal, tekst: stukkenTekst(stukken), standaard: true };
}
export const stukkenTekst = (stukken) => Object.entries(stukken || {}).sort((a, b) => Number(b[0]) - Number(a[0])).map(([l, n]) => `${n} × ${l} m`).join(' + ');

// Standaard stopcontacten van een stroomgroep volgens het vermogen, als het element of item niets opgeeft.
// Gangbare generatormaten (kVA): het voorstel voor een generatorplek is de eerste die groot genoeg is.
export const GENERATOR_KVA = [20, 30, 45, 60, 100, 150, 200, 250, 300, 400, 500, 630, 800, 1000];
export const kvaVoorstel = (kva) => GENERATOR_KVA.find((k) => k >= kva) || Math.ceil(kva / 100) * 100;
export function standaardUitgangen(kva) {
  const k = Number(kva);
  if (!(k > 0)) return null;
  if (k < 30) return [{ type: 'CEE 32A 3F', aantal: 1 }, { type: 'CEE 16A mono', aantal: 1 }];
  if (k < 60) return [{ type: 'CEE 63A', aantal: 1 }, { type: 'CEE 32A 3F', aantal: 1 }, { type: 'CEE 16A mono', aantal: 1 }];
  if (k < 100) return [{ type: 'CEE 125A', aantal: 1 }, { type: 'CEE 63A', aantal: 1 }, { type: 'CEE 32A 3F', aantal: 1 }, { type: 'CEE 16A mono', aantal: 1 }];
  return [{ type: 'Powerlock', aantal: 1 }, { type: 'CEE 125A', aantal: 1 }, { type: 'CEE 63A', aantal: 1 }, { type: 'CEE 32A 3F', aantal: 1 }, { type: 'CEE 16A mono', aantal: 1 }];
}

// Heet dit element een kast (verdeelkast, eventbox, distro)? Een koelkast of dossierkast niet.
export const isKastNaam = (naam) => /(^|[\s(,/·-])(verdeel|stroom|event|straat|put|markt|schakel|zekerings?|hoofd|onder|sub)?kast(je|en)?(?![a-z])|eventbox|distro/i.test(naam || '');

// Standaardwaarden uit het bibliotheek-element (eigenschappen.kva / ampere).
export function stroomVan(item, element) {
  const eig = element?.eigenschappen || {};
  const eigen = item.velden?.stroom || {};
  let rol = eigen.rol;
  // Aansluitingen uit de bibliotheek (bv. podium: 32 A + 63 A), per item aan te vullen met voeding en kW.
  // Zonder bibliotheek kan een item zijn eigen lijst hebben (bv. een studio met 4 × 32 A): velden.stroom.aansluitingen.
  const eigenLijst = !(Array.isArray(eig.aansluitingen) && eig.aansluitingen.length) && Array.isArray(eigen.aansluitingen) && eigen.aansluitingen.length > 0;
  const basisA = eigenLijst ? eigen.aansluitingen : Array.isArray(eig.aansluitingen) ? eig.aansluitingen : [];
  const aansluitingen = basisA.length
    ? basisA.map((a, i) => ({ ampere: a.ampere ?? null, fase: a.fase || '3F', kw: a.kw ?? null, naam: a.naam || '', ...(eigen.aansluitingen?.[i] || {}) }))
    : null;
  if (rol === undefined) {
    if (aansluitingen || eig.eigen_generator) rol = 'verbruiker';
    else if (eig.kva || eig.generatorplek) rol = 'bron';
    else if (eig.ampere && (eig.rol === 'kast' || eig.stekkerdoos || isKastNaam(element?.naam))) rol = 'kast';
    else if (eig.kw) rol = 'verbruiker';
    else if (eig.kabeltype) rol = 'kabel';
    else rol = '';
  }
  // Ingang van een kast (stekker): bv. 'Powerlock' of 'CEE 125A'; een stekkerdoos: 'Schuko'.
  const ingang = eigen.ingang ?? eig.ingang ?? null;
  const invoer = !!eigen.invoer;
  return {
    rol,
    kva: eigen.kva ?? eig.kva ?? null,
    plek: !!eig.generatorplek,
    // Verbruiker met een eigen generator (lichtmast): hoeft niet aangesloten te worden en voedt niets anders.
    // velden.stroom.autonoom = false: toch aan een stroompunt hangen (de mast komt zonder generator of op het net).
    autonoom: !!eig.eigen_generator && eigen.autonoom !== false && (eigen.rol == null || eigen.rol === 'verbruiker'),
    cosphi: eigen.cosphi ?? 0.8,
    liter_per_uur: eigen.liter_per_uur ?? eig.liter_per_uur ?? null,
    // Kast zonder opgave: de stroomsterkte van zijn stekker.
    ampere: eigen.ampere ?? eig.ampere ?? (rol === 'kast' && ingang ? UITGANG_A[ingang] || null : null),
    ingang,
    // Materiaal op deze plek (velden.materiaal) telt mee: zijn vermogen komt bovenop wat hier zelf ingevuld is.
    kw: Number(eigen.kwMateriaal) > 0 ? (Number(eigen.kw ?? eig.kw) || 0) + Number(eigen.kwMateriaal) : eigen.kw ?? eig.kw ?? null,
    fase: eigen.fase ?? (eig.fase || '3F'),
    voeding: eigen.voeding ?? null,
    van: eigen.van ?? null,
    naar: eigen.naar ?? null,
    kabeltype: eigen.kabeltype ?? eig.kabeltype ?? null,
    verlopen: Array.isArray(eigen.verlopen) && eigen.verlopen.length ? eigen.verlopen : null,
    aansluitingen: rol === 'verbruiker' ? aansluitingen : null,
    eigenLijst: rol === 'verbruiker' && eigenLijst,
    // Uitgangen van een kast of bron: [{ type: 'CEE 32A 3F', aantal, doorlus? }], uit het item of de bibliotheek.
    // Een stroomgroep zonder opgave krijgt de standaard stopcontacten volgens zijn kVA; een invoerpunt
    // (stroom komt het gebouw binnen) geeft zijn ingang één op één door.
    uitgangen: Array.isArray(eigen.uitgangen) ? eigen.uitgangen : Array.isArray(eig.uitgangen) ? eig.uitgangen
      : rol === 'bron' && !eigen.vast ? standaardUitgangen(eigen.kva ?? eig.kva)
        : rol === 'kast' && invoer && ingang ? [{ type: ingang, aantal: 1, doorlus: true }] : null,
    uitgangenStandaard: !Array.isArray(eigen.uitgangen) && !Array.isArray(eig.uitgangen) && rol === 'bron' && !eigen.vast && !!standaardUitgangen(eigen.kva ?? eig.kva),
    afzekering: eigen.afzekering ?? eig.afzekering ?? null,
    // Verbruiker met eigen kabel (LED-trailer, Portix, Stihl …): enkel een kast binnen dat bereik, geen kabel van ons.
    eigen_kabel: Number(eigen.eigen_kabel ?? eig.eigen_kabel_m) || null,
    stekkerdoos: !!eig.stekkerdoos,
    invoer,
    vast: !!eigen.vast,
    // Twin: deze stroomgroep werkt samen met een tweede (id). 'samen' = vermogen opgeteld, 'reserve' = de tweede neemt over.
    twin: rol === 'bron' ? eigen.twin ?? null : null,
    twinWijze: eigen.twinWijze === 'reserve' ? 'reserve' : 'samen',
  };
}

// Kabels (één per aansluiting) die een kast of verbruiker nodig heeft: { voeding, ampere, fase, naar, label }.
export function kabelDoelen(item, s) {
  if (s.aansluitingen?.length) return s.aansluitingen.map((a, i) => ({ voeding: a.voeding, ampere: a.ampere, fase: a.fase, naar: `${item.id}#${i}`, label: a.naam || `${a.ampere || '?'} A` })).filter((d) => d.voeding);
  return s.voeding ? [{ voeding: s.voeding, ampere: s.ampere, fase: s.fase, naar: item.id, label: '' }] : [];
}
// Kabeltype voor één doel: volgens de uitgang die het op zijn voeding krijgt (bezetting van die knoop),
// anders volgens de ingang van het item of de ampère.
export function kabelTypeVoor(item, s, doel, voedingKnoop) {
  const uitgang = uitgangVoorKind(voedingKnoop?.bezetting, doel.naar);
  return (uitgang && INGANG_KABEL[uitgang]) || kabelVoor(doel.ampere, doel.naar === item.id ? s.ingang : null, doel.fase);
}
// Een item aan een voeding hangen: bij meerdere aansluitingen de eerste zonder voeding (daarna weer
// vanaf de eerste). Geeft de nieuwe velden.stroom en een tekstje over welke aansluiting het werd.
export function koppelVoeding(item, s, voedingId) {
  const stroom = { ...(item.velden?.stroom || {}), rol: s.rol };
  let welke = '';
  if (s.aansluitingen?.length) {
    const lijst = s.aansluitingen.map((a, i) => ({ ...(item.velden?.stroom?.aansluitingen?.[i] || {}) }));
    const i0 = s.aansluitingen.findIndex((a) => !a.voeding); const i = i0 < 0 ? 0 : i0;
    lijst[i].voeding = voedingId;
    stroom.aansluitingen = lijst;
    const a = s.aansluitingen[i]; welke = ` (${a.naam || `${a.ampere || '?'} A`}${s.aansluitingen.length > 1 ? `, ${i + 1} van ${s.aansluitingen.length}` : ''})`;
  } else stroom.voeding = voedingId;
  return { stroom, welke };
}

// Stekker: 230 V (mono, blauw) of 400 V (3 fasen, rood). Voor kabelkleur op de kaart.
export const KABEL_KLEUR = { 230: '#2563EB', 400: '#DC2626' };
export function kabelSpanning(kabeltype, naarKnoop) {
  if (kabeltype && /^3G/.test(kabeltype)) return 230;
  if (kabeltype && /^5G|Powerlock/.test(kabeltype)) return 400;
  if (naarKnoop?.s?.fase && naarKnoop.s.fase !== '3F') return 230;
  return 400;
}

// Bezetting van de uitgangen van een kast, bron of vaste aansluiting: per type aantal, bezet, vrij
// en welke kinderen erop hangen. Mono (230 V) op een mono-stopcontact, 3 fasen op een CEE 3F;
// een kast neemt de uitgang van zijn ingang (bv. de doorlus van een eventbox).
const UITGANG_MONO = new Set(['CEE 16A mono', 'Schuko']);
export const isMonoKnoop = (s) => (s.ingang ? UITGANG_MONO.has(s.ingang) : s.rol === 'verbruiker' && !!s.fase && s.fase !== '3F');
export const ampereNodig = (s) => (s.ingang && UITGANG_A[s.ingang]) || Number(s.ampere) || (isMonoKnoop(s) ? 16 : 32);
export function uitgangenBezetting(uitgangen, knoop) {
  const lijst = (uitgangen || []).filter((u) => u.type);
  if (!lijst.length) return null;
  const kinderen = (knoop?.kinderen || []).map((k) => ({ id: k.id, a: k.verloopA || ampereNodig(k.s), mono: isMonoKnoop(k.s) }));
  const r = lijst.map((u) => ({ type: u.type, naam: u.naam || '', net: netVan(u), aantal: Number(u.aantal) || 1, ampere: UITGANG_A[u.type] || null, mono: UITGANG_MONO.has(u.type), doorlus: !!u.doorlus, bezet: 0, kinderen: [] }));
  // Elke verbruiker neemt de kleinste passende uitgang die groot genoeg is; de zwaarste eerst.
  for (const k of kinderen.sort((x, y) => y.a - x.a)) {
    // Mono kan enkel op een mono-uitgang (schuko, CEE 16A mono): een 3-fasen-uitgang is geen optie.
    const past = (u) => (k.mono ? u.mono : !u.mono);
    // Geen verloopstukken: de stekker moet op een uitgang van dezelfde stroomsterkte passen; anders een verdeelkast ertussen.
    // 3 × 400 V + N eerst; een uitgang op 3 × 230 V (zonder nul) pas als er niets anders vrij is.
    const kand = r.filter((u) => u.bezet < u.aantal && (u.ampere || 0) === k.a && past(u)).sort((x, y) => (x.net === '3x230') - (y.net === '3x230'))[0];
    if (kand) { kand.bezet += 1; kand.kinderen.push(k.id); }
  }
  return r.map((u) => ({ ...u, vrij: u.aantal - u.bezet }));
}
// Op welke uitgang (type) van zijn voeding een kind hangt, of null als er geen vrije past.
export const uitgangVoorKind = (bezetting, kindId) => (bezetting || []).find((u) => u.kinderen.includes(kindId))?.type || null;

const naamVan = (it, el) => it.naam || el?.naam || (it.velden?.stroom?.invoer ? 'Stroominvoer' : null) || ({ bron: 'Bron', kast: 'Kast', verbruiker: 'Verbruiker' }[it.velden?.stroom?.rol]) || 'Item';

// Lengte van een kabel: in een binnenplan in het stelsel van dat plan (meter), anders op de kaart.
export function kabelLengte(it) {
  const l = it.velden?.binnen?.lokaal?.geometrie;
  if (l?.type === 'LineString') return l.coordinates.reduce((t, p, i) => (i ? t + Math.hypot(p[0] - l.coordinates[i - 1][0], p[1] - l.coordinates[i - 1][1]) : 0), 0);
  return lengte(it.geometrie);
}

// Verloop op een kabel: velden.stroom.verlopen = [{ punt: [lng, lat], van: kabeltype vóór het verloop }], gezien vanaf de voeding.
// Het kabeltype van de kabel zelf is dat aan de kant van 'naar'. Een verloop is een stuk kabel, geen kast.
export const kabelTypeBijVoeding = (s) => (Array.isArray(s?.verlopen) && s.verlopen[0]?.van) || s?.kabeltype || null;
export const kabelAmpere = (type) => KABEL_A[type] || null;
// De kabel in stukken per type: [{ type, coords }], van de voeding naar 'naar'; met de verlopen ertussen ({ punt, hoek, van, naar }).
export function kabelDelen(it) {
  const s = it?.velden?.stroom || {}; const c = it?.geometrie?.coordinates;
  if (it?.geometrie?.type !== 'LineString' || !c || c.length < 2) return { delen: [], verlopen: [] };
  const vl = (Array.isArray(s.verlopen) ? s.verlopen : []).filter((v) => Array.isArray(v?.punt));
  if (!vl.length) return { delen: [{ type: s.kabeltype || null, coords: c }], verlopen: [] };
  const lijn = turf.lineString(c);
  const pos = vl.map((v) => { try { const np = turf.nearestPointOnLine(lijn, turf.point(v.punt), { units: 'meters' }); return { v, i: Math.min(c.length - 2, np.properties.index), p: np.geometry.coordinates, d: np.properties.location }; } catch { return null; } })
    .filter(Boolean).sort((a, b) => a.d - b.d);
  const delen = []; const verlopen = []; let stuk = [c[0]]; let vanaf = 1;
  pos.forEach((x, n) => {
    for (; vanaf <= x.i; vanaf++) stuk.push(c[vanaf]);
    stuk.push(x.p);
    delen.push({ type: x.v.van || null, coords: stuk });
    const volgende = pos[n + 1]?.v.van || s.kabeltype || null;
    let hoek = 0; try { hoek = turf.bearing(c[x.i], c[x.i + 1]); } catch { /* korte lijn */ }
    verlopen.push({ punt: x.p, hoek, van: x.v.van || null, naar: volgende });
    stuk = [x.p];
  });
  for (; vanaf < c.length; vanaf++) stuk.push(c[vanaf]);
  delen.push({ type: s.kabeltype || null, coords: stuk });
  return { delen: delen.filter((d) => d.coords.length >= 2), verlopen };
}

// 1 fase 230 V: kW → A = kW*1000/230 ; 3 fasen 400 V: A = kW*1000/(√3*400*cosφ)
function ampereVan(kw, fase, cosphi = 0.9) {
  if (!kw) return 0;
  return fase === '3F' ? (kw * 1000) / (Math.sqrt(3) * 400 * cosphi) : (kw * 1000) / (230 * cosphi);
}

// Kabelgoot of kabelbrug uit de bibliotheek; eigenschappen.rolstoel = rolstoeltoegankelijk (lage, brede oprijplaten).
export const isKabelgoot = (el) => !!el && el.tekenwijze === 'lijn' && /kabelgoot|kabelbrug/i.test(el.naam || '');
// Werkplek Stroom: enkel het stroommateriaal zelf (bronnen, kasten, kabels, kabelgoten) is te verplaatsen of te wissen.
const stroomWerkCache = new WeakMap();
export const isStroomWerk = (it, el) => {
  if (!it) return false;
  const c = stroomWerkCache.get(it); if (c && c.el === el) return c.v;
  const v = ['bron', 'kast', 'kabel'].includes(stroomVan(it, el).rol) || isKabelgoot(el);
  stroomWerkCache.set(it, { el, v }); return v;
};
export const isRolstoelGoot = (el) => isKabelgoot(el) && (!!el.eigenschappen?.rolstoel || /rolstoel/i.test(el.naam || ''));
// Wie voedt wie, als stippellijn op de kaart (editor en deellink): van de voeding naar het item, per aansluiting.
// Ligt er al een getekende kabel van die voeding naar dat item (of die aansluiting), dan geen stippellijn.
export function voedingLijnen(items, elementenMap, vast = []) {
  const f = [];
  const byId = new Map([...vast.filter(isStroomVa).map((v) => [`va:${v.id}`, alsStroomItem(v)]), ...items.map((i) => [i.id, i])]);
  const getekend = new Set(items.filter((i) => i.velden?.stroom?.rol === 'kabel' && i.velden.stroom.van && i.velden.stroom.naar).map((i) => `${i.velden.stroom.van}>${i.velden.stroom.naar}`));
  for (const it of items) {
    const s2 = stroomVan(it, elementenMap.get(it.element_id));
    if (!it.geometrie) continue;
    // Hybride: een vaste aansluiting die een bron bijspringt (velden.stroom.net).
    if (s2.rol === 'bron') { const v = it.velden?.stroom?.net ? byId.get(it.velden.stroom.net) : null; if (v?.geometrie) f.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: [middelpunt(v.geometrie), middelpunt(it.geometrie)] }, properties: {} }); continue; }
    if (!['kast', 'verbruiker'].includes(s2.rol)) continue;
    // Eén stippellijn per voeding: een item met twee aansluitingen (podium 32 A + 63 A) krijgt er twee.
    const voedingen = s2.aansluitingen?.length ? s2.aansluitingen.map((a) => a.voeding).filter(Boolean) : s2.voeding ? [s2.voeding] : [];
    voedingen.forEach((vid, i) => {
      if (getekend.has(`${vid}>${it.id}`) || getekend.has(`${vid}>${it.id}#${i}`)) return;
      const v = byId.get(vid);
      if (!v?.geometrie) return;
      // Meerdere lijnen naar dezelfde bron: iets uit elkaar, zodat je ze apart ziet.
      const b = middelpunt(it.geometrie);
      const eind = voedingen.length > 1 ? verschuif({ type: 'Point', coordinates: b }, (i - (voedingen.length - 1) / 2) * 1.2, 0).coordinates : b;
      f.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: [middelpunt(v.geometrie), eind] }, properties: {} });
    });
  }
  return f;
}

// Doorlussen (bibliotheek: eigenschappen.doorlus = { max, afstand }): units die samen staan, hangen aan elkaar,
// zoals de composttoiletten van When Nature Calls (één aansluiting per 10 units). Units waarvan de middens hoogstens
// `afstand` meter uit elkaar liggen, vormen een rij; die rij gaat in stukken van `max` units. Per stuk is er één kop
// (de unit met een voeding, anders de eerste in de rij): enkel die wordt aangesloten, de rest is doorgelust.
// Geeft een Map: item-id → { kop, groep: [ids], max }.
export function doorlusGroepen(items, elementenMap) {
  const uit = new Map();
  const per = new Map();
  for (const it of items) {
    const el = it.element_id ? elementenMap.get(it.element_id) : null; const d = el?.eigenschappen?.doorlus;
    if (!d || !it.geometrie || it.verborgen || it.velden?.stroom?.losAansluiten) continue;
    const m = middelpunt(it.geometrie); if (!m) continue;
    // doorlus.groep: verschillende elementen die aan elkaar gekoppeld worden (bv. schakelunits CD, CE en CF) vormen samen één rij.
    const sl = d.groep ? `g:${d.groep}` : el.id;
    if (!per.has(sl)) per.set(sl, { d, lijst: [] });
    per.get(sl).lijst.push({ it, m });
  }
  for (const { d, lijst } of per.values()) {
    const max = Math.max(1, Number(d.max) || 10); const afst = Number(d.afstand) || 4;
    const lat0 = lijst[0].m[1] * Math.PI / 180;
    const xy = (m) => [m[0] * 111320 * Math.cos(lat0), m[1] * 110540];
    const p = lijst.map((x) => ({ ...x, xy: xy(x.m) }));
    const ouder = p.map((_, i) => i); const wortel = (i) => (ouder[i] === i ? i : (ouder[i] = wortel(ouder[i])));
    for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) if (Math.hypot(p[i].xy[0] - p[j].xy[0], p[i].xy[1] - p[j].xy[1]) <= afst) ouder[wortel(i)] = wortel(j);
    const rijen = new Map(); p.forEach((x, i) => { const w = wortel(i); if (!rijen.has(w)) rijen.set(w, []); rijen.get(w).push(x); });
    for (const rij of rijen.values()) {
      // Op volgorde langs de rij: van het ene uiteinde naar het andere (dichtste buur telkens).
      const xs = rij.map((x) => x.xy[0]); const ys = rij.map((x) => x.xy[1]);
      const langsX = Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys);
      const rest = [...rij].sort((a, b) => (langsX ? a.xy[0] - b.xy[0] : a.xy[1] - b.xy[1]));
      const volg = [rest.shift()];
      while (rest.length) { const l = volg[volg.length - 1]; let bi = 0; let bd = Infinity; rest.forEach((x, i) => { const dd = Math.hypot(x.xy[0] - l.xy[0], x.xy[1] - l.xy[1]); if (dd < bd) { bd = dd; bi = i; } }); volg.push(rest.splice(bi, 1)[0]); }
      for (let s = 0; s < volg.length; s += max) {
        const stuk = volg.slice(s, s + max).map((x) => x.it);
        const gevoed = (it) => { const st = it.velden?.stroom || {}; return !!st.voeding || (Array.isArray(st.aansluitingen) && st.aansluitingen.some((a) => a?.voeding)); };
        const kop = (stuk.find(gevoed) || stuk[0]).id; const groep = stuk.map((x) => x.id);
        for (const it of stuk) uit.set(it.id, { kop, groep, max });
      }
    }
  }
  return uit;
}

export function berekenStroom(items, elementenMap, { gelijktijdigheid = 0.8, marge = 0.1, fasen = [], routeLagen = [], vast = [] } = {}) {
  const knopen = new Map();
  const lengtesPerType = kabelLengtesVan(elementenMap);
  // Items in een binnenplan krijgen het gebouw of de tent achter hun naam, zodat je ze in het schema herkent.
  const hosts = new Map(items.map((i) => [i.id, i]));
  const metHost = (it, naam) => { const h = it.velden?.binnen?.host ? hosts.get(it.velden.binnen.host) : null; const hn = h ? h.naam || elementenMap.get(h.element_id)?.naam : null; return hn ? `${naam} · ${hn}` : naam; };
  // Vaste aansluitingen (stad, Fluvius) tellen als bron, met id 'va:<uuid>'.
  for (const it of [...vast.filter(isStroomVa).map(alsStroomItem), ...items]) {
    const el = it.element_id ? elementenMap.get(it.element_id) : null;
    const s = stroomVan(it, el);
    if (!s.rol) continue;
    if (s.aansluitingen?.length) {
      // Elke aansluiting is een eigen verbruiker met een eigen voeding.
      s.aansluitingen.forEach((a, i) => {
        const sa = { ...s, rol: 'verbruiker', ampere: a.ampere, fase: a.fase || '3F', kw: a.kw, voeding: a.voeding ?? null };
        const naam = `${metHost(it, naamVan(it, el))} · ${a.naam || `${a.ampere || '?'} A`}`;
        knopen.set(`${it.id}#${i}`, { id: `${it.id}#${i}`, item: it, el, s: sa, naam, kinderen: [] });
      });
      continue;
    }
    knopen.set(it.id, { id: it.id, item: it, el, s, naam: metHost(it, naamVan(it, el)), kinderen: [] });
  }
  // Generatorplek als power plant: generatoren en batterijen die binnen de plek staan, vormen samen die bron
  // (hun kVA telt op). Wat op zo'n generator aangesloten is, hangt aan de plek. Staat er nog niets in, dan
  // blijft het een plek met een voorstel in kVA.
  {
    const alias = new Map();
    for (const p of [...knopen.values()].filter((k) => k.s.rol === 'bron' && k.s.plek && k.item.geometrie?.type === 'Polygon')) {
      let poly; try { poly = turf.polygon(p.item.geometrie.coordinates); } catch { continue; }
      const binnen = [...knopen.values()].filter((k) => k !== p && k.s.rol === 'bron' && !k.s.plek && !k.s.vast && k.item.geometrie && (() => { const m = middelpunt(k.item.geometrie); try { return m && turf.booleanPointInPolygon(m, poly); } catch { return false; } })());
      if (!binnen.length) continue;
      const kva = binnen.reduce((t, k) => t + (Number(k.s.kva) || 0), 0);
      p.s = { ...p.s, kva: kva || null, uitgangen: p.s.uitgangen || standaardUitgangen(kva), uitgangenStandaard: !p.s.uitgangen };
      p.inhoud = binnen.map((k) => k.el?.naam || k.naam);
      for (const k of binnen) { alias.set(k.id, p.id); knopen.delete(k.id); }
    }
    if (alias.size) for (const k of knopen.values()) {
      if (alias.has(k.s.voeding)) k.s = { ...k.s, voeding: alias.get(k.s.voeding) };
      if (k.s.rol === 'kabel' && alias.has(k.s.van)) k.s = { ...k.s, van: alias.get(k.s.van) };
    }
  }
  // Doorgeluste units: hun verbruik telt bij de kop van hun groep, zelf worden ze niet aangesloten.
  {
    const knoopVan = (id) => knopen.get(id) || knopen.get(`${id}#0`);
    for (const [id, g] of doorlusGroepen(items, elementenMap)) {
      if (g.kop === id) continue; const k = knoopVan(id); const kop = knoopVan(g.kop); if (!k || !kop) continue;
      for (const [sl, x] of [...knopen]) if (sl.split('#')[0] === id && x.s.rol === 'verbruiker') { kop.s = { ...kop.s, kw: (Number(kop.s.kw) || 0) + (Number(x.s.kw) || 0) }; knopen.delete(sl); }
      kop.doorlus = g.groep.length;
    }
    for (const k of knopen.values()) if (k.doorlus > 1) k.naam = `${k.naam} · ${k.doorlus} units doorgelust`;
  }
  const meldingen = [];
  // Twins: twee stroomgroepen als één bron. De hoofdgroep draagt de boom; de partner hangt eraan vast en is
  // zelf geen bron meer. Wat op de partner aangesloten stond, telt bij de hoofdgroep.
  const partnerVan = new Map();
  for (const k of knopen.values()) {
    if (k.s.rol !== 'bron' || !k.s.twin || partnerVan.has(k.id)) continue;
    const pk = knopen.get(k.s.twin);
    if (!pk || pk.id === k.id || pk.s.rol !== 'bron' || pk.s.vast || k.s.vast || partnerVan.has(pk.id) || pk.twin) continue;
    partnerVan.set(pk.id, k.id);
    pk.twinVan = k.id;
    const samen = k.s.twinWijze !== 'reserve';
    const eigenKva = Number(k.s.kva) || 0; const pKva = Number(pk.s.kva) || 0;
    k.twin = { wijze: k.s.twinWijze, partner: pk, kvaElk: [eigenKva, pKva] };
    if (samen) {
      const kva = eigenKva + pKva;
      k.s = { ...k.s, kva: kva || null, ...(k.s.uitgangenStandaard ? { uitgangen: standaardUitgangen(kva) } : {}) };
    } else if (pKva && eigenKva && pKva < eigenKva) meldingen.push({ id: pk.item.id, soort: 'waarschuwing', tekst: `${pk.naam}: als reserve kleiner (${pKva} kVA) dan ${k.naam} (${eigenKva} kVA).` });
    k.naam = `${k.naam} · twin${samen ? '' : ' met reserve'}`;
  }
  const echteVoeding = (id) => (id && partnerVan.get(id)) || id;
  // Boom opbouwen.
  // Zonder voeding maar met een getekende kabel ernaartoe: de kabel bepaalt de voeding.
  const viaKabel = new Map();
  for (const k of knopen.values()) if (k.s.rol === 'kabel' && k.s.naar && k.s.van) viaKabel.set(k.s.naar, k.s.van);
  for (const k of knopen.values()) {
    if (k.s.rol === 'kabel' || k.s.rol === 'bron') continue;
    const vid = echteVoeding(k.s.voeding || viaKabel.get(k.id) || null);
    const ouder = vid ? knopen.get(vid) : null;
    if (ouder && ouder.s.rol !== 'verbruiker' && ouder.s.rol !== 'kabel' && ouder.id !== k.id) ouder.kinderen.push(k);
    else if (k.s.autonoom) k.autonoom = true;
    else if (k.s.rol !== 'kabel') { k.los = true; meldingen.push({ id: k.item.id, soort: 'waarschuwing', tekst: `${k.naam}: niet aangesloten op een bron of kast.` }); }
  }
  // Een kabel met een verloop: aan de voeding hangt de stekker van zijn eerste stuk, niet die van het toestel.
  for (const k of knopen.values()) {
    if (k.s.rol !== 'kabel' || !k.s.verlopen || !k.s.naar) continue;
    const doel = knopen.get(k.s.naar) || knopen.get(String(k.s.naar).split('#')[0]);
    const a = KABEL_A[kabelTypeBijVoeding(k.s)];
    if (doel && a) doel.verloopA = a;
  }
  // Uitgangen: wie hangt op welk stopcontact, en wie krijgt er geen.
  for (const k of knopen.values()) {
    if (k.s.rol !== 'kast' && k.s.rol !== 'bron') continue;
    k.bezetting = uitgangenBezetting(k.s.uitgangen, k);
    if (!k.bezetting) continue;
    for (const c of k.kinderen) {
      const op = k.bezetting.find((u) => u.kinderen.includes(c.id));
      if (op?.net === '3x230') meldingen.push({ id: c.item.id, soort: 'waarschuwing', tekst: `${c.naam} hangt op ${op.naam ? `uitgang ${op.naam} van ` : ''}${k.naam}: 3 × 230 V zonder nul. Enkel toestellen en kasten voor 3 × 230 V; een kast die 230 V tussen fase en nul maakt (schuko, CEE mono) krijgt hier geen nul. Een 63 A-uitgang levert zo ± 25 kVA in plaats van 44 kVA.` });
      if (op) continue;
      const a = c.verloopA || ampereNodig(c.s);
      const geenMono = isMonoKnoop(c.s) && !k.bezetting.some((u) => u.mono);
      meldingen.push({ id: c.item.id, soort: 'fout', tekst: geenMono ? `${k.naam} heeft geen mono-uitgang voor ${c.naam}: zet er een verdeeldoos tussen (bv. CEE 32A → schuko).` : `${k.naam}: geen vrije ${isMonoKnoop(c.s) ? 'mono' : `${a} A`}-uitgang voor ${c.naam}. Zet er een verdeelkast met die uitgang tussen, of een verloop op de kabel.` });
    }
  }
  // Lus-veiligheid + belasting optellen.
  const bezocht = new Set();
  const tel = (k) => {
    if (bezocht.has(k.id)) { meldingen.push({ id: k.item.id, soort: 'fout', tekst: `${k.naam}: kring in de aansluitingen.` }); return { kw: 0, fase: { L1: 0, L2: 0, L3: 0 } }; }
    bezocht.add(k.id);
    const fase = { L1: 0, L2: 0, L3: 0 };
    let kw = 0;
    if (k.s.rol === 'verbruiker') {
      kw = Number(k.s.kw) || 0;
      if (k.s.fase === '3F') { fase.L1 += kw / 3; fase.L2 += kw / 3; fase.L3 += kw / 3; } else fase[k.s.fase || 'L1'] += kw;
    }
    for (const c of k.kinderen) {
      const r = tel(c);
      kw += r.kw; fase.L1 += r.fase.L1; fase.L2 += r.fase.L2; fase.L3 += r.fase.L3;
    }
    // Mono kast (stekkerdoos, kast op een mono-stekker): alles erachter hangt op zijn ene fase.
    if (k.s.rol === 'kast' && isMonoKnoop(k.s)) { const f = k.s.fase && k.s.fase !== '3F' ? k.s.fase : 'L1'; fase.L1 = 0; fase.L2 = 0; fase.L3 = 0; fase[f] = kw; }
    k.kw = kw; k.fase = fase;
    k.ampereFase = { L1: (fase.L1 * 1000) / 230, L2: (fase.L2 * 1000) / 230, L3: (fase.L3 * 1000) / 230 };
    return { kw, fase };
  };
  const bronnen = [...knopen.values()].filter((k) => k.s.rol === 'bron' && !k.twinVan);
  for (const b of bronnen) {
    tel(b);
    const capaciteit = (Number(b.s.kva) || 0) * (Number(b.s.cosphi) || 0.8);
    b.capaciteit = capaciteit;
    b.belast = b.kw * gelijktijdigheid;
    b.procent = capaciteit ? (b.belast / capaciteit) * 100 : null;
    if (b.s.vast && b.s.ampere) {
      const max = Math.max(b.ampereFase?.L1 || 0, b.ampereFase?.L2 || 0, b.ampereFase?.L3 || 0) * gelijktijdigheid;
      b.maxA = max;
      if (max > b.s.ampere) meldingen.push({ id: b.item.id, soort: 'fout', tekst: `${b.naam}: ${Math.round(max)} A op een fase, meer dan de hoofdzekering van ${b.s.ampere} A.` });
    }
    // Een vaste kast waar in dit plan niets aan hangt, geeft hier geen meldingen.
    if (b.s.vast && !b.kinderen.length) continue;
    // Generatorplek: de leverancier kiest de generator; hier het voorstel volgens wat eraan hangt (met 25 % marge).
    if (b.s.plek && !b.s.kva) { b.voorstelKva = b.belast > 0 ? kvaVoorstel(b.belast / (Number(b.s.cosphi) || 0.8) * 1.25) : null; continue; }
    if (!b.s.kva) meldingen.push({ id: b.item.id, soort: 'waarschuwing', tekst: `${b.naam}: vermogen (kVA) ontbreekt.` });
    else if (b.procent > 100) meldingen.push({ id: b.item.id, soort: 'fout', tekst: `${b.naam}: overbelast (${Math.round(b.procent)} %).` });
    else if (b.procent > 80) meldingen.push({ id: b.item.id, soort: 'waarschuwing', tekst: `${b.naam}: zwaar belast (${Math.round(b.procent)} %).` });
  }
  // Kasten en verbruikers tegenover hun voeding.
  for (const k of knopen.values()) {
    if (k.s.rol === 'kast' && k.s.ampere) {
      const max = Math.max(k.ampereFase?.L1 || 0, k.ampereFase?.L2 || 0, k.ampereFase?.L3 || 0) * gelijktijdigheid;
      k.maxA = max;
      if (max > k.s.ampere) meldingen.push({ id: k.item.id, soort: 'fout', tekst: `${k.naam}: ${Math.round(max)} A op een fase, meer dan ${k.s.ampere} A.` });
      const f = k.fase || { L1: 0, L2: 0, L3: 0 };
      const vals = [f.L1, f.L2, f.L3];
      const hoog = Math.max(...vals); const laag = Math.min(...vals);
      // Een mono kast heeft maar één fase: daar valt niets te verdelen.
      if (!isMonoKnoop(k.s) && hoog > 0 && (hoog - laag) / hoog > 0.4) {
        const vol = ['L1', 'L2', 'L3'][vals.indexOf(hoog)]; const leeg = ['L1', 'L2', 'L3'][vals.indexOf(laag)];
        meldingen.push({ id: k.item.id, soort: 'tip', tekst: `${k.naam}: fasen ongelijk (${vol} ${hoog.toFixed(1)} kW, ${leeg} ${laag.toFixed(1)} kW). Zet een verbruiker van ${vol} op ${leeg}.` });
      }
    }
    if (k.s.rol === 'verbruiker' && k.s.voeding) {
      const ouder = knopen.get(k.s.voeding);
      if (ouder?.s.rol === 'kast' && ouder.s.ampere && k.s.ampere && k.s.ampere > ouder.s.ampere) {
        meldingen.push({ id: k.item.id, soort: 'fout', tekst: `${k.naam}: aansluiting ${k.s.ampere} A op kast van ${ouder.s.ampere} A.` });
      }
      if (k.s.ampere && k.s.kw) {
        const a = ampereVan(k.s.kw, k.s.fase);
        if (a > k.s.ampere) meldingen.push({ id: k.item.id, soort: 'waarschuwing', tekst: `${k.naam}: ${k.s.kw} kW vraagt ± ${Math.round(a)} A, meer dan de aansluiting van ${k.s.ampere} A.` });
      }
    }
  }
  // Kabels: lengte + marge, omgezet naar de standaardlengtes uit de bibliotheek; type tegenover verbruiker; kruisingen.
  const routes = items.filter((i) => i.geometrie?.type === 'LineString' && routeLagen.includes(i.laag_id) && (i.velden?.stroom?.rol || '') !== 'kabel');
  // Kabelgoten (gewoon of rolstoel) die al op het plan liggen: een kruising binnen 1,2 m daarvan is gedekt.
  const goten = items.filter((i) => i.geometrie?.type === 'LineString' && !i.verborgen && isKabelgoot(elementenMap.get(i.element_id)));
  const kabels = []; const kruispunten = [];
  for (const k of knopen.values()) {
    if (k.s.rol !== 'kabel' || k.item.geometrie?.type !== 'LineString') continue;
    const l = kabelLengte(k.item);
    const nodig = l * (1 + marge);
    const bestelling = kabelBestelling(nodig, k.s.kabeltype, lengtesPerType);
    const besteld = bestelling.meter;
    // Met een verloop: elk stuk apart in zijn eigen type (de lengte naar verhouding van het stuk op de kaart).
    const delen = k.s.verlopen ? kabelDelen(k.item).delen : [];
    let kruisingen = 0; let gedekt = 0;
    // Een kabel binnen kruist geen parcours of route.
    if (!k.item.velden?.binnen) for (const r of routes) {
      try {
        for (const f of turf.lineIntersect(k.item.geometrie, r.geometrie).features) {
          kruisingen += 1;
          const punt = f.geometry.coordinates;
          let goot = false;
          for (const g of goten) { try { if (turf.pointToLineDistance(turf.point(punt), turf.lineString(g.geometrie.coordinates), { units: 'meters' }) <= 1.2) { goot = true; break; } } catch {} }
          if (goot) gedekt += 1;
          // Richting van de kabel op dat punt: daar komt de goot langs.
          let richting = 0; try { const np = turf.nearestPointOnLine(turf.lineString(k.item.geometrie.coordinates), turf.point(punt), { units: 'meters' }); const c = k.item.geometrie.coordinates; const i = Math.min(c.length - 2, np.properties.index); richting = turf.bearing(c[i], c[i + 1]); } catch {}
          kruispunten.push({ punt, richting, kabel: k.item.id, route: r.id, gedekt: goot });
        }
      } catch {}
    }
    kruisingen = kruisingen - gedekt;
    const kabelA = KABEL_A[k.s.kabeltype] || k.s.ampere || null;
    const naar = k.s.naar ? knopen.get(k.s.naar) : null;
    if (kabelA && naar?.s.ampere && naar.s.ampere > kabelA) meldingen.push({ id: k.item.id, soort: 'fout', tekst: `Kabel naar ${naar.naam}: ${kabelA} A-kabel voor een ${naar.s.ampere} A-aansluiting.` });
    const ing = naar?.s.ingang; const past = ing && INGANG_KABEL[ing];
    if (past && k.s.kabeltype && k.s.kabeltype !== past) meldingen.push({ id: k.item.id, soort: 'fout', tekst: `Kabel naar ${naar.naam}: de ingang is ${ing}, dus een kabel ${past}${ing === 'Powerlock' ? ' (set van 5 aders)' : ''}.` });
    if (kruisingen) meldingen.push({ id: k.item.id, soort: 'waarschuwing', tekst: `Kabel${naar ? ` naar ${naar.naam}` : ''} kruist ${kruisingen}× het parcours of een route zonder kabelgoot: kabelgoot (of rolstoelgoot) nodig.` });
    const van = k.s.van ? knopen.get(k.s.van) : null;
    if (delen.length > 1) {
      const tot = delen.reduce((t, d) => t + lengte({ type: 'LineString', coordinates: d.coords }), 0) || 1;
      delen.forEach((d, n) => {
        const ld = (l * lengte({ type: 'LineString', coordinates: d.coords })) / tot;
        const b = kabelBestelling(ld * (1 + marge), d.type, lengtesPerType);
        kabels.push({ id: n ? `${k.id}~${n}` : k.id, naam: k.naam, type: d.type || 'onbekend type', lengte: ld, besteld: b.meter, stukken: b.stukken, stukkenTekst: b.tekst, kruisingen: n ? 0 : kruisingen, van: van?.naam || null, naar: naar?.naam || null, spanning: kabelSpanning(d.type, naar), ampere: KABEL_A[d.type] || null, verloop: true });
      });
    } else kabels.push({ id: k.id, naam: k.naam, type: k.s.kabeltype || 'onbekend type', lengte: l, besteld, stukken: bestelling.stukken, stukkenTekst: bestelling.tekst, kruisingen, van: van?.naam || null, naar: naar?.naam || null, spanning: kabelSpanning(k.s.kabeltype, naar), ampere: kabelA });
  }
  // Per type: aantal stukken en meter, en per standaardlengte het aantal (lengtes: { 50: 2, 25: 1 }).
  const kabelLijst = new Map();
  for (const c of kabels) {
    const aders = KABEL_ADERS[c.type] || 1;
    const r = kabelLijst.get(c.type) || { type: c.type, stuks: 0, meter: 0, aders, lengtes: {}, standaard: !!lengtesPerType[c.type], standaardLengtes: lengtesPerType[c.type] || null };
    for (const [l, n] of Object.entries(c.stukken)) { r.lengtes[l] = (r.lengtes[l] || 0) + n * aders; r.stuks += n * aders; }
    r.meter += c.besteld * aders;
    kabelLijst.set(c.type, r);
  }
  const kabelbruggen = kabels.reduce((s, c) => s + c.kruisingen, 0); // nog zonder kabelgoot
  // Brandstof per fase met begin en einde.
  const brandstof = [];
  for (const f of fasen) {
    if (!f.van || !f.tot) continue;
    const uren = (new Date(f.tot) - new Date(f.van)) / 36e5;
    if (!(uren > 0)) continue;
    let liter = 0;
    for (const b of bronnen) {
      if (b.item.fase_ids?.length && !b.item.fase_ids.includes(f.id)) continue;
      if (b.s.liter_per_uur) liter += b.s.liter_per_uur * uren;
      // Twin die samen levert: de tweede groep draait mee. Een reserve staat stil.
      if (b.twin && b.twin.wijze !== 'reserve' && b.twin.partner.s.liter_per_uur) liter += b.twin.partner.s.liter_per_uur * uren;
    }
    if (liter) brandstof.push({ fase: f.naam, uren, liter });
  }
  return { bronnen, knopen, meldingen, kabels, kabelLijst: [...kabelLijst.values()], kabelbruggen, kruispunten, brandstof, gelijktijdigheid, lengtesPerType };
}

// Eendraadschema als geneste lijst met posities (voor SVG en PDF).
export function schemaIndeling(bronnen) {
  const rijen = [];
  const loop = (k, diepte) => {
    rijen.push({ k, diepte });
    for (const c of k.kinderen) loop(c, diepte + 1);
  };
  for (const b of bronnen) loop(b, 0);
  return rijen;
}

export function knoopTekst(k) {
  const s = k.s;
  if (s.rol === 'bron' && s.plek && !s.kva) return `Generatorplek · ${k.belast ? k.belast.toFixed(1) : 0} kW · ${k.voorstelKva ? `voorstel ${k.voorstelKva} kVA` : 'nog niets aangesloten'}`;
  if (s.rol === 'bron') return `${k.twin ? (k.twin.wijze === 'reserve' ? `${s.kva || '?'} kVA + reserve ${k.twin.kvaElk[1] || '?'}` : `${k.twin.kvaElk[0] || '?'} + ${k.twin.kvaElk[1] || '?'} = ${s.kva || '?'}`) : s.kva || '?'} kVA · ${k.belast ? k.belast.toFixed(1) : 0} kW${k.procent != null ? ` · ${Math.round(k.procent)} %` : ''}`;
  if (s.rol === 'kast') return `${s.ampere || '?'} A · ${k.kw ? k.kw.toFixed(1) : 0} kW · L1 ${(k.fase?.L1 || 0).toFixed(1)} · L2 ${(k.fase?.L2 || 0).toFixed(1)} · L3 ${(k.fase?.L3 || 0).toFixed(1)}`;
  return `${s.kw || '?'} kW · ${s.fase === '3F' ? '3 fasen' : s.fase}${s.ampere ? ` · ${s.ampere} A` : ''}`;
}

// Kabellijst als CSV (puntkomma, Excel-klaar).
export function kabellijstCsv(r) {
  const rijen = [['Kabel', 'Van', 'Naar', 'Type', 'Spanning', 'Lengte (m)', 'Bestellen (m)', 'Stukken', 'Kabelbruggen']];
  for (const c of r.kabels) rijen.push([c.naam, c.van || '', c.naar || '', c.type, `${c.spanning} V`, c.lengte.toFixed(1).replace('.', ','), c.besteld, c.stukkenTekst, c.kruisingen]);
  rijen.push([]);
  rijen.push(['Samenvatting', '', '', 'Type', '', '', 'Meter', 'Stuks', 'Per lengte']);
  for (const c of r.kabelLijst) rijen.push(['', '', '', c.type, '', '', c.meter, c.stuks, stukkenTekst(c.lengtes)]);
  return rijen.map((rij) => rij.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
}
