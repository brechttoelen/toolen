// Aansluitpunten op kasten, generatoren en batterijen: waar een kabel in- en uitgaat.
// De ingang zit aan de bovenkant van het element (y = +diepte/2 in het eigen stelsel), de uitgangen aan de
// onderkant, één punt per soort uitgang (mono, 32 A, 63 A, 125 A, Powerlock). Een verbruiker heeft geen vaste
// punten: een kabel komt op de rand toe, op de plek die het dichtst bij zijn vorige knikpunt ligt.
// Een kabel bewaart geen coördinaat van zijn punt: bij elke verplaatsing of draaiing wordt het opnieuw berekend
// (velden.stroom.vanPunt kan een soort uitgang vastleggen, anders volgt het punt het kabeltype).
import * as turf from '@turf/turf';
import { middelpunt } from './geo';
import { UITGANG_A } from './vasteAansluitingen';

const M = { units: 'meters' };
// Volgorde van links naar rechts op de onderrand.
const VOLGORDE = ['Schuko', 'CEE 16A mono', 'CEE 32A mono', 'CEE 16A 3F', 'CEE 32A 3F', 'CEE 63A', 'CEE 125A', 'Powerlock'];
const MONO = new Set(['Schuko', 'CEE 16A mono', 'CEE 32A mono']);
// Welke uitgang bij een kabeltype hoort.
export const KABEL_UITGANG = { '3G2,5 (16A)': 'CEE 16A mono', '5G2,5 (16A)': 'CEE 16A 3F', '5G6 (32A)': 'CEE 32A 3F', '5G16 (63A)': 'CEE 63A', '5G35 (125A)': 'CEE 125A', 'Powerlock (400A)': 'Powerlock' };
// Kleur van een punt: mono blauw, 3 fasen rood, zwaar (125 A, Powerlock) donkerrood.
export const puntKleur = (type) => (MONO.has(type) ? '#2563EB' : type === 'CEE 125A' || type === 'Powerlock' ? '#7F1D1D' : '#DC2626');

// Midden, draaiing en maat van een item: uit de parameters van een element, anders uit de omhullende.
function kaderVan(it, el) {
  const p = it.parameters || {};
  if (Array.isArray(p.midden) && Number(p.breedte) > 0 && Number(p.diepte) > 0) return { m: p.midden, rot: Number(p.rot) || 0, b: Number(p.breedte), d: Number(p.diepte) };
  if (!it.geometrie) return null;
  if (it.geometrie.type === 'Point') return { m: it.geometrie.coordinates, rot: 0, b: 0, d: 0 };
  const m = middelpunt(it.geometrie);
  const b = Number(el?.breedte_m) || 0; const d = Number(el?.diepte_m) || 0;
  return { m, rot: Number(p.rot) || 0, b, d };
}
// Punt in het eigen stelsel van het item (x naar rechts, y naar boven, meter) → lengte/breedte.
function opKaart(k, x, y) {
  const r = (k.rot * Math.PI) / 180;
  const xr = x * Math.cos(r) + y * Math.sin(r);
  const yr = -x * Math.sin(r) + y * Math.cos(r);
  const afst = Math.hypot(xr, yr);
  if (afst < 1e-9) return k.m;
  return turf.destination(k.m, afst, (Math.atan2(xr, yr) * 180) / Math.PI, M).geometry.coordinates;
}

// Vaste punten van een kast of bron. s = stroomVan(item, element).
export function aansluitPunten(it, el, s) {
  if (!s || !['kast', 'bron'].includes(s.rol) || s.plek) return [];
  const k = kaderVan(it, el);
  if (!k || !(k.b > 0)) return [];
  const uit = [];
  const soorten = new Map();
  for (const u of s.uitgangen || []) { if (!u?.type) continue; soorten.set(u.type, (soorten.get(u.type) || 0) + (Number(u.aantal) || 1)); }
  const lijst = [...soorten.entries()].sort((a, b) => (VOLGORDE.indexOf(a[0]) + 99) % 99 - (VOLGORDE.indexOf(b[0]) + 99) % 99);
  const n = lijst.length;
  lijst.forEach(([type, aantal], i) => {
    const x = n === 1 ? 0 : -k.b / 2 + (k.b * (i + 0.5)) / n;
    uit.push({ sleutel: `u:${type}`, soort: 'uit', type, aantal, ampere: UITGANG_A[type] || null, pos: opKaart(k, x, -k.d / 2) });
  });
  // Een kast heeft altijd een ingang; een bron enkel als ze zelf gevoed wordt (batterij achter een generator).
  if (s.rol === 'kast' || s.voeding || s.ingang) uit.push({ sleutel: 'in', soort: 'in', type: s.ingang || null, aantal: 1, ampere: s.ampere || null, pos: opKaart(k, 0, k.d / 2) });
  return uit;
}

// Het punt waar een kabel aan dit item vastzit. kant: 'van' (de voeding) of 'naar'. buur: het knikpunt ernaast.
export function kabelEinde(it, el, s, kabel, kant, buur) {
  if (!it?.geometrie) return null;
  if (it.geometrie.type === 'Point') return it.geometrie.coordinates;
  const punten = aansluitPunten(it, el, s);
  const sk = kabel?.velden?.stroom || {};
  if (punten.length) {
    if (kant === 'naar') { const p = punten.find((x) => x.soort === 'in'); if (p) return p.pos; }
    else {
      const uit = punten.filter((x) => x.soort === 'uit');
      const gewenst = sk.vanPunt || KABEL_UITGANG[(Array.isArray(sk.verlopen) && sk.verlopen[0]?.van) || sk.kabeltype];
      const p = uit.find((x) => x.type === gewenst)
        || (gewenst && uit.slice().sort((a, b) => Math.abs((a.ampere || 0) - (UITGANG_A[gewenst] || 0)) - Math.abs((b.ampere || 0) - (UITGANG_A[gewenst] || 0)))[0]);
      if (p) return p.pos;
    }
  }
  // Verbruiker (of kast zonder maat): op de rand, zo dicht mogelijk bij het knikpunt ernaast.
  if (it.geometrie.type === 'Polygon' && buur) {
    try { return turf.nearestPointOnLine(turf.polygonToLine(turf.polygon(it.geometrie.coordinates)), turf.point(buur), M).geometry.coordinates; } catch { /* terugval */ }
  }
  return middelpunt(it.geometrie);
}

// Een kabel met zijn uiteinden op de juiste punten. zoek(id) geeft { item, el, s } of null (ook voor 'va:'-bronnen).
// Geeft de nieuwe geometrie, of null als er niets verandert.
export function kabelOpPunten(kabel, zoek) {
  const g = kabel?.geometrie; const sk = kabel?.velden?.stroom;
  if (g?.type !== 'LineString' || g.coordinates.length < 2 || sk?.rol !== 'kabel') return null;
  const c = g.coordinates.map((p) => [...p]);
  let veranderd = false;
  for (const [veld, idx, buurIdx] of [['van', 0, 1], ['naar', c.length - 1, c.length - 2]]) {
    const id = sk[veld] ? String(sk[veld]).split('#')[0] : null;
    const d = id ? zoek(id) : null;
    if (!d) continue;
    // Bij een kabel van twee punten is de buur het andere uiteinde: neem dan het midden van de overkant.
    const buur = c.length > 2 ? c[buurIdx] : (() => { const o = zoek(String(sk[veld === 'van' ? 'naar' : 'van'] || '').split('#')[0]); return o?.item?.geometrie ? middelpunt(o.item.geometrie) : c[buurIdx]; })();
    const p = kabelEinde(d.item, d.el, d.s, kabel, veld, buur);
    if (p && (Math.abs(p[0] - c[idx][0]) > 1e-8 || Math.abs(p[1] - c[idx][1]) > 1e-8)) { c[idx] = p; veranderd = true; }
  }
  return veranderd ? { type: 'LineString', coordinates: c } : null;
}
