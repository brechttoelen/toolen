// Reserveringen bij een leverancier: een aantal van een soort dat voor een periode vastgelegd is, nog voor het
// getekend of aan een leverpunt gehangen is. Bewaard in plan.instellingen.reserveringen =
// [{ id, leverancier (naam), naam (soort), aantal, van, tot (datums) }]. Meerdere per soort kan.
// Wat getekend is telt als toegewezen, met of zonder leverpunt.
import { leverInhoud, leverLijst } from '../maps/leverpunten';

const klein = (s) => String(s || '').trim().toLowerCase();
export const reserveringenVan = (plan, leverancier) => (Array.isArray(plan?.instellingen?.reserveringen) ? plan.instellingen.reserveringen : [])
  .filter((r) => r && r.id && klein(r.leverancier) === klein(leverancier) && String(r.naam || '').trim())
  .map((r) => ({ ...r, aantal: Math.max(0, Math.round(Number(r.aantal) || 0)) }));
export const nieuwReserveringId = () => Math.random().toString(36).slice(2, 10);

// Verdeel de delen van één soort over haar reserveringen.
//   reserveringen: [{ id, aantal, van, tot }]   delen: [{ lp (of null), dag ('' zonder dag), n }]
// Een deel met een dag valt onder de eerste reservering waarvan de periode die dag bevat. Zonder dag, of buiten elke
// periode, vult het de vroegste reservering met plaats en schuift de rest door; wat nergens meer past, komt bij de laatste.
export function verdeel(reserveringen, delen) {
  const rs = [...reserveringen].sort((a, b) => String(a.van || '').localeCompare(String(b.van || '')) || String(a.id).localeCompare(String(b.id)));
  const uit = rs.map((r) => ({ r, toegewezen: 0, delen: [] }));
  if (!uit.length) return uit;
  const zet = (k, d, n, buiten = false) => { if (n <= 0) return; const al = uit[k].delen.find((x) => x.lp === d.lp && !!x.buiten === buiten); if (al) al.n += n; else uit[k].delen.push({ lp: d.lp, dag: d.dag || '', n, buiten }); uit[k].toegewezen += n; };
  const los = [];
  for (const d of delen) {
    if (!(d.n > 0)) continue;
    const k = d.dag ? rs.findIndex((r) => (!r.van || r.van <= d.dag) && (!r.tot || d.dag <= r.tot)) : -1;
    if (k >= 0) zet(k, d, d.n); else los.push(d);
  }
  for (const d of los) {
    let rest = d.n; const buiten = !!d.dag;
    for (let k = 0; k < uit.length && rest > 0; k += 1) { const vrij = uit[k].r.aantal - uit[k].toegewezen; if (vrij > 0) { const n = Math.min(vrij, rest); zet(k, d, n, buiten); rest -= n; } }
    if (rest > 0) zet(uit.length - 1, d, rest, buiten);
  }
  return uit;
}

// Alles van één leverancier per soort: getekend, per leverpunt, zonder leverpunt, en de reserveringen met hun vulling.
// Geeft [{ naam, getekend, delen, reserveringen: [{ r, toegewezen, vrij, delen }] }], soorten met een reservering eerst.
export function soortenOverzicht({ plan, leverancier, items, elementenMap, lagenMap, herkomst }) {
  const lev = klein(leverancier);
  const itemsMap = new Map(items.map((i) => [i.id, i]));
  const punten = leverLijst(plan);
  const inPunt = new Map(); for (const l of punten) for (const id of l.items || []) inPunt.set(id, l);
  const mijn = items.filter((i) => !i.vast && !i.verborgen && i.geometrie && !i.velden?.binnen && klein(herkomst(i)) === lev);
  const soorten = new Map();
  const neem = (naam) => { const k = klein(naam); if (!soorten.has(k)) soorten.set(k, { naam, getekend: 0, delen: [] }); return soorten.get(k); };
  const voegDeel = (lp, rijen) => { for (const r of rijen) { const n = r.aantal || Math.round(r.meter) || 0; if (!n) continue; const s = neem(r.naam); s.getekend += n; s.delen.push({ lp, dag: lp?.dag || '', n, los: !!r.los }); } };
  // Per leverpunt van deze leverancier: wat erin zit (ook wat buiten de kaart meegeleverd wordt).
  for (const l of punten) {
    const vanMij = klein(l.leverancier) === lev;
    const ids = (l.items || []).filter((id) => { const it = itemsMap.get(id); return it && klein(herkomst(it)) === lev; });
    if (!vanMij && !ids.length) continue;
    voegDeel(l, leverInhoud({ ...l, items: ids, extra: vanMij ? l.extra : [] }, itemsMap, elementenMap, lagenMap));
  }
  voegDeel(null, leverInhoud({ items: mijn.filter((i) => !inPunt.has(i.id)).map((i) => i.id) }, itemsMap, elementenMap, lagenMap));
  const res = reserveringenVan(plan, leverancier);
  for (const r of res) neem(r.naam);
  const uit = [...soorten.entries()].map(([k, s]) => {
    const rs = res.filter((r) => klein(r.naam) === k);
    const v = verdeel(rs, s.delen).map((x) => ({ ...x, vrij: x.r.aantal - x.toegewezen }));
    return { ...s, reserveringen: v };
  });
  return uit.sort((a, b) => (b.reserveringen.length > 0) - (a.reserveringen.length > 0) || a.naam.localeCompare(b.naam, 'nl'));
}
