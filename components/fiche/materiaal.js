// Materiaal van een leverancier als één lijst regels. Elke regel is: wat, aantal, leverpunt (of nog niet vast),
// levering, ophaling en opmerking. Drie bronnen geven regels:
//   - wat op de kaart staat (elementen van die leverancier), bij een levering of nog zonder leverpunt;
//   - wat niet op de kaart staat maar meegeleverd wordt (lp.extra);
//   - wat gereserveerd is en nog nergens zit (het deel van een reservering dat nog vrij is);
//   - losse bestelregels uit de oude bestelling (niet van de kaart en geen kopie van iets dat meegeleverd wordt).
// Groeperen (op soort, leverpunt, levermoment) verandert enkel hoe dezelfde regels getoond worden.
// De functies hieronder zijn puur: ze geven de nieuwe lijst leverpunten en reserveringen terug, plus welke
// leveringen gewijzigd zijn (die moeten opnieuw naar de planning) en welke verdwenen zijn.
import { OP_PLEK, leverLijst, leverInhoud, leverExtra, plekVan, nieuweLevering, maakLeverpunt, koppel, ontkoppel, wijzigLeverpunt } from '../maps/leverpunten';
import { reserveringenVan, verdeel, nieuwReserveringId } from './reserveringen';
import { datumVan, isoDag } from './dagen';

const klein = (s) => String(s || '').trim().toLowerCase();
const nid = () => Math.random().toString(36).slice(2, 10);

export function materiaalRegels({ plan, leverancier, items, elementenMap = new Map(), lagenMap = new Map(), herkomst, bestelregels = [], leveringen = [] }) {
  const lev = klein(leverancier);
  const itemsMap = new Map(items.map((i) => [i.id, i]));
  const punten = leverLijst(plan);
  const inPunt = new Set(punten.flatMap((l) => l.items || []));
  const uit = [];
  const neem = (lp, r) => {
    const aantal = r.aantal || Math.round(r.meter) || 0;
    uit.push({ id: `${lp ? lp.id : 'kaart'}|${r.sleutel}`, soort: r.naam, wat: r.naam, aantal, eenheid: r.aantal ? 'st' : 'm', lp, los: r.los || null, sleutel: r.sleutel, ids: r.ids || [], kaart: !r.los, opmerking: r.opmerking || '', lagen: r.lagen || [], dag: lp?.dag || '', ophaal: lp?.ophaal_dag || '', res: null });
  };
  for (const lp of punten) {
    const vanMij = klein(lp.leverancier) === lev;
    const ids = (lp.items || []).filter((id) => { const it = itemsMap.get(id); return it && klein(herkomst(it)) === lev; });
    if (!vanMij && !ids.length) continue;
    for (const r of leverInhoud({ ...lp, items: ids, extra: vanMij ? lp.extra : [] }, itemsMap, elementenMap, lagenMap)) neem(lp, r);
  }
  const zonder = items.filter((i) => !i.vast && !i.verborgen && i.geometrie && !i.velden?.binnen && !inPunt.has(i.id) && klein(herkomst(i)) === lev).map((i) => i.id);
  // Zonder leverpunt maar wel ingepland (een levering of ophaling in de planning): per moment een eigen regel, met
  // de dag uit de planning. Wat nergens in zit, blijft één regel "nog niet vast".
  const dagVanM = (m) => { if (!m) return ''; const d = datumVan(plan, m.anker, m.dag); return d ? isoDag(d) : ''; };
  const eerste = (id, soort) => leveringen.filter((l) => (l.soort === 'ophaling') === (soort === 'ophaling') && (l.item_ids || []).includes(id))
    .sort((x, y) => (dagVanM(x) || '9').localeCompare(dagVanM(y) || '9'))[0] || null;
  const perMoment = new Map();
  for (const id of zonder) {
    const l = eerste(id, 'levering'); const o = eerste(id, 'ophaling');
    const k = `${l?.id || ''}|${o?.id || ''}`;
    if (!perMoment.has(k)) perMoment.set(k, { l, o, ids: [] });
    perMoment.get(k).ids.push(id);
  }
  for (const [k, g] of perMoment) {
    for (const r of leverInhoud({ items: g.ids }, itemsMap, elementenMap, lagenMap)) {
      neem(null, r);
      if (k === '|') continue;
      const x = uit[uit.length - 1];
      Object.assign(x, { id: `kaart|${k}|${r.sleutel}`, dag: dagVanM(g.l), ophaal: dagVanM(g.o), uur: g.l?.uur_van || '', ophaalUur: g.o?.uur_van || '', moment: g.l?.naam || g.o?.naam || '', rit: g.l?.id || g.o?.id || k, gepland: true });
    }
  }
  // Reserveringen: zolang een soort niet over leverpunten verdeeld is, blijft de reservering de regel (dat ziet de
  // leverancier). Wat al op de kaart staat zonder leverpunt is geen eigen regel; het telt als geplaatst. Enkel wat in een
  // leverpunt zit (getekend of meegeleverd) gaat van de reservering af.
  const res = reserveringenVan(plan, leverancier);
  const metRes = new Set(res.map((r) => klein(r.naam)));
  const geplaatst = new Map(); for (const x of uit) if (x.kaart) geplaatst.set(klein(x.soort), (geplaatst.get(klein(x.soort)) || 0) + x.aantal);
  const lijst = uit.filter((x) => x.lp || !metRes.has(klein(x.soort)));
  for (const k of metRes) {
    const delen = lijst.filter((x) => klein(x.soort) === k && x.lp).map((x) => ({ lp: x.lp, dag: x.lp.dag || '', n: x.aantal }));
    for (const v of verdeel(res.filter((r) => klein(r.naam) === k), delen)) {
      const vrij = v.r.aantal - v.toegewezen;
      if (vrij > 0) lijst.push({ id: `res|${v.r.id}`, soort: v.r.naam, wat: v.r.naam, aantal: vrij, eenheid: 'st', lp: null, los: null, sleutel: null, ids: [], kaart: false, opmerking: v.r.opmerking || '', lagen: [], dag: v.r.van || '', ophaal: v.r.tot || '', res: v.r, gereserveerd: v.r.aantal, verdeeld: v.toegewezen, geplaatst: geplaatst.get(k) || 0 });
    }
  }
  // Losse bestelregels (van deze leverancier, door de aanroeper gekozen): nog zonder leverpunt, met hun moment uit de planning.
  const kopie = new Set(punten.flatMap((l) => [...leverExtra(l).map((x) => x.regel_id), ...(Array.isArray(l.extra_regels) ? l.extra_regels : [])]).filter(Boolean));
  const momenten = new Map(leveringen.map((l) => [l.id, l]));
  const dagVan = (m) => { if (!m) return ''; const d = datumVan(plan, m.anker, m.dag); return d ? isoDag(d) : ''; };
  for (const r of bestelregels) {
    if (r.kaart_sleutel || r.kaart_naam || kopie.has(r.id) || !String(r.wat || '').trim()) continue;
    const l = momenten.get(r.levering_id); const o = momenten.get(r.ophaling_id);
    lijst.push({ id: `br|${r.id}`, bestel: r, soort: r.wat, wat: r.wat, aantal: Number(r.aantal) || 0, eenheid: r.eenheid === 'm' ? 'm' : 'st', lp: null, los: null, sleutel: null, ids: [], kaart: false, opmerking: r.opmerking || '', lagen: [], dag: dagVan(l), ophaal: dagVan(o), uur: l?.uur_van || '', uurTot: l?.uur_tot || '', ophaalUur: o?.uur_van || '', ophaalUurTot: o?.uur_tot || '', locatie: r.locatie_tekst || lagenMap.get(r.locatie_laag_id)?.naam || '', res: null });
  }
  // Per soort: hoeveel er op de kaart staat (met of zonder leverpunt), voor de kop van een soort met een reservering.
  lijst.geplaatst = Object.fromEntries(geplaatst);
  return lijst;
}

// De levering van deze leverancier op die plek met dat moment; bestaat ze niet, dan een nieuwe levering op die plek.
// Zonder dag: de eerste levering van deze leverancier op die plek.
export function doelLevering(lijst, plek, leverancier, dag = '', ophaal = '') {
  const op = lijst.filter((l) => plekVan(l) === plek);
  if (!op.length) return { lijst, lp: null };
  const mijn = op.filter((l) => klein(l.leverancier) === klein(leverancier)).sort((a, b) => String(a.dag || '9999').localeCompare(String(b.dag || '9999')));
  const past = dag ? mijn.find((l) => (l.dag || '') === dag && (!ophaal || (l.ophaal_dag || '') === ophaal)) : mijn[0];
  if (past) return { lijst, lp: past };
  const r = nieuweLevering(lijst, op[0], [], { leverancier, bestemming: '', dag: dag || '', uur: '', ophaal_dag: ophaal || '', ophaal_uur: '' });
  return r;
}

// Een levering zonder inhoud verdwijnt (haar rijen in de planning moeten dan weg).
function ruimOp(lijst, ids, weg) {
  const uit = [];
  for (const l of lijst) {
    if (ids.has(l.id) && !(l.items || []).length && !leverExtra(l).length) { weg.push(l); continue; }
    uit.push(l);
  }
  return uit;
}

// Een regel (helemaal of n stuks) naar een plek met een moment, of terug naar nog niet vast (plek null).
// staat: { lijst, res (alle reserveringen van het plan), leverancier }
export function verplaats(staat, regel, { plek = null, dag = '', ophaal = '', n = null } = {}) {
  let lijst = staat.lijst; let res = [...staat.res]; const geraakt = new Set(); const weg = [];
  const aantal = Math.max(1, Math.min(regel.aantal, Math.round(Number(n ?? regel.aantal)) || regel.aantal));
  const naar = () => { if (!plek) return null; const d = doelLevering(lijst, plek, staat.leverancier, dag, ophaal); lijst = d.lijst; if (d.lp) geraakt.add(d.lp.id); return d.lp; };
  if (regel.res) {
    if (!plek) return { lijst, res, geraakt: [], weg };
    const lp = naar(); if (!lp) return { lijst, res, geraakt: [], weg };
    lijst = lijst.map((l) => (l.id === lp.id ? { ...l, extra: [...leverExtra(l), { id: nid(), naam: regel.wat, aantal, ...(regel.opmerking ? { opmerking: regel.opmerking } : {}) }] } : l));
  } else if (regel.los && regel.lp) {
    const van = regel.lp;
    const x = leverExtra(lijst.find((l) => l.id === van.id)).find((e) => e.id === regel.los); if (!x) return { lijst, res, geraakt: [], weg };
    const lp = plek ? naar() : null;
    if (lp && lp.id === van.id) return { lijst, res, geraakt: [], weg };
    lijst = lijst.map((l) => (l.id === van.id ? { ...l, extra: leverExtra(l).map((e) => (e.id === x.id ? { ...e, aantal: e.aantal - aantal } : e)).filter((e) => e.aantal > 0) } : l));
    geraakt.add(van.id);
    const kopie = { id: nid(), naam: x.naam, aantal, ...(x.opmerking ? { opmerking: x.opmerking } : {}) };
    if (lp) lijst = lijst.map((l) => (l.id === lp.id ? { ...l, extra: [...leverExtra(l), kopie] } : l));
    else {
      // Terug naar nog niet vast: bij een reservering van die soort komt het vanzelf terug in het vrije deel;
      // zonder reservering wordt het er een, met het moment van de levering als periode.
      const heeft = res.some((r) => klein(r.leverancier) === klein(staat.leverancier) && klein(r.naam) === klein(x.naam));
      if (!heeft) res.push({ id: nieuwReserveringId(), leverancier: staat.leverancier, naam: x.naam, aantal, van: van.dag || '', tot: van.ophaal_dag || '', ...(x.opmerking ? { opmerking: x.opmerking } : {}) });
    }
  } else if (regel.kaart) {
    if (regel.lp) geraakt.add(regel.lp.id);
    const lp = plek ? naar() : null;
    if (lp && regel.lp && lp.id === regel.lp.id) return { lijst, res, geraakt: [], weg };
    lijst = lp ? koppel(lijst, lp.id, regel.ids) : ontkoppel(lijst, regel.ids);
    if (lp && regel.lp && regel.opmerking) lijst = lijst.map((l) => (l.id === lp.id ? { ...l, regel_opm: { ...(l.regel_opm || {}), [regel.sleutel]: regel.opmerking } } : l));
  }
  lijst = ruimOp(lijst, geraakt, weg);
  return { lijst, res, geraakt: [...geraakt].filter((id) => lijst.some((l) => l.id === id)), weg };
}

// Een veld van een regel aanpassen: aantal, opmerking, levering (dag) of ophaling (ophaal).
// Een ander moment voor een regel die niet alleen in haar levering zit: ze verhuist naar de levering met dat moment.
export function zetRegel(staat, regel, patch) {
  let lijst = staat.lijst; let res = [...staat.res];
  if (regel.res) {
    res = res.map((r) => {
      if (r.id !== regel.res.id) return r;
      const n = { ...r };
      if ('aantal' in patch) n.aantal = Math.max(0, Math.round((Number(r.aantal) || 0) - regel.aantal + (Number(patch.aantal) || 0)));
      if ('opmerking' in patch) n.opmerking = patch.opmerking;
      if ('dag' in patch) n.van = patch.dag;
      if ('ophaal' in patch) n.tot = patch.ophaal;
      return n;
    });
    return { lijst, res, geraakt: [], weg: [] };
  }
  const lp = regel.lp ? lijst.find((l) => l.id === regel.lp.id) : null;
  if (!lp) return { lijst, res, geraakt: [], weg: [] };
  if ('dag' in patch || 'ophaal' in patch) {
    const dag = 'dag' in patch ? patch.dag : lp.dag || ''; const ophaal = 'ophaal' in patch ? patch.ophaal : lp.ophaal_dag || '';
    const alleen = regel.los ? !(lp.items || []).length && leverExtra(lp).length === 1 : !leverExtra(lp).length && (lp.items || []).every((id) => regel.ids.includes(id));
    if (alleen) return { lijst: wijzigLeverpunt(lijst, lp.id, { dag, ophaal_dag: ophaal }), res, geraakt: [lp.id], weg: [] };
    return verplaats(staat, regel, { plek: plekVan(lp), dag, ophaal, n: regel.aantal });
  }
  if (regel.los) {
    lijst = lijst.map((l) => (l.id === lp.id ? { ...l, extra: leverExtra(l).map((e) => (e.id !== regel.los ? e : { ...e, ...('aantal' in patch ? { aantal: Math.max(1, Math.round(Number(patch.aantal) || 1)) } : {}), ...('opmerking' in patch ? { opmerking: patch.opmerking } : {}) })) } : l));
    return { lijst, res, geraakt: [lp.id], weg: [] };
  }
  if ('opmerking' in patch) {
    const opm = { ...(lp.regel_opm || {}) }; if (patch.opmerking) opm[regel.sleutel] = patch.opmerking; else delete opm[regel.sleutel];
    lijst = lijst.map((l) => (l.id === lp.id ? { ...l, regel_opm: opm } : l));
  }
  return { lijst, res, geraakt: [], weg: [] };
}

// Een regel weghalen die niet op de kaart staat: meegeleverd (uit de levering) of het vrije deel van een reservering.
export function wisRegel(staat, regel) {
  if (regel.res) return zetRegel(staat, regel, { aantal: 0 });
  if (!regel.los || !regel.lp) return { lijst: staat.lijst, res: staat.res, geraakt: [], weg: [] };
  const weg = [];
  let lijst = staat.lijst.map((l) => (l.id === regel.lp.id ? { ...l, extra: leverExtra(l).filter((e) => e.id !== regel.los) } : l));
  lijst = ruimOp(lijst, new Set([regel.lp.id]), weg);
  return { lijst, res: staat.res, geraakt: lijst.some((l) => l.id === regel.lp.id) ? [regel.lp.id] : [], weg };
}

// Een nieuwe regel die niet op de kaart staat. Zonder leverpunt: een reservering (nog niet vast).
export function nieuweRegel(staat, { wat, aantal, plek = null, dag = '', ophaal = '', opmerking = '' }) {
  const n = Math.max(1, Math.round(Number(aantal) || 1)); const naam = String(wat || '').trim();
  if (!naam) return { lijst: staat.lijst, res: staat.res, geraakt: [], weg: [] };
  if (!plek) return { lijst: staat.lijst, res: [...staat.res, { id: nieuwReserveringId(), leverancier: staat.leverancier, naam, aantal: n, van: dag, tot: ophaal, ...(opmerking ? { opmerking } : {}) }], geraakt: [], weg: [] };
  const d = doelLevering(staat.lijst, plek, staat.leverancier, dag, ophaal);
  if (!d.lp) return { lijst: staat.lijst, res: staat.res, geraakt: [], weg: [] };
  const lijst = d.lijst.map((l) => (l.id === d.lp.id ? { ...l, extra: [...leverExtra(l), { id: nid(), naam, aantal: n, ...(opmerking ? { opmerking } : {}) }] } : l));
  return { lijst, res: staat.res, geraakt: [d.lp.id], weg: [] };
}

// Nieuw leverpunt vanuit de leverfiche: een punt met de velden van het vak, en de gekozen regels erheen
// (zoals het menu Leverpunt doet). Geeft { lijst, res, geraakt, weg } voor bewaren.
export function naarNieuwLeverpunt(staat, punt, velden, regels) {
  const { lijst, lp } = maakLeverpunt(staat.lijst, punt, [], { naam: String(velden.naam || '').trim(), leverancier: staat.leverancier, dag: velden.dag || '', uur: velden.uur || '', ophaal_dag: velden.ophaal || '', ophaal_uur: velden.ophaal_uur || '', contact: String(velden.contact || '').trim(), tel: String(velden.tel || '').trim() });
  let st = { ...staat, lijst };
  const geraakt = new Set([lp.id]); const weg = [];
  for (const x of regels) {
    const u = x.bestel
      ? nieuweRegel(st, { wat: x.wat, aantal: x.aantal, plek: plekVan(lp), dag: velden.dag || '', ophaal: velden.ophaal || '', opmerking: x.opmerking })
      : verplaats(st, x, { plek: plekVan(lp), dag: velden.dag || '', ophaal: velden.ophaal || '' });
    st = { ...st, lijst: u.lijst, res: u.res }; (u.geraakt || []).forEach((g) => geraakt.add(g)); weg.push(...(u.weg || []));
  }
  return { lijst: st.lijst, res: st.res, geraakt: [...geraakt].filter((id) => st.lijst.some((l) => l.id === id)), weg, lp };
}

// Leveringen uit de planning zonder leverpunt (op de plek: rijplaten, tenten) als ritten voor het leverplan en het
// dossier: zelfde vorm als een leverpunt (opPlek), met dag, uur en ophaling uit de planning. Elke rit krijgt daar
// zijn eigen blad (en één blad per plek).
export function rittenUitPlanning({ plan, leveringen = [], items = [], leverancier = '' }) {
  const lijst = leverLijst(plan);
  const bezet = new Set(lijst.flatMap((l) => [l.levering_id, l.ophaling_id]).filter(Boolean));
  const iso = (l) => { const d = l ? datumVan(plan, l.anker, l.dag) : null; return d ? isoDag(d) : ''; };
  const uur = (t) => String(t || '').slice(0, 5);
  const im = new Map(items.map((i) => [i.id, i]));
  const midden = (ids) => { const xs = []; const ys = []; const loop = (c) => { if (typeof c[0] === 'number') { xs.push(c[0]); ys.push(c[1]); } else c.forEach(loop); }; for (const id of ids) { const g = im.get(id)?.geometrie; if (g) try { loop(g.coordinates); } catch { /* */ } } return xs.length ? [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2] : null; };
  const vrij = leveringen.filter((l) => !bezet.has(l.id) && (l.item_ids || []).some((id) => im.has(id)));
  const ophalingen = vrij.filter((l) => l.soort === 'ophaling');
  let nr = lijst.reduce((m, l) => Math.max(m, Number(l.nr) || 0), 0);
  const uit = [];
  // Eén rit per dag en uur: leveringen op hetzelfde moment komen samen op één blad, met al hun plekken.
  const perMoment = new Map();
  for (const l of vrij.filter((x) => x.soort !== 'ophaling').sort((a, b) => iso(a).localeCompare(iso(b)) || uur(a.uur_van).localeCompare(uur(b.uur_van)))) {
    const ids = (l.item_ids || []).filter((id) => im.has(id)); if (!ids.length) continue;
    const k = `${iso(l)}|${uur(l.uur_van)}`;
    const g = perMoment.get(k) || { l, ids: [], namen: [] }; g.ids.push(...ids); if (l.naam && !g.namen.includes(l.naam)) g.namen.push(l.naam); perMoment.set(k, g);
  }
  for (const { l, ids, namen } of perMoment.values()) {
    const punt = midden(ids); if (!punt) continue;
    const os = ophalingen.filter((x) => (x.item_ids || []).some((id) => ids.includes(id))).sort((a, b) => iso(a).localeCompare(iso(b)));
    const o = os[os.length - 1] || null;
    uit.push({ id: `pl:${l.id}`, nr: ++nr, punt, naam: namen.join(' · '), leverancier, bestemming: OP_PLEK, opPlek: true, dag: iso(l), uur: uur(l.uur_van), uur_tot: uur(l.uur_tot), ophaal_dag: iso(o), ophaal_uur: uur(o?.uur_van), items: [...new Set(ids)], extra: [], levering_id: l.id, ophaling_id: o?.id || null });
  }
  return uit;
}
