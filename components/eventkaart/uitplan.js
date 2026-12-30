// Wat staat er in het plan dat op een eventkaart kan? Groepeert de items per laag en per soort, en zoekt voor een regel
// van de kaart de items die erbij horen. Een regel op laag of soort volgt het plan: wat je bijzet, komt mee.
import { middelpunt, buig } from '../maps/geo';

// Een krom getrokken stuk bewaart het plan als hoekpunten met een uitbuiging ernaast. Hier worden dat echte punten.
export const metBogen = (items) => items.map((it) => { const g = it.parameters?.bogen ? buig(it.geometrie, it.parameters.bogen) : it.geometrie; return g === it.geometrie ? it : { ...it, geometrie: g }; });

const eersteRing = (g) => (g?.type === 'Polygon' ? g.coordinates[0] : g?.type === 'MultiPolygon' ? g.coordinates[0]?.[0] : null);
export function middenVan(it) { const g = it.geometrie; if (!g) return null; if (g.type === 'Point') return g.coordinates.slice(0, 2); try { if (g.type === 'LineString') { const c = g.coordinates; return c[Math.floor(c.length / 2)].slice(0, 2); } const r = eersteRing(g); if (r) { const p = r.slice(0, -1); return [p.reduce((s, c) => s + c[0], 0) / p.length, p.reduce((s, c) => s + c[1], 0) / p.length]; } const m = middelpunt(g); return m?.geometry?.coordinates || m; } catch { return null; } }
export const soortNaam = (it, el) => el?.naam || { punt: 'Punten', lijn: 'Lijnen', vlak: 'Vlakken', rechthoek: 'Vlakken', cirkel: 'Cirkels', tekst: 'Teksten' }[it.soort] || it.soort || 'Overig';
export const itemNaam = (it, el) => String(it.naam || '').trim() || soortNaam(it, el);
export const bruikbaar = (it) => !!it.geometrie && !it.velden?.binnen && !it.verborgen;

export function keuzeUitPlan(items, lagen, elementen) {
  const perLaag = new Map();
  for (const it of items) { if (!bruikbaar(it)) continue; const el = elementen.get?.(it.element_id) || null; const l = perLaag.get(it.laag_id) || new Map(); perLaag.set(it.laag_id, l); const k = it.element_id || `s:${it.soort}`; const g = l.get(k) || { sleutel: k, element: it.element_id || null, soort: it.element_id ? null : it.soort, naam: soortNaam(it, el), items: [] }; g.items.push(it); l.set(k, g); }
  return lagen.filter((l) => perLaag.has(l.id)).map((l) => ({ laag: l, groepen: [...perLaag.get(l.id).values()].sort((a, b) => b.items.length - a.items.length) })).sort((a, b) => a.laag.naam.localeCompare(b.laag.naam, 'nl', { numeric: true }));
}
// Dezelfde soort over alle lagen heen, bijvoorbeeld elk dranghek in het hele plan.
export function soortenUitPlan(items, elementen) { const M = new Map(); for (const it of items) { if (!bruikbaar(it) || !it.element_id) continue; const g = M.get(it.element_id) || { element: it.element_id, naam: soortNaam(it, elementen.get?.(it.element_id)), items: [] }; g.items.push(it); M.set(it.element_id, g); } return [...M.values()].sort((a, b) => a.naam.localeCompare(b.naam, 'nl', { numeric: true })); }
export function itemsVanRegel(regel, items) {
  const b = regel.bron || {}; const zonder = new Set(regel.zonder || []); const ids = b.soort === 'items' ? new Set(b.ids || []) : null;
  return items.filter((it) => bruikbaar(it) && !zonder.has(it.id) && (b.soort === 'items' ? ids.has(it.id) : b.soort === 'soorten' ? (b.elementen || []).includes(it.element_id) : b.soort === 'laag' ? it.laag_id === b.laag : b.soort === 'groep' ? (b.laag == null || it.laag_id === b.laag) && (b.element ? it.element_id === b.element : it.soort === b.type && !it.element_id) : false));
}
// Voorstel voor vorm en icoon op basis van de naam, zodat een nieuwe regel meteen klopt.
const VOORSTEL = [[/toilet|wc\b|urinoir|sanitair/i, 'toilet', 'flcs-31'], [/ehbo|eerste hulp|first aid/i, 'ehbo', 'flcs-17'], [/ambulance|ziekenwagen/i, 'ambulance', 'flcs-21'], [/scherm|led|lcd/i, 'scherm', 'flcs-scherm'], [/inkom|ingang|entrance/i, 'ingang', 'flcs-42'], [/uitgang|exit/i, 'uitgang', 'flcs-44'], [/podium|stage/i, 'podium', 'flcs-23'], [/vip|hospitality/i, 'vip', 'flcs-vip'], [/brug|bridge/i, 'brug', 'flcs-55'], [/fiets/i, 'fiets', 'flcs-26'], [/parking/i, 'parking', 'flcs-1'], [/shuttle|bus/i, 'bus', 'flcs-46'], [/drank|bar\b|tapwagen/i, 'drank', 'flcs-75'], [/frituur|hamburger|food|eten|pizza|catering/i, 'eten', 'flcs-15'], [/koffie|wafel/i, 'koffie', 'flcs-75'], [/afval|container.*l$|rolcontainer/i, 'afval', 'flcs-16'], [/pers|media|press/i, 'pers', 'flcs-19'], [/tent|dome|barn|fanzone/i, 'tent', 'flcs-51'], [/water|tappunt/i, 'water', 'basis-water'], [/kassa|ticket/i, 'ticket', 'flcs-58'], [/start/i, 'start', 'flcs-4'], [/finish|aankomst/i, 'finish', 'flcs-6'], [/pit|materiaalpost/i, 'werkplaats', 'flcs-49'], [/rolstoel|andersvaliden/i, 'rolstoel', 'flcs-47']];
export function icoonVoorstel(naam, iconen) { const v = VOORSTEL.find(([re]) => re.test(naam)); if (!v) return null; return [v[2], `basis-${v[1]}`].find((k) => iconen.has(k)) || null; }

// Voorstel voor de tekenstijl van een lijn. Hekwerk kent twee stijlen: Heras, en alle andere hekken.
const LIJNVOORSTEL = [[/heras|bouwhek/i, { lijnStijl: 'palen', lijnKleur: '#5b6675', lijnDikte: 0.45 }], [/hek|nadar|afzetpaal|net\b/i, { lijnStijl: 'blokjes', lijnKleur: '#211e2e', lijnDikte: 0.7 }], [/vlonder|plank/i, { lijnStijl: 'planken', lijnKleur: '#dcb27c', lijnDikte: 1.6 }], [/shuttle|bus/i, { lijnStijl: 'pijlen', lijnKleur: '#28adee', lijnDikte: 1.4 }], [/fiets/i, { lijnStijl: 'pijlen', lijnKleur: '#2f9e50', lijnDikte: 1.2 }], [/kabelgoot/i, { lijnStijl: 'streep', lijnKleur: '#5b6675', lijnDikte: 0.5 }], [/rijpla/i, { lijnStijl: 'vol', lijnKleur: '#b9c2d0', lijnDikte: 1.2 }]];
export const lijnVoorstel = (naam) => LIJNVOORSTEL.find(([re]) => re.test(naam))?.[1] || {};
export const punten = (g) => { const u = []; const l = (c) => (typeof c[0] === 'number' ? u.push(c.slice(0, 2)) : c.forEach(l)); l(g.coordinates); return u; };
