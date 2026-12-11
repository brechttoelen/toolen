// Leverpunten: de plek waar een leverancier materiaal lost, met de elementen die daar geleverd worden.
// Bewaard per plan: plan.instellingen.leverpunten = [{ id, nr, punt: [lng, lat], naam, leverancier, dag, uur,
// ophaal_dag, ophaal_uur, bestemming (waar het komt te staan), uitzetten, contact, tel, opmerking, foto (pad in de
// bucket), items: [id van een item], extra: [{ id, naam, aantal }] voor wat meegeleverd wordt maar niet op het plan staat }].
// Een item hoort bij hoogstens één leverpunt. De nummers (L1, L2…) blijven staan als er een punt verdwijnt, zodat een
// leverplan dat al verstuurd is blijft kloppen.
import { maten, herkomstVan } from './stijl';
import { middelpunt } from './geo';

export const LEVER_KLEUR = '#B45309';
// Een leverpunt is een plek; op één plek kunnen meerdere leveringen komen (ander moment, andere leverancier).
// Elke rij in de lijst is één levering. Rijen van dezelfde plek delen plek (id van de plek), nr, punt en de gegevens
// van de plek (naam, contact, tel, uitzetten, foto). De opmerking hoort bij de levering zelf (en per regel:
// extra[].opmerking, regel_opm[sleutel] voor wat van de kaart komt). Een rij zonder plek is haar eigen plek.
export const leverLijst = (plan) => (Array.isArray(plan?.instellingen?.leverpunten) ? plan.instellingen.leverpunten.filter((l) => l && l.id && Array.isArray(l.punt)).map((l) => (l.plek ? l : { ...l, plek: l.id })) : []);
export const PLEK_VELDEN = ['punt', 'naam', 'uitzetten', 'contact', 'tel', 'foto', 'nr'];
export const plekVan = (l) => l?.plek || l?.id;
// De plekken met hun leveringen: [{ id, nr, punt, naam, …, leveringen: [rij, …] }], op nummer.
export function plekkenVan(lijst) {
  const m = new Map();
  for (const l of lijst) { const k = plekVan(l); if (!m.has(k)) m.set(k, { id: k, nr: l.nr, punt: l.punt, naam: l.naam || '', uitzetten: l.uitzetten || '', contact: l.contact || '', tel: l.tel || '', opmerking: l.opmerking || '', foto: l.foto || '', leveringen: [] }); m.get(k).leveringen.push(l); }
  const dagVolg = (a, b) => String(a.dag || '9999').localeCompare(String(b.dag || '9999')) || String(a.uur || '').localeCompare(String(b.uur || ''));
  return [...m.values()].map((p) => ({ ...p, leveringen: [...p.leveringen].sort(dagVolg) })).sort((a, b) => (a.nr || 0) - (b.nr || 0));
}
export const leveringenOp = (lijst, l) => lijst.filter((x) => plekVan(x) === plekVan(l));
const afstandM = (a, b) => { const dy = (a[1] - b[1]) * 111320; const dx = (a[0] - b[0]) * 111320 * Math.cos((a[1] * Math.PI) / 180); return Math.hypot(dx, dy); };
// Leveringen die op dezelfde plek liggen (zelfde omschrijving, binnen 30 m) worden één plek: het laagste nummer blijft,
// de gegevens van de plek komen van de eerste rij die ze heeft. Geeft dezelfde lijst terug als er niets te doen is.
export function voegPlekkenSamen(lijst) {
  const norm = (t) => String(t || '').trim().toLowerCase();
  const groepen = [];
  for (const p of plekkenVan(lijst)) {
    const g = norm(p.naam) ? groepen.find((q) => norm(q[0].naam) === norm(p.naam) && afstandM(q[0].punt, p.punt) <= 30) : null;
    if (g) g.push(p); else groepen.push([p]);
  }
  let anders = false; const doel = new Map();
  for (const g of groepen) {
    const eerste = g[0]; const veld = (k) => g.map((p) => p[k]).find((x) => x) || '';
    const plek = { plek: eerste.id, nr: eerste.nr, punt: eerste.punt, naam: eerste.naam, uitzetten: veld('uitzetten'), contact: veld('contact'), tel: veld('tel'), foto: veld('foto') };
    for (const p of g) for (const l of p.leveringen) doel.set(l.id, plek);
  }
  const uit = lijst.map((l) => { const d = doel.get(l.id); if (!d) return l; const zelfde = l.plek === d.plek && PLEK_VELDEN.every((k) => JSON.stringify(l[k] ?? '') === JSON.stringify(d[k] ?? '')); if (zelfde) return l; anders = true; return { ...l, ...d }; });
  return anders ? uit : lijst;
}
export const leverLabel = (lp) => `L${lp?.nr ?? ''}`;
// Leveren op de plek zelf (rijplaten, een tent): geen afzetpunt, ze leggen het waar het getekend staat. Zo'n levering
// is een rit van één leverancier op één moment, met één of meer plekken (de items).
export const OP_PLEK = 'Leveren en plaatsen op deze plek';
export const isOpPlek = (lp) => !!lp && (lp.opPlek === true || lp.bestemming === OP_PLEK);
export const leverTitel = (lp) => (isOpPlek(lp) ? `Levering ${String(lp.leverancier || '').trim()}`.trim() : `Leverpunt ${lp?.nr ?? ''}`.trim());
const klein = (t) => String(t || '').trim().toLowerCase();
// De ritten op de plek van een leverancier, vroegste eerst.
export const rittenOpPlek = (lijst, leverancier) => lijst.filter((l) => isOpPlek(l) && klein(l.leverancier) === klein(leverancier))
  .sort((a, b) => String(a.dag || '9').localeCompare(String(b.dag || '9')) || String(a.uur || '').localeCompare(String(b.uur || '')));
// Ritten op de plek die op hetzelfde moment rijden (zelfde leverancier, dag en uur van levering en ophaling): die horen samen.
const ritSleutel = (l) => JSON.stringify([klein(l.leverancier), l.dag || '', l.uur || '', l.ophaal_dag || '', l.ophaal_uur || '']);
export function samenTeVoegen(lijst) {
  const g = new Map();
  for (const l of lijst) { if (!isOpPlek(l) || !klein(l.leverancier) || (!l.dag && !l.ophaal_dag)) continue; const k = ritSleutel(l); g.set(k, [...(g.get(k) || []), l]); }
  return [...g.values()].filter((x) => x.length > 1);
}
// Voeg ritten samen tot de eerste: alle plekken (items) en losse regels komen erin, de andere verdwijnen.
// weg = de verdwenen ritten, zodat hun regels in de planning mee samengevoegd kunnen worden.
export function voegRittenSamen(lijst, ids, middenVan = null) {
  const groep = lijst.filter((l) => ids.includes(l.id)); if (groep.length < 2) return { lijst, doel: groep[0] || null, weg: [] };
  const [doel, ...rest] = groep; const weg = new Set(rest.map((l) => l.id));
  const items = [...new Set(groep.flatMap((l) => l.items || []))];
  const extra = groep.flatMap((l) => (Array.isArray(l.extra) ? l.extra : []));
  const punt = (middenVan && middenVan(items)) || doel.punt;
  const nieuw = { ...doel, opPlek: true, items, extra, punt };
  // Had de eerste nog geen regel in de planning, dan neemt ze die van een andere over.
  for (const k of ['levering_id', 'ophaling_id']) if (!nieuw[k]) { const w = rest.find((x) => x[k]); if (w) nieuw[k] = w[k]; }
  return { lijst: lijst.filter((l) => !weg.has(l.id)).map((l) => (l.id === doel.id ? nieuw : l)), doel: nieuw, weg: rest };
}
// Losse regels bij een leverpunt: [{ id, naam, aantal, regel_id }] in lp.extra. regel_id is de vrije regel in de bestelling
// van de leverancier (fiche), zodat het meegeleverde ook in zijn bestelling en leverfiche staat.
export const leverExtra = (lp) => (Array.isArray(lp?.extra) ? lp.extra.filter((x) => x && x.id && String(x.naam || '').trim()).map((x) => ({ id: String(x.id), naam: String(x.naam).trim(), aantal: Math.max(1, Math.round(Number(x.aantal) || 1)), ...(x.regel_id ? { regel_id: x.regel_id } : {}), ...(String(x.opmerking || '').trim() ? { opmerking: String(x.opmerking).trim() } : {}) })) : []);
export const leverpuntVan = (lijst, itemId) => lijst.find((l) => (l.items || []).includes(itemId)) || null;
const maat = (n) => (Math.round(Number(n) * 10) / 10).toLocaleString('nl-BE');
const nieuwId = () => (globalThis.crypto?.randomUUID?.() || `lp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);

export function nieuwLeverpunt(lijst, punt, itemIds = [], velden = {}) {
  const nr = lijst.reduce((m, l) => Math.max(m, Number(l.nr) || 0), 0) + 1;
  return { id: nieuwId(), nr, punt: [Number(punt[0]), Number(punt[1])], naam: '', leverancier: '', dag: '', uur: '', ophaal_dag: '', ophaal_uur: '', bestemming: '', uitzetten: '', contact: '', tel: '', opmerking: '', foto: '', ...velden, items: [...new Set(itemIds)] };
}

// Items aan een leverpunt hangen: ze verdwijnen bij elk ander punt.
export function koppel(lijst, lpId, itemIds) {
  const set = new Set(itemIds);
  return lijst.map((l) => (l.id === lpId ? { ...l, items: [...new Set([...(l.items || []), ...itemIds])] } : (l.items || []).some((i) => set.has(i)) ? { ...l, items: l.items.filter((i) => !set.has(i)) } : l));
}
export function ontkoppel(lijst, itemIds) {
  const set = new Set(itemIds);
  return lijst.map((l) => ((l.items || []).some((i) => set.has(i)) ? { ...l, items: l.items.filter((i) => !set.has(i)) } : l));
}
// Een levering wijzigen. Wat bij de plek hoort (omschrijving, contact, foto, plaats op de kaart) geldt meteen voor
// alle leveringen op die plek.
export function wijzigLeverpunt(lijst, id, patch) {
  const doel = lijst.find((l) => l.id === id); if (!doel) return lijst;
  const vanPlek = Object.fromEntries(Object.entries(patch).filter(([k]) => PLEK_VELDEN.includes(k)));
  const heeftPlek = Object.keys(vanPlek).length > 0; const k = plekVan(doel);
  return lijst.map((l) => (l.id === id ? { ...l, ...patch } : heeftPlek && plekVan(l) === k ? { ...l, ...vanPlek } : l));
}
// Een nieuwe levering op de plek van een bestaande: zelfde plek, nummer en gegevens van de plek, eigen moment en inhoud.
export function nieuweLevering(lijst, bron, itemIds = [], velden = {}) {
  const lp = { ...nieuwLeverpunt(lijst, bron.punt, itemIds, { naam: bron.naam || '', leverancier: bron.leverancier || '', uitzetten: bron.uitzetten || '', contact: bron.contact || '', tel: bron.tel || '', foto: bron.foto || '', ...velden }), nr: bron.nr, plek: plekVan(bron) };
  return { lijst: [...ontkoppel(lijst, itemIds), lp], lp };
}

// Een nieuw punt toevoegen (met de items) en de bijgewerkte lijst teruggeven.
export function maakLeverpunt(lijst, punt, itemIds = [], velden = {}) {
  const lp = nieuwLeverpunt(lijst, punt, itemIds, velden);
  return { lijst: [...ontkoppel(lijst, itemIds), lp], lp };
}

// Wat op een leverpunt geleverd wordt: per soort element het aantal stuks, en op welke laag het komt te staan.
export function leverInhoud(lp, itemsMap, elementenMap = new Map(), lagenMap = new Map()) {
  const rijen = new Map();
  for (const id of lp?.items || []) {
    const it = itemsMap.get(id); if (!it || it.verborgen) continue;
    const el = it.element_id ? elementenMap.get(it.element_id) : null;
    // Varianten van hetzelfde materiaal (eigenschappen.telt_als) tellen samen op één regel.
    const samen = String(el?.eigenschappen?.telt_als || '').trim();
    let naam = samen || el?.naam || it.naam || 'Vorm';
    let m = {}; try { m = maten(it, el); } catch { /* vorm zonder maten */ }
    const lijn = it.geometrie?.type === 'LineString';
    // Een tent per travee is één tent met haar volledige maat (6 × 15 m), niet een aantal traveeën.
    const tent = !lijn && /tent/i.test(`${el?.categorie || ''} ${el?.naam || ''}`) && /travee/i.test(el?.naam || '') && m.breedte > 0 && m.diepte > 0;
    if (tent) naam = `${el.naam.replace(/\s*\(per travee[^)]*\)/i, '').replace(/\s+\d+(?:[.,]\d+)?\s*m\s+breed/i, '').trim()} ${maat(Math.min(m.breedte, m.diepte))} × ${maat(Math.max(m.breedte, m.diepte))} m`;
    const stuks = tent ? 1 : m.stuks != null ? m.stuks : (lijn && !el ? 0 : 1);
    const sl = samen ? `als:${samen.toLowerCase()}` : el ? `el:${el.id}${tent ? `:${naam}` : ''}` : `vrij:${naam}`;
    const r = rijen.get(sl) || { sleutel: sl, naam, aantal: 0, meter: 0, ids: [], lagen: new Set() };
    r.aantal += stuks; if (lijn && m.lengte) r.meter += m.lengte; r.ids.push(id);
    const laag = lagenMap.get(it.laag_id)?.naam; if (laag) r.lagen.add(laag);
    rijen.set(sl, r);
  }
  // Wat meegeleverd wordt zonder dat het op het plan staat (bv. 4 verstralers in de tent): achteraan.
  const los = leverExtra(lp).map((x) => ({ sleutel: `los:${x.id}`, naam: x.naam, aantal: x.aantal, meter: 0, ids: [], lagen: [], extra: 'meegeleverd', los: x.id, opmerking: x.opmerking || '' }));
  const opm = lp?.regel_opm && typeof lp.regel_opm === 'object' ? lp.regel_opm : {};
  return [...[...rijen.values()].map((r) => ({ ...r, extra: '', lagen: [...r.lagen], opmerking: String(opm[r.sleutel] || '') })).sort((a, b) => a.naam.localeCompare(b.naam, 'nl')), ...los];
}
export const inhoudTekst = (rijen) => rijen.map((r) => `${r.aantal || (r.meter ? `${Math.round(r.meter)} m` : 1)} ${r.naam}`).join(', ');

// De leverancier die het meest voorkomt bij deze items: het voorstel voor een nieuw leverpunt.
export function leverancierVoorstel(itemIds, itemsMap, elementenMap = new Map(), std = null) {
  const tel = new Map();
  for (const id of itemIds) { const it = itemsMap.get(id); if (!it) continue; const h = herkomstVan(it, it.element_id ? elementenMap.get(it.element_id) : null, std); if (h) tel.set(h, (tel.get(h) || 0) + 1); }
  return [...tel.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
}

export const zonderLev = 'Zonder leverancier';
export function perLeverancier(lijst) {
  const m = new Map();
  for (const l of [...lijst].sort((a, b) => (a.nr || 0) - (b.nr || 0))) { const k = String(l.leverancier || '').trim() || zonderLev; if (!m.has(k)) m.set(k, []); m.get(k).push(l); }
  return [...m.entries()].map(([naam, punten]) => ({ naam, punten })).sort((a, b) => (a.naam === zonderLev) - (b.naam === zonderLev) || a.naam.localeCompare(b.naam, 'nl'));
}
export function leverSamenvatting(lijst) {
  const n = new Set(lijst.map(plekVan)).size; const lev = new Set(lijst.map((l) => String(l.leverancier || '').trim()).filter(Boolean)).size;
  return `${n} ${n === 1 ? 'punt' : 'punten'}${lev ? ` · ${lev} ${lev === 1 ? 'leverancier' : 'leveranciers'}` : ''}`;
}

const DAG = new Intl.DateTimeFormat('nl-BE', { weekday: 'short', day: 'numeric', month: 'short' });
const dagKort = (dag) => { const x = new Date(`${dag}T12:00:00`); return Number.isNaN(x.getTime()) ? String(dag) : DAG.format(x).replace(/\./g, ''); };
// "Ma 18 jan, 08:00–10:00", of met een vrije periode "Ma 18 jan t/m wo 20 jan, 08:00–10:00".
function moment(dag, uur, uurTot = '', dagTot = '') {
  let d = '';
  if (dag) { d = dagKort(dag); d = d.charAt(0).toUpperCase() + d.slice(1); if (dagTot && dagTot > dag) d += ` t/m ${dagKort(dagTot)}`; }
  const u = uur ? (uurTot ? `${uur}–${uurTot}` : uur) : uurTot ? `tot ${uurTot}` : '';
  return [d, u].filter(Boolean).join(', ');
}
export const wanneerTekst = (lp) => moment(lp?.dag, lp?.uur, lp?.uur_tot, lp?.dag_tot);
export const ophaalTekst = (lp) => moment(lp?.ophaal_dag, lp?.ophaal_uur, lp?.ophaal_uur_tot, lp?.ophaal_dag_tot);

// Voor de kaart: de punten, en voor de getoonde punten een lijn naar elk element en een rand rond elk element.
// toon: Set van id's die zichtbaar zijn (null = alle); gekozen: id van het gekozen punt (lijnen enkel daar, of bij 'lijnen').
export function leverGeojson(lijst, itemsMap, { toon = null, gekozen = null, lijnenVoor = null } = {}) {
  const punten = []; const lijnen = []; const randen = [];
  const gekozenPlek = gekozen ? plekVan(lijst.find((l) => l.id === gekozen)) : null;
  const getoond = new Set(lijst.filter((l) => !toon || toon.has(l.id)).map(plekVan));
  const gehad = new Set();
  for (const l of lijst) {
    const k = plekVan(l);
    if (!getoond.has(k)) continue;
    if (!gehad.has(k)) { gehad.add(k); const n = lijst.filter((x) => plekVan(x) === k).length; punten.push({ type: 'Feature', properties: { id: l.id, label: leverLabel(l), naam: [leverTitel(l), n > 1 ? `${n} leveringen` : l.leverancier].filter(Boolean).join(' · '), gekozen: k === gekozenPlek ? 1 : 0 }, geometry: { type: 'Point', coordinates: l.punt } }); }
    if (k !== gekozenPlek && !(lijnenVoor && lijnenVoor.has(l.id))) continue;
    for (const id of l.items || []) {
      const it = itemsMap.get(id); if (!it?.geometrie || it.verborgen) continue;
      let c = null; try { c = middelpunt(it.geometrie); } catch { /* */ }
      if (c) lijnen.push({ type: 'Feature', properties: { id: l.id }, geometry: { type: 'LineString', coordinates: [l.punt, c] } });
      randen.push({ type: 'Feature', properties: { id: l.id, item: id }, geometry: it.geometrie });
    }
  }
  const fc = (features) => ({ type: 'FeatureCollection', features });
  return { punten: fc(punten), lijnen: fc(lijnen), randen: fc(randen) };
}

// Kader rond een leverpunt en zijn elementen: [w, z, o, n].
export function leverKader(lp, itemsMap) {
  let k = [lp.punt[0], lp.punt[1], lp.punt[0], lp.punt[1]];
  const neem = (c) => { if (typeof c[0] === 'number') { k = [Math.min(k[0], c[0]), Math.min(k[1], c[1]), Math.max(k[2], c[0]), Math.max(k[3], c[1])]; } else c.forEach(neem); };
  for (const id of lp.items || []) { const g = itemsMap.get(id)?.geometrie; if (g?.coordinates) neem(g.coordinates); }
  return k;
}

export const routeUrl = (lp) => `https://www.google.com/maps/dir/?api=1&destination=${lp.punt[1].toFixed(6)},${lp.punt[0].toFixed(6)}`;
export const streetViewUrl = (lp) => `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lp.punt[1].toFixed(6)},${lp.punt[0].toFixed(6)}`;

// Google Maps op de exacte plek van het leverpunt (punt = [lengte, breedte]).
export const mapsUrl = (punt) => (Array.isArray(punt) && Number.isFinite(punt[0]) && Number.isFinite(punt[1]) ? `https://www.google.com/maps/search/?api=1&query=${punt[1].toFixed(6)},${punt[0].toFixed(6)}` : null);
