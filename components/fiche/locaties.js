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
// Alle plekken van een taak: haar locatie en de extra locaties (taken.locaties). Zonder gekozen locatie: wat
// plekVanTaak afleidt uit een gekoppeld item of uit de tekst.
export function plekkenVanTaak(t, idx, koppelingen = []) {
  const keys = [...new Set([t.locatie, ...(Array.isArray(t.locaties) ? t.locaties : [])].filter(Boolean))];
  const uit = keys.map((k) => idx.opKey.get(k)).filter(Boolean);
  if (uit.length) return uit;
  const p = plekVanTaak(t, idx, koppelingen); return p ? [p] : [];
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

// ---- Beschikbaarheid: taken van soort "Beschikbaarheid" ("Start beschikbaarheid Bibliotheek", "Einde …") ----
// Gegroepeerd per wat ze beschrijven: het hele gebouw, of een deel ("Stroombank + Ravelingen + Testerep").
const BESCH = /^\s*(start|begin|einde?|eind)\s+(?:van\s+de\s+)?beschikbaarheid\s*(?:van\s+)?(?:zone\s+)?(.*)$/i;
export const isBeschikbaarheid = (t) => /beschikbaar/i.test(`${t?.soort || ''} ${t?.titel || ''}`);
export function beschikbaarheidVan(loc, items) {
  // items: [{ t, c: {anker, dag}, van, tot, plek }] van deze locatie (en haar ruimtes)
  const groepen = new Map();
  for (const x of items) {
    if (!isBeschikbaarheid(x.t)) continue;
    const m = String(x.t.titel || '').match(BESCH);
    const soort = m ? (/^(start|begin)/i.test(m[1]) ? 'start' : 'eind') : (/einde?|eind|tot/i.test(x.t.titel || '') ? 'eind' : 'start');
    let wat = (m?.[2] || '').trim();
    if (x.plek?.ruimte) wat = x.plek.ruimte.naam;
    const n = norm(wat); const ln = norm(loc.naam);
    const heel = !wat || ln.includes(n) || n.includes(ln);
    const k = heel ? '' : n;
    if (!groepen.has(k)) groepen.set(k, { wat: heel ? '' : wat, start: null, eind: null });
    const g = groepen.get(k);
    const moment = { c: x.c, uur: soort === 'start' ? x.van || x.tot : x.tot || x.van, t: x.t };
    if (soort === 'start' && !g.start) g.start = moment; else if (soort === 'eind' && !g.eind) g.eind = moment;
  }
  return [...groepen.values()].sort((a, b) => (a.wat ? 1 : 0) - (b.wat ? 1 : 0));
}

// "09:00" → "09", "08:30" → "08:30"
export const uurMini = (u) => (!u ? '' : u.endsWith(':00') ? u.slice(0, 2) : u);
export const spanTekst = (o) => (!o ? '' : o.van || o.tot ? `${uurMini(o.van) || '?'}–${uurMini(o.tot) || '?'}` : 'Open');
// Eén span per dag uit meerdere (gebouw en ruimtes): vroegste opening tot laatste sluiting.
export function samenOpen(lijst) {
  const l = lijst.filter(Boolean); if (!l.length) return null;
  const v = l.map((o) => o.van).filter(Boolean).sort(); const t = l.map((o) => o.tot).filter(Boolean).sort();
  return { van: v[0] || '', tot: t[t.length - 1] || '' };
}
// Dagen met dezelfde uren samen: [{ dagen: 'do–vr', uren: '09–18' }]. dagen: [{ kort, o }] in volgorde.
export function groepeerUren(dagen) {
  const uit = [];
  for (let i = 0; i < dagen.length;) {
    let j = i; const s = spanTekst(dagen[i].o);
    while (j + 1 < dagen.length && spanTekst(dagen[j + 1].o) === s) j++;
    if (s) uit.push({ dagen: i === j ? dagen[i].kort : `${dagen[i].kort}–${dagen[j].kort}`, uren: s });
    i = j + 1;
  }
  return uit;
}
// Leest "10-19", "10:00 – 19:00", "08u30-12" → { van, tot } (HH:MM) of null.
export function leesSpan(s, leesUur) {
  const t = String(s || '').trim(); if (!t) return { van: '', tot: '' };
  const [a, b] = t.split(/\s*[-–—]\s*|\s+tot\s+/);
  const van = leesUur(a); const tot = b ? leesUur(b) : null;
  if (!van || (b && !tot)) return null;
  return { van: String(van).slice(0, 5), tot: tot ? String(tot).slice(0, 5) : '' };
}
// Voorstellen: plaatsen bij Waar die (nog) geen locatie zijn. "Koningin Astridlaan · aan de bruggen" → "Koningin Astridlaan".
export function voorstellen(taken, idx, koppelingen, genegeerd = []) {
  const weg = new Set(genegeerd.map(norm));
  const m = new Map();
  for (const t of taken || []) {
    if (t.voorbereiding || t.openingsuren || !t.waar_tekst || plekVanTaak(t, idx, koppelingen)) continue;
    const naam = String(t.waar_tekst).split(/\s+[·–—]\s+/)[0].trim(); if (!naam) continue;
    const k = norm(naam); if (weg.has(k) || idx.opNaam.has(k)) continue;
    if (!m.has(k)) m.set(k, { naam, taken: [] });
    m.get(k).taken.push(t);
  }
  return [...m.values()].sort((a, b) => b.taken.length - a.taken.length || a.naam.localeCompare(b.naam, 'nl'));
}
