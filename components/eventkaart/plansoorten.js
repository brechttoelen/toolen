// Toevoegen uit het plan: alles in het plan gegroepeerd in soorten die een mens herkent, met wat er al op de kaart staat.
// En: een keuze omzetten in regels van de kaart. Geen React, zodat alles los te testen is.
import { bruikbaar, itemNaam, itemsVanRegel } from './uitplan';
import { brugSoort, sleutels } from './brug';
import { tekstIn } from './instellingen';

// "Afvaleiland 2 × 240 L" en "Afvaleiland 3 × 240 L" zijn voor een kaart hetzelfde: maten en details vallen weg.
export function stamNaam(naam) {
  const kaal = (t) => t.replace(/\([^)]*\)/g, ' ').replace(/(^|\s)\d[\d.,]*(\s*[×x]\s*\d[\d.,]*)*\s*(mm|cm|m³|m|ft|L|l|kVA|kWh|kW|A|")?(?=[\s,]|$)/g, ' ').split(',')[0].replace(/\s+/g, ' ').trim();
  const delen = String(naam || '').split(' · ').map(kaal); const [eerst, tweede] = delen; if (!eerst) return String(naam || '').trim();
  // Een leverancier vooraan ("Bevers · Koelcel"): het tweede deel zegt pas wat het is.
  return !eerst.includes(' ') && !/\d/.test(naam.split(' · ')[0]) && /^\p{Lu}\p{L}{2,}/u.test(tweede || '') ? tweede : eerst;
}
const TECH_CAT = new Set(['Elektriciteit', 'Data en telecom', 'Grondbescherming', 'Truss', 'Verwarming', 'Huismateriaal', 'Meubilair', 'Binnenruimte', 'Licht en geluid', 'TV-compound']);
const TECH_NAAM = /\bIBC\b|vloercassette|zwaarlastvloer|camera|kabel|rijpla/i; const TECH_LAAG = /stroom|kabel|netwerk|\bIT\b|data|rijpla|water(plan|leiding)|riool/i;
export const isTechniek = (el, laag) => { const n = el?.naam || ''; if (/lichtmast|rolstoel/i.test(n)) return false; return el ? TECH_CAT.has(el.categorie) || TECH_NAAM.test(n) : TECH_LAAG.test(laag?.naam || ''); };

// Eén rij per soort. Elementen uit de bibliotheek over alle lagen samen; zelf getekende vormen per laag.
export function soortenLijst(items, lagen, elementen, op, vast = new Set()) {
  const L = new Map(lagen.map((l) => [l.id, l])); const M = new Map();
  for (const it of items) {
    if (!bruikbaar(it) || vast.has(it.id)) continue; const el = it.element_id ? elementen.get?.(it.element_id) || null : null; const laag = L.get(it.laag_id) || null; const naam = el ? stamNaam(el.naam) : laag?.naam?.trim() || 'Zonder laag'; const k = el ? `e:${naam.toLowerCase()}` : `l:${it.laag_id}`;
    const g = M.get(k) || { sleutel: k, naam, items: [], elementen: new Set(), laag: el ? null : it.laag_id, soorten: new Set(), techniek: isTechniek(el, laag) }; g.items.push(it); if (el) g.elementen.add(it.element_id); else g.soorten.add(it.soort); M.set(k, g);
  }
  return [...M.values()].map((g) => ({ ...g, elementen: [...g.elementen], soorten: [...g.soorten], al: g.items.filter((i) => op.has(i.id)).length })).sort((a, b) => a.naam.localeCompare(b.naam, 'nl', { numeric: true }));
}

// Zet een keuze op de kaart. gekozen: de items van deze soort die erop moeten staan. volg: ook wat later in het plan bijkomt.
// maak(naam, bron, items) geeft een nieuwe regel. Geeft de nieuwe regels terug, en wat er veranderde.
// apart: een nieuwe regel maken, ook als er al een van deze soort staat.
export function pasKeuzeToe({ regels, items, op, soort, gekozen, volg, maak, apart = false }) {
  const erbij = soort.items.filter((i) => gekozen.has(i.id) && !op.has(i.id)); const eraf = soort.items.filter((i) => !gekozen.has(i.id) && op.has(i.id)); let uit = regels.slice(); let nieuw = null;
  const dekt = (r) => new Set(itemsVanRegel({ ...r, zonder: [] }, items).map((i) => i.id)); const afId = new Set(eraf.map((i) => i.id));
  // Weglaten: uit de lijst halen, of als uitzondering noteren als de regel een laag of soort volgt.
  if (afId.size) uit = uit.map((r) => { if (!r.aan) return r; if (r.bron.soort === 'items') { const ids = r.bron.ids.filter((x) => !afId.has(x)); return ids.length === r.bron.ids.length ? r : ids.length ? { ...r, bron: { ...r.bron, ids } } : null; } const D = dekt(r); const z = [...afId].filter((x) => D.has(x) && !(r.zonder || []).includes(x)); return z.length ? { ...r, zonder: [...(r.zonder || []), ...z] } : r; }).filter(Boolean);
  let rest = new Set(erbij.map((i) => i.id));
  // Terug: stond het bij een regel als uitzondering, dan komt het daar terug, met dezelfde stijl.
  uit = uit.map((r) => { if (!r.aan || !(r.zonder || []).some((x) => rest.has(x))) return r; const D = dekt(r); const t = new Set(r.zonder.filter((x) => rest.has(x) && D.has(x))); if (!t.size) return r; rest = new Set([...rest].filter((x) => !t.has(x))); nieuw = nieuw || r.id; return { ...r, zonder: r.zonder.filter((x) => !t.has(x)) }; });
  if (rest.size) {
    // Een regel die uit stond en dit allemaal dekt, gaat gewoon weer aan.
    const slaapt = uit.find((r) => { if (r.aan) return false; const D = dekt(r); return [...rest].every((x) => D.has(x)) && [...D].every((x) => soort.items.some((i) => i.id === x)); });
    const bij = apart ? null : bestaandeRegel(uit, items, soort, soort.items.filter((i) => rest.has(i.id)));
    if (bij) { nieuw = bij.id; uit = uit.map((r) => (r.id === bij.id ? { ...r, zonder: (r.zonder || []).filter((x) => !rest.has(x)), bron: { ...r.bron, ids: [...new Set([...r.bron.ids, ...rest])] } } : r)); }
    else if (slaapt) { nieuw = slaapt.id; uit = uit.map((r) => (r.id === slaapt.id ? { ...r, aan: true, zonder: [...dekt(r)].filter((x) => !rest.has(x)) } : r)); }
    else {
      const l = soort.items.filter((i) => rest.has(i.id)); const kanVolgen = volg && !soort.al && (soort.elementen.length > 0 || soort.soorten.length === 1);
      const bron = kanVolgen ? (soort.elementen.length ? { soort: 'soorten', elementen: soort.elementen } : { soort: 'groep', laag: soort.laag, type: soort.soorten[0] }) : { soort: 'items', ids: l.map((i) => i.id) };
      const r = maak(l.length === 1 ? itemNaam(l[0], { naam: soort.naam }) : soort.naam, bron, l); const z = kanVolgen ? soort.items.filter((i) => !gekozen.has(i.id)).map((i) => i.id) : []; uit = [...uit, z.length ? { ...r, zonder: z } : r]; nieuw = r.id;
    }
  }
  return { regels: uit, nieuw, erbij: erbij.length, eraf: eraf.length };
}
// Staat er al een regel met enkel dingen van deze soort? Dan hoort wat je bijzet daar ook bij. De laatste telt.
// Een brugregel krijgt er enkel bruggen van dezelfde soort bij, en een brug gaat enkel bij bruggen.
export function bestaandeRegel(regels, items, soort, nieuw = []) { const ids = new Set(soort.items.map((i) => i.id)); return regels.filter((r) => { if (!r.aan || r.bron.soort !== 'items' || !r.bron.ids.length || nieuw.some((i) => (r.brug || null) !== brugSoort(i))) return false; const L = itemsVanRegel(r, items); return L.length > 0 && L.every((i) => ids.has(i.id)); }).pop() || null; }
// Regels met dezelfde naam en vorm, elk met hun eigen lijst van dingen.
const naamVan = (r) => String(tekstIn(r.naam) || '').trim().toLowerCase(); export const zelfdeRegels = (regels, r) => (r.bron.soort !== 'items' || r.brug || !naamVan(r) ? [] : regels.filter((x) => x.id !== r.id && x.aan === r.aan && x.bron.soort === 'items' && !x.brug && x.vorm === r.vorm && naamVan(x) === naamVan(r)));
// Ze worden één regel, in de stijl van r. Wat je versleepte, blijft staan. Geeft de velden die wijzigen.
export function voegSamen(inst, id) {
  const r = inst.regels.find((x) => x.id === id); const L = r ? zelfdeRegels(inst.regels, r) : []; if (!L.length) return null; const weg = new Set(L.map((x) => x.id)); const over = (x) => x.bron.ids.filter((i) => !(x.zonder || []).includes(i)); const ids = [...new Set([r, ...L].flatMap(over))];
  const n = { ...r, zonder: [], bron: { ...r.bron, ids }, namen: Object.assign({}, ...L.map((x) => x.namen || {}), r.namen || {}) }; const om = (o) => L.reduce((t, x) => sleutels(t, x.id, r.id, new Set(over(x))), o); return { regels: inst.regels.filter((x) => !weg.has(x.id)).map((x) => (x.id === id ? n : x)), schuif: om(inst.schuif), wijs: om(inst.wijs), naamplek: om(inst.naamplek), wijsMeer: om(inst.wijsMeer) };
}
export const zoekPlat = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
