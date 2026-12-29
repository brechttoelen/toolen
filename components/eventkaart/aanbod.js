// Wat krijg je aan een icoon "Eten en drinken"? Afgeleid uit de soorten kramen in het plan ("Bevers · Container 20 ft Frituur /
// hamburger" → Frieten, Hamburgers). Enkel woorden uit deze lijst, of een naam die je zelf invult, gaan online: de naam van
// de leverancier of de maat van een container dus nooit.
import { tekstIn } from './instellingen';

const L = [
  ['friet', /frituur|friet|frites|patat/, { nl: 'Frieten', fr: 'Frites', en: 'Fries', de: 'Pommes' }, 'frituur friet frietjes frites fries chips patat pommes'],
  ['burger', /burger/, { nl: 'Hamburgers', fr: 'Hamburgers', en: 'Burgers', de: 'Burger' }, 'hamburger burger cheeseburger'],
  ['hotdog', /hot ?dog|braadworst|bratwurst/, { nl: 'Hotdogs', fr: 'Hot-dogs', en: 'Hot dogs', de: 'Hotdogs' }, 'hotdog worst saucisse wurst'],
  ['bbq', /\bbbq\b|barbecue/, { nl: 'Barbecue', fr: 'Barbecue', en: 'Barbecue', de: 'Grill' }, 'bbq grill vlees'],
  ['steak', /steak/, { nl: 'Steak', fr: 'Steak', en: 'Steak', de: 'Steak' }, 'steak vlees viande meat fleisch'],
  ['kip', /chicken|\bkip|poulet/, { nl: 'Kip', fr: 'Poulet', en: 'Chicken', de: 'Hähnchen' }, 'kip chicken poulet nuggets'],
  ['pizza', /pizza/, { nl: 'Pizza', fr: 'Pizza', en: 'Pizza', de: 'Pizza' }, 'pizza'],
  ['pasta', /pasta|spaghetti/, { nl: 'Pasta', fr: 'Pâtes', en: 'Pasta', de: 'Pasta' }, 'pasta spaghetti'],
  ['loempia', /loempia|lumpia/, { nl: 'Loempia’s', fr: 'Loempias', en: 'Spring rolls', de: 'Frühlingsrollen' }, 'loempia nem spring roll'],
  ['wok', /\bwok|noedel|noodle|asian|aziatisch/, { nl: 'Wok en noedels', fr: 'Wok et nouilles', en: 'Wok and noodles', de: 'Wok und Nudeln' }, 'wok noedels noodles'],
  ['snack', /snack/, { nl: 'Snacks', fr: 'Snacks', en: 'Snacks', de: 'Snacks' }, 'snack kroket frikandel'],
  ['brood', /broodje|sandwich|bagel/, { nl: 'Broodjes', fr: 'Sandwichs', en: 'Sandwiches', de: 'Belegte Brötchen' }, 'broodje sandwich bagel'],
  ['veggie', /vegg|vegan|vegetar/, { nl: 'Vegetarisch', fr: 'Végétarien', en: 'Vegetarian', de: 'Vegetarisch' }, 'veggie vegan vegetarisch'],
  ['vis', /\bvis\b|oester|garnaal|\bfish/, { nl: 'Vis', fr: 'Poisson', en: 'Fish', de: 'Fisch' }, 'vis fish poisson garnaal oester'],
  ['soep', /soep/, { nl: 'Soep', fr: 'Soupe', en: 'Soup', de: 'Suppe' }, 'soep soup'],
  ['wafel', /wafel|waffle|gaufre/, { nl: 'Wafels', fr: 'Gaufres', en: 'Waffles', de: 'Waffeln' }, 'wafel waffle gaufre zoet dessert'],
  ['pannenkoek', /pannenkoek|crepe|crêpe/, { nl: 'Pannenkoeken', fr: 'Crêpes', en: 'Pancakes', de: 'Pfannkuchen' }, 'pannenkoek crepe pancake zoet dessert'],
  ['smoutebol', /smoutebol|oliebol|beignet|churros/, { nl: 'Smoutebollen', fr: 'Croustillons', en: 'Doughnut balls', de: 'Krapfen' }, 'smoutebollen oliebollen beignet churros zoet dessert'],
  ['ijs', /\bijs(jes|kar|kraam)?\b|ice ?cream|gelato/, { nl: 'IJs', fr: 'Glaces', en: 'Ice cream', de: 'Eis' }, 'ijs ijsje glace ice cream eis zoet dessert'],
  ['koffie', /koffie|coffee|espresso/, { nl: 'Koffie', fr: 'Café', en: 'Coffee', de: 'Kaffee' }, 'koffie coffee cafe thee tea warm'],
  ['gluhwein', /gl[uü]hwein|jenever/, { nl: 'Glühwein', fr: 'Vin chaud', en: 'Mulled wine', de: 'Glühwein' }, 'gluhwein vin chaud'],
  ['wijn', /\bwijn|champagne|\bcava/, { nl: 'Wijn', fr: 'Vin', en: 'Wine', de: 'Wein' }, 'wijn wine vin cava champagne'],
  ['drank', /drank|tapwagen|drinks?\b|\bbar\b|\bbier/, { nl: 'Dranken', fr: 'Boissons', en: 'Drinks', de: 'Getränke' }, 'drank drinken bier beer biere frisdrank water cola bar pint'],
];
const BEKEND = new Map(L.map(([k, , naam, z]) => [k, { naam, zoek: z.split(' ') }])); const VOLG = new Map(L.map(([k], i) => [k, i]));
export const herken = (naam) => { const s = String(naam || '').toLowerCase(); return L.filter(([, re]) => re.test(s)).map(([k]) => k); };
// Gaat deze soort over eten of drinken? Dan staat het aanbod vanzelf aan.
export const isEten = (s) => /\b(eten|drinken|food|drinks?|catering|foodtrucks?|bars?|manger|boire|essen|trinken)\b/i.test(Object.values(typeof s.naam === 'string' ? { nl: s.naam } : s.naam || {}).join(' ')) && !/recycl|afval|crew|personeel/i.test(tekstIn(s.naam));
export const aanbodAan = (si, s) => si.aanbod?.aan ?? isEten(s);
// Eén kraam: de soorten eten en drinken. Een kraam die we niet herkennen, krijgt een eigen sleutel zodat je er zelf een naam aan geeft.
export const soortenVanKraam = (el, eigen) => { const h = herken(el?.naam); return h.length ? h : el?.id && (eigen || el.naam) ? [`el-${el.id}`] : []; };
// Alles in één lijst, voor het paneel: sleutel, naam, aantal kramen, en of het online komt.
export function aanbodLijst(items, elementen, si) {
  const a = si.aanbod || {}; const uit = new Map(); for (const it of items) { const el = elementen?.get?.(it.element_id); for (const k of soortenVanKraam(el, true)) { const x = uit.get(k) || { k, n: 0, bekend: BEKEND.has(k), uitPlan: BEKEND.has(k) ? tekstIn(BEKEND.get(k).naam) : String(el.naam), standaard: BEKEND.get(k)?.naam || null }; x.n += 1; uit.set(k, x); } }
  return [...uit.values()].map((x) => ({ ...x, eigen: a.namen?.[x.k] || null, aan: !(a.uit || []).includes(x.k) && (x.bekend || !!tekstIn(a.namen?.[x.k])) })).sort((p, q) => (VOLG.get(p.k) ?? 99) - (VOLG.get(q.k) ?? 99) || p.uitPlan.localeCompare(q.uitPlan));
}
// Per plek de sleutels die online mogen, in vaste volgorde.
export const aanbodVan = (items, elementen, si) => aanbodLijst(items, elementen, si).filter((x) => x.aan).map((x) => x.k);
export const aanbodNaam = (k, si) => { const e = si.aanbod?.namen?.[k]; return { ...(BEKEND.get(k)?.naam || {}), ...Object.fromEntries(Object.entries(e || {}).filter(([, v]) => String(v || '').trim())) }; };
export const aanbodZoek = (k) => BEKEND.get(k)?.zoek || [];
