// Leverpunten: de plek waar een leverancier materiaal lost, met de elementen die daar geleverd worden.
// Bewaard per plan: plan.instellingen.leverpunten = [{ id, nr, punt: [lng, lat], naam, leverancier, dag, uur,
// ophaal_dag, ophaal_uur, bestemming (waar het komt te staan), uitzetten, contact, tel, opmerking, foto (pad in de
// bucket), items: [id van een item] }].
// Een item hoort bij hoogstens één leverpunt. De nummers (L1, L2…) blijven staan als er een punt verdwijnt, zodat een
// leverplan dat al verstuurd is blijft kloppen.
import { maten, herkomstVan } from './stijl';
import { middelpunt } from './geo';

export const LEVER_KLEUR = '#B45309';
export const leverLijst = (plan) => (Array.isArray(plan?.instellingen?.leverpunten) ? plan.instellingen.leverpunten.filter((l) => l && l.id && Array.isArray(l.punt)) : []);
export const leverLabel = (lp) => `L${lp?.nr ?? ''}`;
export const leverTitel = (lp) => `Leverpunt ${lp?.nr ?? ''}`.trim();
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
export const wijzigLeverpunt = (lijst, id, patch) => lijst.map((l) => (l.id === id ? { ...l, ...patch } : l));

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
    let naam = el?.naam || it.naam || 'Vorm';
    let m = {}; try { m = maten(it, el); } catch { /* vorm zonder maten */ }
    const lijn = it.geometrie?.type === 'LineString';
    // Een tent per travee is één tent met haar volledige maat (6 × 15 m), niet een aantal traveeën.
    const tent = !lijn && /tent/i.test(`${el?.categorie || ''} ${el?.naam || ''}`) && /travee/i.test(el?.naam || '') && m.breedte > 0 && m.diepte > 0;
    if (tent) naam = `${el.naam.replace(/\s*\(per travee[^)]*\)/i, '').replace(/\s+\d+(?:[.,]\d+)?\s*m\s+breed/i, '').trim()} ${maat(Math.min(m.breedte, m.diepte))} × ${maat(Math.max(m.breedte, m.diepte))} m`;
    const stuks = tent ? 1 : m.stuks != null ? m.stuks : (lijn && !el ? 0 : 1);
    const sl = el ? `el:${el.id}${tent ? `:${naam}` : ''}` : `vrij:${naam}`;
    const r = rijen.get(sl) || { sleutel: sl, naam, aantal: 0, meter: 0, ids: [], lagen: new Set() };
    r.aantal += stuks; if (lijn && m.lengte) r.meter += m.lengte; r.ids.push(id);
    const laag = lagenMap.get(it.laag_id)?.naam; if (laag) r.lagen.add(laag);
    rijen.set(sl, r);
  }
  return [...rijen.values()].map((r) => ({ ...r, extra: '', lagen: [...r.lagen] })).sort((a, b) => a.naam.localeCompare(b.naam, 'nl'));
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
  const n = lijst.length; const lev = new Set(lijst.map((l) => String(l.leverancier || '').trim()).filter(Boolean)).size;
  return `${n} ${n === 1 ? 'punt' : 'punten'}${lev ? ` · ${lev} ${lev === 1 ? 'leverancier' : 'leveranciers'}` : ''}`;
}

const DAG = new Intl.DateTimeFormat('nl-BE', { weekday: 'short', day: 'numeric', month: 'short' });
function moment(dag, uur) {
  let d = '';
  if (dag) { const x = new Date(`${dag}T12:00:00`); d = Number.isNaN(x.getTime()) ? String(dag) : DAG.format(x).replace(/\./g, ''); d = d.charAt(0).toUpperCase() + d.slice(1); }
  return [d, uur].filter(Boolean).join(', ');
}
export const wanneerTekst = (lp) => moment(lp?.dag, lp?.uur);
export const ophaalTekst = (lp) => moment(lp?.ophaal_dag, lp?.ophaal_uur);

// Voor de kaart: de punten, en voor de getoonde punten een lijn naar elk element en een rand rond elk element.
// toon: Set van id's die zichtbaar zijn (null = alle); gekozen: id van het gekozen punt (lijnen enkel daar, of bij 'lijnen').
export function leverGeojson(lijst, itemsMap, { toon = null, gekozen = null, lijnenVoor = null } = {}) {
  const punten = []; const lijnen = []; const randen = [];
  for (const l of lijst) {
    if (toon && !toon.has(l.id)) continue;
    punten.push({ type: 'Feature', properties: { id: l.id, label: leverLabel(l), naam: [leverTitel(l), l.leverancier].filter(Boolean).join(' · '), gekozen: l.id === gekozen ? 1 : 0 }, geometry: { type: 'Point', coordinates: l.punt } });
    if (l.id !== gekozen && !(lijnenVoor && lijnenVoor.has(l.id))) continue;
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
