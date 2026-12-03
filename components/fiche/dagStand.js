// Stand op een dag, gedeeld door de kaart (keuze bovenaan) en de Eventdag op de gsm.
//
//  levensVan()  per item wanneer het er komt (levering of plaatsen) en weggaat (weghalen of ophaling)
//  staatOp()    staat een item er op dag nr S?
//  dagInhoud()  wat er op een dag gebeurt, per plaats: taken en leveringen met hun items en aantallen
//
// Dagnummers zijn dagen sinds 1970 (of anker/dag zonder wedstrijddag), zodat ze over het einde-anker heen tellen.
import { datumVan, canoniek, sleutel, dagNaam, uurKort, dagLijst, fase as dagFase } from './dagen';

export const maakDagNr = (plan) => (anker, dag) => {
  const d = datumVan(plan, anker, dag);
  return d ? Math.round(d.getTime() / 864e5) : (anker === 'einde' ? 100000 : 0) + (Number(dag) || 0);
};

const bij = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };

/** Per item { van, tot, bouw: Set, weg: Set, geerfd? } volgens taken (koppelingen) en leveringen. */
export function levensVan(planning, items, dagNr) {
  if (!planning || planning.fout) return null;
  const taakVan = new Map(planning.taken.map((t) => [t.id, t]));
  const dagenVan = new Map();
  for (const x of planning.dagen) bij(dagenVan, x.taak_id, x);
  const perGroep = new Map(); const perLaag = new Map();
  for (const i of items) { if (i.groep_id) bij(perGroep, i.groep_id, i.id); if (i.laag_id) bij(perLaag, i.laag_id, i.id); }
  const m = new Map();
  const zet = (id, weg, nr) => {
    const lv = m.get(id) || { van: null, tot: null, bouw: new Set(), weg: new Set() };
    if (weg) { lv.weg.add(nr); if (lv.tot == null || nr > lv.tot) lv.tot = nr; } else { lv.bouw.add(nr); if (lv.van == null || nr < lv.van) lv.van = nr; }
    m.set(id, lv);
  };
  for (const k of planning.koppelingen) {
    const t = taakVan.get(k.taak_id); if (!t || t.relatie === 'vervolg') continue;
    const ids = k.item_id ? [k.item_id] : k.groep_id ? perGroep.get(k.groep_id) || [] : k.laag_id ? perLaag.get(k.laag_id) || [] : [];
    for (const dg of dagenVan.get(t.id) || []) { const nr = dagNr(dg.anker, dg.dag); for (const id of ids) zet(id, t.relatie === 'afbraak', nr); }
  }
  for (const l of planning.leveringen) {
    if (l.anker == null) continue; const nr = dagNr(l.anker, l.dag);
    for (const id of [...(l.item_ids || []), ...(l.laag_ids || []).flatMap((x) => perLaag.get(x) || [])]) zet(id, l.soort === 'ophaling', nr);
  }
  // Zonder eigen planning: de groep (deuren, onderdelen) of de tent (vloerstukken) volgen.
  for (const i of items) {
    if (m.has(i.id)) continue;
    const host = i.velden?.tentStuk?.tent && m.get(i.velden.tentStuk.tent);
    const maat = host || (i.groep_id && (perGroep.get(i.groep_id) || []).map((x) => m.get(x)).find(Boolean));
    if (maat) m.set(i.id, { ...maat, geerfd: true });
  }
  return m;
}

export function staatOp(lv, S) {
  if (!lv) return true;
  const { van, tot } = lv;
  if (van != null && tot != null && van > tot) return S <= tot || S >= van;
  return !((van != null && S < van) || (tot != null && S > tot));
}

/** Dagen met planning: [{ k, anker, dag, naam, fase, plus, min, datum }]. */
export function dagOpties(planning, plan, levens, dagNr) {
  if (!planning || planning.fout) return [];
  const gebruikt = [...planning.dagen, ...planning.leveringen.filter((l) => l.anker != null)].map((x) => ({ anker: x.anker, dag: x.dag }));
  if (!gebruikt.length) return [];
  return dagLijst(plan, gebruikt).map((x) => {
    const nr = dagNr(x.anker, x.dag); let plus = 0; let min = 0;
    if (levens) for (const [, lv] of levens) { if (lv.geerfd) continue; if (lv.bouw.has(nr)) plus += 1; if (lv.weg.has(nr)) min += 1; }
    return { k: x.k, anker: x.anker, dag: x.dag, naam: dagNaam(plan, x.anker, x.dag), fase: dagFase(plan, x.anker, x.dag), plus, min, datum: x.datum };
  });
}

/** Standaarddag: vandaag als die in de lijst staat, anders de eerstvolgende, anders de laatste. */
export function standaardDag(opties, nu = new Date()) {
  if (!opties.length) return null;
  const vandaag = new Date(nu); vandaag.setHours(12, 0, 0, 0);
  const t = Math.round(vandaag.getTime() / 864e5);
  const nr = (o) => (o.datum ? Math.round(new Date(o.datum).setHours(12, 0, 0, 0) / 864e5) : null);
  return (opties.find((o) => nr(o) === t) || opties.find((o) => nr(o) != null && nr(o) > t) || opties[opties.length - 1]).k;
}

const telNaam = (lijst) => {
  const m = new Map();
  for (const n of lijst) m.set(n, (m.get(n) || 0) + 1);
  return [...m.entries()].map(([naam, n]) => ({ naam, n })).sort((a, b) => b.n - a.n || a.naam.localeCompare(b.naam, 'nl'));
};

/**
 * Wat er op dag k gebeurt. f = gegevens van de fiche (plan, items, lagen, elementen, d).
 * Geeft { regels, plaatsen: [{ naam, zone, regels }] }; elke regel heeft een niveau:
 *   'items'  er hangen items aan: aantallen per soort en een zone op de kaart
 *   'plaats' enkel een plaats in tekst
 *   'niets'  enkel titel, uur en wie
 */
export function dagInhoud(f, k) {
  const plan = f.plan || {};
  const d = f.d || {};
  const items = (f.items || []).filter((i) => !i.verborgen && !i.velden?.binnen);
  const itemMap = new Map(items.map((i) => [i.id, i]));
  const elNaam = new Map((f.elementen || []).map((e) => [e.id, e.naam]));
  const laagNaam = new Map((f.lagen || []).map((l) => [l.id, l.naam]));
  const persoon = new Map((d.personen || []).map((p) => [p.id, p.naam]));
  const lev = new Map((d.leveranciers || []).map((l) => [l.id, l.naam]));
  const slLev = new Map((d.site_leveranciers || []).map((s) => [s.id, lev.get(s.leverancier_id) || '']));
  const opDag = (anker, dag) => { const c = canoniek(plan, anker, dag); return sleutel(c.anker, c.dag) === k; };
  const naamVan = (i) => elNaam.get(i.element_id) || i.naam || 'Item';

  const idsVan = (koppelingen) => {
    const s = new Set();
    for (const x of koppelingen) {
      if (x.item_id) { if (itemMap.has(x.item_id)) s.add(x.item_id); } else if (x.groep_id) items.forEach((i) => { if (i.groep_id === x.groep_id) s.add(i.id); }); else if (x.laag_id) items.forEach((i) => { if (i.laag_id === x.laag_id) s.add(i.id); });
    }
    return [...s];
  };
  const plaatsVan = (tekst, ids) => {
    const t = String(tekst || '').trim();
    if (t) return t;
    if (!ids.length) return null;
    const tel = telNaam(ids.map((id) => laagNaam.get(itemMap.get(id)?.laag_id)).filter(Boolean));
    return tel[0]?.naam || null;
  };
  const maak = (r) => {
    const wat = telNaam(r.ids.map((id) => naamVan(itemMap.get(id))));
    return { ...r, wat, niveau: r.ids.length ? 'items' : r.plaats ? 'plaats' : 'niets' };
  };

  const regels = [];
  const takenOpDag = new Map();
  const koppPerTaak = new Map();
  for (const x of d.taak_koppelingen || []) bij(koppPerTaak, x.taak_id, x);
  const taakMap = new Map((d.taken || []).map((t) => [t.id, t]));
  for (const dg of d.taak_dagen || []) {
    if (!opDag(dg.anker, dg.dag)) continue;
    const t = taakMap.get(dg.taak_id); if (!t || t.voorbereiding) continue;
    const ids = idsVan(koppPerTaak.get(t.id) || []);
    const wie = [persoon.get(dg.uitvoerder_persoon_id), persoon.get(t.wie_persoon_id) || t.wie_persoon_tekst, lev.get(t.wie_leverancier_id) || t.wie_tekst].filter(Boolean);
    const r = { id: `t:${dg.id}`, soort: 'taak', taak: t, dagRij: dg, titel: t.titel, label: t.soort || 'Taak', relatie: t.relatie || null, uur_van: uurKort(dg.uur_van), uur_tot: uurKort(dg.uur_tot), status: dg.status, wie: [...new Set(wie)], ids, plaats: plaatsVan(t.waar_tekst, ids), info: t.info || '', met: [] };
    regels.push(r); takenOpDag.set(t.id, r);
  }
  for (const l of d.leveringen || []) {
    if (l.anker == null) continue;
    const n = Math.max(1, Number(l.dagen) || 1);
    let raak = false;
    for (let i = 0; i < n && !raak; i += 1) raak = opDag(l.anker, (Number(l.dag) || 0) + i);
    if (!raak) continue;
    const wie = slLev.get(l.site_leverancier_id) || '';
    const ids = [...new Set([...(l.item_ids || []).filter((x) => itemMap.has(x)), ...items.filter((i) => (l.laag_ids || []).includes(i.laag_id)).map((i) => i.id)])];
    const soortNaam = l.soort === 'ophaling' ? 'Ophaling' : 'Levering';
    // Hoort bij een taak van dezelfde dag: daar tonen.
    const host = l.taak_id && takenOpDag.get(l.taak_id);
    if (host) { host.met.push(`${soortNaam.toLowerCase()}${wie ? ` ${wie}` : ''}`); host.ids = [...new Set([...host.ids, ...ids])]; continue; }
    regels.push({ id: `l:${l.id}`, soort: l.soort === 'ophaling' ? 'ophaling' : 'levering', levering: l, titel: l.naam || `${soortNaam}${wie ? ` ${wie}` : ''}`, label: soortNaam, uur_van: uurKort(l.uur_van), uur_tot: '', status: l.status, wie: wie ? [wie] : [], ids, plaats: plaatsVan(l.waar || '', ids), info: l.wat || '', met: [] });
  }
  const klaar = regels.map(maak);
  klaar.sort((a, b) => String(a.uur_van || '99').localeCompare(String(b.uur_van || '99')) || a.titel.localeCompare(b.titel, 'nl'));

  const groepen = new Map();
  for (const r of klaar) {
    const naam = r.plaats || 'Algemeen';
    const g = groepen.get(naam) || { naam, zone: [], regels: [] };
    g.regels.push(r); g.zone.push(...r.ids); groepen.set(naam, g);
  }
  const plaatsen = [...groepen.values()].map((g) => ({ ...g, zone: [...new Set(g.zone)] }));
  plaatsen.sort((a, b) => (a.naam === 'Algemeen') - (b.naam === 'Algemeen') || b.zone.length - a.zone.length || a.naam.localeCompare(b.naam, 'nl'));
  return { regels: klaar, plaatsen };
}
