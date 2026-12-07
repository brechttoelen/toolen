// Locaties van een site: gebouwen, zalen, centra (accreditatie, media). Een locatie kan bestaan zonder kaart of
// binnenplan; die komen later. Bewaard in plan.instellingen.locaties:
//   [{ id, naam, soort, adres, contact, technieker, opmerking, status: 'tbc'|undefined, item_id,
//      ruimtes: [{ id, naam, functie, item_id }] }]
// Ruimtes komen ook uit het binnenplan van het gekoppelde item (items met velden.ruimte en velden.binnen.host).
// Een ingetypte ruimte met item_id is aan een ruimte van het binnenplan gekoppeld en telt maar één keer.
//
// Openingsuren zijn een programmapunt in de planning (taken.openingsuren, taken.locatie = sleutel), met een
// taak_dag per open dag (uur_van, uur_tot). Zo pas je ze aan in de fiche of in de planning en is het dezelfde rij.
// Sleutels: 'loc:<locatie-id>' en 'ruimte:<ruimte-id>' (ruimte-id = eigen id, of het item van het binnenplan).
import { sleutel, canoniek, datumVan, isoDag } from './dagen';

export const locSleutel = (l) => `loc:${l.id}`;
export const ruimteSleutel = (r) => `ruimte:${r.id}`;
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[–—-]/g, '-').replace(/\s+/g, ' ').trim();

export function lijstVan(plan) { const l = plan?.instellingen?.locaties; return Array.isArray(l) ? l : []; }

// Functie(s) van een ruimte uit het binnenplan, eventueel op één datum (JJJJ-MM-DD).
export function planFuncties(item, iso = null) {
  const l = Array.isArray(item?.velden?.functies) ? item.velden.functies.filter((x) => x?.naam) : [];
  return (iso ? l.filter((x) => (!x.van || x.van <= iso) && (!x.tot || x.tot >= iso)) : l).map((x) => x.naam);
}

// Alle locaties met hun ruimtes, klaar om te tonen.
export function locaties(plan, items) {
  const im = new Map((items || []).map((i) => [i.id, i]));
  return lijstVan(plan).map((l) => {
    const it = l.item_id ? im.get(l.item_id) || null : null;
    const bron = it?.velden?.binnenplan ? 'plan' : it ? 'kaart' : 'los';
    const eigen = (Array.isArray(l.ruimtes) ? l.ruimtes : []).map((r) => {
      const ri = r.item_id ? im.get(r.item_id) || null : null;
      return { ...r, key: ruimteSleutel(r), item: ri, bron: ri ? 'plan' : 'los', naam: r.naam || ri?.naam || 'Ruimte' };
    });
    const gekoppeld = new Set(eigen.map((r) => r.item_id).filter(Boolean));
    const uitPlan = it?.velden?.binnenplan
      ? (items || []).filter((r) => r.velden?.ruimte && r.velden?.binnen?.host === it.id && r.naam && !gekoppeld.has(r.id))
        .map((r) => ({ id: r.id, key: `ruimte:${r.id}`, naam: r.naam, functie: '', item_id: r.id, item: r, bron: 'plan', vanPlan: true }))
      : [];
    const ruimtes = [...eigen, ...uitPlan].sort((a, b) => a.naam.localeCompare(b.naam, 'nl', { numeric: true }));
    return { ...l, key: locSleutel(l), naam: l.naam || it?.naam || 'Locatie', item: it, bron, ruimtes };
  });
}

// Functie van een ruimte op een datum: wat je in de fiche typte, anders wat het binnenplan zegt.
export function functieVan(r, iso = null) { return r.functie || planFuncties(r.item, iso).join(' / '); }

// Welke plek (locatie of ruimte) hoort bij een taak. Een gekozen sleutel wint; anders de koppeling met een item
// op de kaart, anders de tekst van "Waar" (zoals "Thermae Palace – Albert I").
export function plekIndex(locs) {
  const opKey = new Map(); const opItem = new Map(); const opNaam = new Map();
  for (const l of locs) {
    opKey.set(l.key, { loc: l, ruimte: null });
    if (l.item_id) opItem.set(l.item_id, { loc: l, ruimte: null });
    opNaam.set(norm(l.naam), { loc: l, ruimte: null });
    for (const r of l.ruimtes) {
      const p = { loc: l, ruimte: r };
      opKey.set(r.key, p);
      if (r.item_id) opItem.set(r.item_id, p);
      opNaam.set(norm(`${l.naam} - ${r.naam}`), p);
    }
  }
  return { opKey, opItem, opNaam };
}
export function plekVanTaak(t, idx, koppelingen = []) {
  if (t.locatie) return idx.opKey.get(t.locatie) || null;
  for (const k of koppelingen) if (k.taak_id === t.id && k.item_id && idx.opItem.has(k.item_id)) return idx.opItem.get(k.item_id);
  return t.waar_tekst ? idx.opNaam.get(norm(t.waar_tekst)) || null : null;
}
export const plekNaam = (p) => (p ? (p.ruimte ? `${p.loc.naam} – ${p.ruimte.naam}` : p.loc.naam) : '');

// Het programmapunt met de openingsuren van een plek.
export const urenTaak = (taken, key) => (taken || []).find((t) => t.openingsuren && t.locatie === key) || null;
// Uren op één dag: { id, van, tot } of null (dicht).
export function urenOp(plan, taak, dagen, anker, dag) {
  if (!taak) return null;
  const k = sleutel(anker, dag);
  const d = (dagen || []).find((x) => { if (x.taak_id !== taak.id) return false; const c = canoniek(plan, x.anker, x.dag); return sleutel(c.anker, c.dag) === k; });
  return d ? { id: d.id, van: d.uur_van ? String(d.uur_van).slice(0, 5) : '', tot: d.uur_tot ? String(d.uur_tot).slice(0, 5) : '' } : null;
}
// Een taak valt buiten de uren als ze vroeger begint of later eindigt, of de plek die dag dicht is.
export function buitenUren(o, van, tot) {
  if (!o) return true;
  if (van && o.van && van < o.van) return true;
  if (tot && o.tot && tot > o.tot) return true;
  if (van && o.tot && van >= o.tot) return true;
  return false;
}
export const isoVan = (plan, anker, dag) => { const d = datumVan(plan, anker, dag); return d ? isoDag(d) : null; };
