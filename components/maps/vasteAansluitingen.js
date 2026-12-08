'use client';

// Vaste aansluitingen: stroomkasten en aansluitpunten van steden, Fluvius of privé,
// over alle evenementen heen (tabel maps.vaste_aansluitingen). Elk plan toont
// wat in zijn kaartbeeld ligt; in de stroomplanning tellen ze als bron.
//
// Een vaste aansluiting krijgt in de stroomboom het id 'va:<uuid>', zodat
// velden.stroom.voeding en kabels (van) ernaar kunnen verwijzen.

import { maps, foutTekst } from './db';

export const VA = 'va:';
export const isVaId = (id) => typeof id === 'string' && id.startsWith(VA);
export const vaId = (va) => `${VA}${va.id}`;
export const vaUuid = (id) => (isVaId(id) ? id.slice(VA.length) : null);

export const SOORTEN = [
  ['putkast', 'Putkast', 'Ondergrondse evenementenkast, deksel in het wegdek'],
  ['straatkast', 'Straatkast', 'Bovengrondse kast of marktkast'],
  ['losse_aansluiting', 'Losse aansluiting', 'Aansluitpunt aan een gevel of paal'],
  ['gebouw', 'Vaste aansluiting gebouw', 'Aansluiting in of aan een gebouw'],
  ['waterkast', 'Waterkast', 'Kast of put met een waterteller'],
  ['tappunt', 'Tappunt water', 'Kraan of wateraansluiting (RVS-kast, put, fontein)'],
  ['hydrant', 'Hydrant', 'Brandkraan: water via een standpijp, aan te vragen bij de waterbeheerder'],
];
// Waterpunten tellen niet mee als stroombron.
export const WATER_SOORTEN = new Set(['waterkast', 'tappunt', 'hydrant']);
export const isStroomVa = (v) => !!v && !WATER_SOORTEN.has(v.soort);
export const KLEUR_WATER = '#0284C7';
// Groepen om aan of uit te zetten in het lagenpaneel.
export const VA_GROEPEN = [{ id: 'stroom', naam: 'Stroomkasten en gebouwen', kleur: '#0E7490' }, { id: 'water', naam: 'Waterpunten', kleur: '#0284C7' }, { id: 'hydrant', naam: 'Hydranten', kleur: '#7DD3FC' }];
export const vaGroep = (v) => (v.soort === 'hydrant' ? 'hydrant' : WATER_SOORTEN.has(v.soort) ? 'water' : 'stroom');
export const SOORT_NAAM = Object.fromEntries(SOORTEN.map(([k, t]) => [k, t]));
export const BEHEERDERS = [['stad', 'Stad of gemeente'], ['fluvius', 'Fluvius'], ['farys', 'Farys (water)'], ['prive', 'Privé']];
export const UITGANG_TYPES = ['CEE 16A mono', 'Schuko', 'CEE 32A mono', 'CEE 16A 3F', 'CEE 32A 3F', 'CEE 63A', 'CEE 125A', 'Powerlock'];
// Ampère per uitgangstype, om vrije uitgangen te matchen met aansluitingen van verbruikers.
export const UITGANG_A = { 'CEE 16A mono': 16, Schuko: 16, 'CEE 32A mono': 32, 'CEE 16A 3F': 16, 'CEE 32A 3F': 32, 'CEE 63A': 63, 'CEE 125A': 125, Powerlock: 400 };
export const KLEUR = '#0E7490';
// Net van een driefasige uitgang. In België komt naast 3 × 400 V + N nog 3 × 230 V zonder nul voor (oud net,
// vaak op dezelfde rode CEE-stekker). Daarop werkt niets dat 230 V tussen fase en nul nodig heeft.
export const DRIEFASE_TYPES = new Set(['CEE 16A 3F', 'CEE 32A 3F', 'CEE 63A', 'CEE 125A', 'Powerlock']);
export const NETTEN = [['3N400', '3 × 400 V + N'], ['3x230', '3 × 230 V (zonder N)']];
export const NET_NAAM = Object.fromEntries(NETTEN);
export const netVan = (u) => (u && DRIEFASE_TYPES.has(u.type) ? (u.net === '3x230' ? '3x230' : '3N400') : null);

// Vermogen van de kast: opgegeven kVA, anders uit de hoofdzekering (3 fasen, 400 V).
const netSpanning = (va) => { const n = (va.uitgangen || []).map(netVan).filter(Boolean); return n.length && n.every((x) => x === '3x230') ? 230 : 400; };
export const kvaVan = (va) => (Number(va.kva) > 0 ? Number(va.kva) : Number(va.max_ampere) > 0 ? Math.round((Math.sqrt(3) * netSpanning(va) * Number(va.max_ampere)) / 1000) : null);

// Pseudo-item voor stroom.js: dezelfde vorm als een item met velden.stroom.
export function alsStroomItem(va) {
  return {
    id: vaId(va), naam: va.naam, geometrie: va.geometrie, vast: va,
    velden: { stroom: { rol: 'bron', kva: kvaVan(va), cosphi: 1, ampere: va.max_ampere ?? null, vast: true, ...(Array.isArray(va.uitgangen) && va.uitgangen.some((u) => u.type) ? { uitgangen: va.uitgangen } : {}) } },
  };
}

export const uitgangTekst = (u) => `${u.naam ? `${u.naam}: ` : ''}${u.aantal || 1} × ${u.type}${netVan(u) === '3x230' ? ' (3 × 230 V, zonder N)' : ''}`;
export const uitgangenTekst = (va) => (va.uitgangen || []).filter((u) => u.type).map(uitgangTekst).join(', ');

// gekozen: het id van de gekozen aansluiting, of een Set van ids als er meerdere gekozen zijn.
export function naarGeojsonVa(lijst, { gekozen = null } = {}) {
  const is = gekozen instanceof Set ? (id) => gekozen.has(id) : (id) => id === gekozen;
  return {
    type: 'FeatureCollection',
    features: lijst.filter((v) => v.actief !== false && v.geometrie?.type === 'Point').map((v) => ({
      type: 'Feature', geometry: v.geometrie,
      properties: { id: v.id, soort: v.soort, icoon: `fm-va-${v.soort}${v.water && !WATER_SOORTEN.has(v.soort) ? '-w' : ''}`, naam: v.soort === 'hydrant' ? '' : v.naam, label: v.soort === 'hydrant' ? '' : `${v.naam}${v.max_ampere ? ` · ${v.max_ampere} A` : ''}`, gekozen: is(v.id), water: WATER_SOORTEN.has(v.soort) },
    })),
  };
}

// Kaarticonen per soort: vierkant (straatkast), rond met deksel (putkast), driehoek (losse), huisje (gebouw).
export function zorgVoorVaIconen(map) {
  if (map.hasImage('fm-va-hydrant')) return;
  // Druppel (water), getekend rond (cx, cy) met grootte s.
  const druppel = (x, cx, cy, s) => { x.beginPath(); x.moveTo(cx, cy - s); x.bezierCurveTo(cx + s * 0.9, cy - s * 0.1, cx + s * 0.8, cy + s * 0.9, cx, cy + s * 0.9); x.bezierCurveTo(cx - s * 0.8, cy + s * 0.9, cx - s * 0.9, cy - s * 0.1, cx, cy - s); x.closePath(); };
  const maakWater = (soort) => {
    const c = document.createElement('canvas'); c.width = 48; c.height = 48;
    const x = c.getContext('2d'); x.lineWidth = 3; x.strokeStyle = '#fff'; x.fillStyle = KLEUR_WATER;
    x.beginPath();
    if (soort === 'hydrant') x.arc(24, 24, 15, 0, Math.PI * 2); else if (soort === 'waterkast') x.rect(8, 8, 32, 32); else { x.moveTo(24, 6); x.lineTo(42, 24); x.lineTo(24, 42); x.lineTo(6, 24); x.closePath(); }
    x.fill(); x.stroke();
    x.fillStyle = '#fff'; druppel(x, 24, 24, soort === 'hydrant' ? 8 : 9); x.fill();
    map.addImage(`fm-va-${soort}`, x.getImageData(0, 0, 48, 48), { pixelRatio: 2 });
  };
  const maak = (soort, metWater = false) => {
    const c = document.createElement('canvas'); c.width = 48; c.height = 48;
    const x = c.getContext('2d');
    x.lineWidth = 3; x.strokeStyle = '#fff'; x.fillStyle = KLEUR;
    x.beginPath();
    if (soort === 'putkast') { x.arc(24, 24, 17, 0, Math.PI * 2); }
    else if (soort === 'losse_aansluiting') { x.moveTo(24, 5); x.lineTo(43, 41); x.lineTo(5, 41); x.closePath(); }
    else if (soort === 'gebouw') { x.moveTo(24, 5); x.lineTo(43, 20); x.lineTo(43, 42); x.lineTo(5, 42); x.lineTo(5, 20); x.closePath(); }
    else { x.rect(7, 7, 34, 34); }
    x.fill(); x.stroke();
    // Bliksem
    x.fillStyle = '#fff'; x.beginPath(); x.moveTo(26, 13); x.lineTo(17, 27); x.lineTo(23, 27); x.lineTo(21, 37); x.lineTo(31, 22); x.lineTo(25, 22); x.closePath(); x.fill();
    if (soort === 'putkast') { x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.arc(24, 24, 12, 0, Math.PI * 2); x.stroke(); }
    // Kast met ook water: blauwe druppel in de hoek.
    if (metWater) { x.lineWidth = 2; x.strokeStyle = '#fff'; x.fillStyle = KLEUR_WATER; druppel(x, 39, 10, 8); x.fill(); x.stroke(); }
    map.addImage(`fm-va-${soort}${metWater ? '-w' : ''}`, x.getImageData(0, 0, 48, 48), { pixelRatio: 2 });
  };
  for (const [k] of SOORTEN) { if (WATER_SOORTEN.has(k)) maakWater(k); else { maak(k); maak(k, true); } }
}

export function vaKaartLagen() {
  return [
    { id: 'fm-va-kring', type: 'circle', source: 'fm-va', filter: ['get', 'gekozen'], paint: { 'circle-radius': 19, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#1d1d1b', 'circle-stroke-width': 2 } },
    { id: 'fm-va', type: 'symbol', source: 'fm-va', layout: { 'icon-image': ['coalesce', ['get', 'icoon'], ['concat', 'fm-va-', ['get', 'soort']]], 'icon-size': ['interpolate', ['linear'], ['zoom'], 15, ['case', ['==', ['get', 'soort'], 'hydrant'], 0.01, 1], 16.5, ['case', ['==', ['get', 'soort'], 'hydrant'], 0.7, 1]], 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'text-field': ['get', 'label'], 'text-size': 10.5, 'text-font': ['Noto Sans Bold'], 'text-offset': [0, 1.5], 'text-anchor': 'top', 'text-optional': true }, paint: { 'text-color': KLEUR, 'text-halo-color': '#fff', 'text-halo-width': 1.5, 'icon-opacity': 1, 'text-opacity': 1 } },
  ];
}

// Dempen buiten de werkruimte Stroom: wel zichtbaar, maar bescheiden.
export function zetVaDekking(map, vol) {
  if (!map.getLayer('fm-va')) return;
  map.setPaintProperty('fm-va', 'icon-opacity', vol ? 1 : 0.55);
  map.setPaintProperty('fm-va', 'text-opacity', vol ? 1 : 0.55);
  map.setLayoutProperty('fm-va', 'text-field', vol ? ['get', 'label'] : ['get', 'naam']);
}

// Welke vaste aansluitingen horen bij dit plan: wat binnen het werkgebied ligt (de items van het plan
// plus een marge), en alles waar een item of kabel van dit plan al naar verwijst. Het register zelf
// blijft over alle evenementen heen; een plan rekent en kiest enkel met de kasten van zijn eigen terrein.
const eersteXY = (g) => { let c = g?.coordinates; while (Array.isArray(c) && Array.isArray(c[0])) c = c[0]; return Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]) ? c : null; };
export function vastVoorPlan(vast, plan, items, margeM = 750) {
  if (!vast?.length) return vast || [];
  const gebruikt = new Set();
  const merk = (id) => { if (isVaId(id)) gebruikt.add(vaUuid(id)); };
  let w = Infinity; let z = Infinity; let o = -Infinity; let n = -Infinity;
  for (const it of items || []) {
    const s = it.velden?.stroom;
    if (s) { merk(s.voeding); merk(s.van); merk(s.naar); for (const a of s.aansluitingen || []) merk(a.voeding); }
    const c = eersteXY(it.geometrie);
    if (c) { if (c[0] < w) w = c[0]; if (c[0] > o) o = c[0]; if (c[1] < z) z = c[1]; if (c[1] > n) n = c[1]; }
  }
  if (!Number.isFinite(w)) {
    const c = Array.isArray(plan?.centrum) ? plan.centrum : null;
    if (!c) return vast.filter((v) => gebruikt.has(v.id));
    w = o = c[0]; z = n = c[1]; margeM = Math.max(margeM, 2000);
  }
  const dLat = margeM / 111320; const dLng = margeM / (111320 * Math.cos((((z + n) / 2) * Math.PI) / 180));
  return vast.filter((v) => {
    if (gebruikt.has(v.id)) return true;
    const c = v.geometrie?.coordinates;
    return !!c && c[0] >= w - dLng && c[0] <= o + dLng && c[1] >= z - dLat && c[1] <= n + dLat;
  });
}

// ---------- Data ----------
export async function laadVasteAansluitingen() {
  const { data, error } = await maps().from('vaste_aansluitingen').select('*').eq('actief', true).order('gemeente').order('naam');
  if (error) throw error;
  return data || [];
}

export async function bewaarVasteAansluiting(va, profielId) {
  const { id, created_at, updated_at, ...rest } = va;
  const rij = { ...rest, bewerkt_door: profielId || null };
  const q = id ? maps().from('vaste_aansluitingen').update(rij).eq('id', id) : maps().from('vaste_aansluitingen').insert({ ...rij, aangemaakt_door: profielId || null });
  const { data, error } = await q.select().single();
  if (error) throw new Error(foutTekst(error));
  return data;
}

// Gemeente uit de coördinaten (Nominatim), zoals bij de brandweerzone.
export async function gemeenteBij(punt) {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&accept-language=nl&lon=${punt[0]}&lat=${punt[1]}`);
    const j = await r.json();
    const a = j.address || {};
    const gemeente = a.municipality || a.city || a.town || a.village || null;
    const adres = [a.road, a.house_number].filter(Boolean).join(' ') || null;
    return { gemeente, adres };
  } catch { return { gemeente: null, adres: null }; }
}

// Plaatsfiche-item (stroomkast) omzetten naar een vaste aansluiting. Het item blijft bestaan.
export function uitPlekItem(it, el, middelpunt) {
  const s = it.velden?.stroom || {};
  const eig = el?.eigenschappen || {};
  return {
    naam: it.naam || el?.naam || 'Stroomkast', soort: 'straatkast', beheerder: 'stad', geometrie: { type: 'Point', coordinates: middelpunt },
    uitgangen: [], max_ampere: s.ampere ?? eig.ampere ?? null, kva: s.kva ?? eig.kva ?? null, opmerking: it.notitie || null, bron_item_id: it.id,
  };
}
