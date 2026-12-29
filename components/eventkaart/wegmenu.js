// Rechtsklik op de drukkaart: wat ligt er onder de muis, en hoe haal je het weg? Elk doel heeft één wijziging { pad, waarde }
// voor "Weghalen", zodat ongedaan maken altijd één stap is. Geen React, zodat alles los te testen is.
import { raakTekening } from './tekening';
import { itemNaam, itemsVanRegel } from './uitplan';
import { planVormen, raakPlan, randAfstand } from './planvormen';
import { tekstIn, nieuwId } from './instellingen';
import { inVlak } from './meetkunde';
import { telBruggen, splitsBruggen, verzetBrug } from './brug';

export function haalUitRegel(r, ids, items) {
  const weg = new Set(ids); if (r.bron.soort === 'items') { const over = r.bron.ids.filter((x) => !weg.has(x)); return over.length ? { ...r, bron: { ...r.bron, ids: over } } : null; }
  const heb = new Set(r.zonder || []); const nieuw = itemsVanRegel(r, items).filter((i) => weg.has(i.id) && !heb.has(i.id)).map((i) => i.id); return { ...r, zonder: [...(r.zonder || []), ...nieuw] };
}
// Enkel de rand getekend? Dan telt een klik binnenin niet: anders raak je overal het eventterrein.
const enkelRand = (r) => r.vorm === 'lijn' || (r.vorm === 'vlak' && (r.vlakStijl === 'rand' || Number(r.dekking) < 0.05));
const VAK = { legende: 'Legende', titel: 'Titelvak', noord: 'Noordpijl', schaalbalk: 'Schaalbalk', bron: 'Bronvermelding' };

export function wegDoelen({ p, z, hit, scene, inst, items, elementen, proj, iconen, wegen = [] }) {
  const uit = []; const regels = inst.regels; const naam = (it) => itemNaam(it, elementen.get?.(it.element_id)); const gezien = new Set(); const marge = 9 / z;
  const zonderIds = (r, ids) => { const n = haalUitRegel(r, ids, items); return { pad: ['regels'], waarde: regels.flatMap((x) => (x.id === r.id ? (n ? [n] : []) : [x])) }; };
  const vanRegel = (r, ids, n, sub) => { const alle = itemsVanRegel(r, items).length; uit.push({ sleutel: `${r.id}:${ids[0]}`, naam: n, sub, ids, ...(r.vorm === 'lijn' ? {} : { info: { s: r.id, plek: ids[0] } }), weg: zonderIds(r, ids), ...(alle > ids.length ? { alles: { tekst: `Alle ${tekstIn(r.naam) || 'van deze soort'} weghalen (${alle})`, pad: ['regels'], waarde: regels.map((x) => (x.id === r.id ? { ...x, aan: false } : x)) } } : {}), regel: r.id }); ids.forEach((i) => gezien.add(`${r.id}:${i}`)); };
  const los = (id) => { const x = inst.los.find((q) => q.id === id); if (x && !uit.some((q) => q.los === id)) uit.push({ sleutel: `los:${id}`, los: id, naam: tekstIn(x.soort === 'tekst' ? x.tekst : x.naam) || tekstIn(x.label) || (x.soort === 'tekst' ? 'Tekst' : 'Icoon'), sub: x.soort === 'tekst' ? 'Tekst' : 'Los icoon', ...(x.soort === 'icoon' ? { info: { s: `los-${id}`, plek: id } } : {}), weg: { pad: ['los'], waarde: inst.los.filter((q) => q.id !== id) } }); };
  const plek = (q) => { if (q.los) los(q.los.id); else if (q.regel) { const r = regels.find((x) => x.id === q.regel.id); if (!r) return; const ids = q.ids?.length ? q.ids : [q.item.id]; vanRegel(r, ids, ids.length > 1 ? `${tekstIn(r.naam)}: ${ids.length} samen` : naam(q.item), ids.length > 1 ? 'Eén icoon voor meerdere' : tekstIn(r.naam)); const d = uit[uit.length - 1]; const v = verzetBrug(inst, r.id, ids, items); const t = r.brug ? null : telBruggen(itemsVanRegel(r, items)); if (v) d.extra = { tekst: `Naar "${tekstIn(v.naar.naam)}"`, klaar: `${d.naam} staat nu bij ${tekstIn(v.naar.naam)}`, velden: v.velden }; else if (t?.renners && t.publiek) d.extra = { tekst: 'Bruggen opsplitsen', klaar: 'Bruggen opgesplitst', velden: splitsBruggen(inst, r.id, items, nieuwId(), iconen) }; } else if (q.stand) uit.push({ sleutel: q.sleutel, naam: `Nummer ${q.stand.nr || ''} ${q.stand.naam || ''}`.replace(/\s+/g, ' ').trim(), sub: 'Standhouder', stand: q.stand.id, info: { stand: q.stand.id }, alles: { tekst: 'Alle nummers weghalen', pad: ['expo', 'nummers'], waarde: false } }); else if (q.expo) uit.push({ sleutel: q.sleutel, naam: q.naam || 'Expozone', sub: 'Icoon van de expozone', expo: true, weg: { pad: ['expo', 'aan'], waarde: false } }); else if (q.halte) uit.push({ sleutel: q.sleutel, naam: q.naam || 'Tramhalte', sub: 'Tramhaltes', alles: { tekst: 'Alle tramhaltes weghalen', pad: ['toon', 'haltes'], waarde: false } }); };

  if (hit?.soort === 'label' && hit.plek.regel) { const r = regels.find((x) => x.id === hit.plek.regel.id); if (r) uit.push({ sleutel: `naam:${r.id}`, naam: `Naam "${hit.plek.label}"`, sub: tekstIn(r.naam), alles: { tekst: `Namen bij ${tekstIn(r.naam)} weghalen`, pad: ['regels'], waarde: regels.map((x) => (x.id === r.id ? { ...x, labels: false } : x)) } }); }
  if (hit?.soort === 'vak' && VAK[hit.id]) { uit.push({ sleutel: hit.id, naam: VAK[hit.id], sub: '', weg: { pad: [hit.id, 'aan'], waarde: false } }); return uit; } if (hit?.soort === 'vak' && hit.id === 'expo') { uit.push({ sleutel: 'expo', naam: 'Lijst van standhouders', sub: '', weg: { pad: ['expo', 'lijst'], waarde: false } }); return uit; }
  if (hit?.soort === 'zonenaam') { const q = hit.naam; const n = `Naam "${q.t}"`; if (q.tekening) uit.push({ sleutel: hit.id, naam: n, sub: 'Getekend gebouw', tekening: q.tekening, weg: { pad: ['tekening'], waarde: inst.tekening.map((x) => (x.id === q.tekening ? { ...x, opKaart: false } : x)) } }); else if (q.gebouw) uit.push({ sleutel: hit.id, naam: n, sub: 'Gebouw', gebouw: q.gebouw, weg: { pad: ['herkenning'], waarde: inst.herkenning.map((x) => (x.id === q.gebouw ? { ...x, naam: {} } : x)) } }); else { const eigen = hit.id.startsWith('z:'); uit.push({ sleutel: hit.id, naam: n, sub: eigen ? 'Zone' : tekstIn(q.zone.naam), gebied: q.zone.id, [eigen ? 'weg' : 'alles']: { ...(eigen ? {} : { tekst: 'Namen van de structuren weghalen' }), pad: ['zones'], waarde: inst.zones.map((x) => (x.id === q.zone.id ? { ...x, [eigen ? 'label' : 'structuurNamen']: false } : x)) } }); } }
  if (hit?.soort === 'tribune' && hit.trb.item) { const r = regels.find((x) => x.id === hit.trb.regel); if (r) vanRegel(r, [hit.trb.item.id], naam(hit.trb.item), tekstIn(r.naam)); }
  if (hit?.plek) plek(hit.plek); else if (hit?.soort === 'los') los(hit.id);

  // Vormen: het kleinste eerst; de bovenste regel die het item tekent, telt.
  const vorm = new Map(); for (const r of regels) if (r.aan && r.vorm !== 'icoon') for (const it of itemsVanRegel(r, items)) { const l = vorm.get(it.id) || []; l.push(r); vorm.set(it.id, l); }
  const V = planVormen(items.filter((i) => vorm.has(i.id)), proj, ''); const van = new Map(V.map((v) => [v.it.id, v]));
  for (const it of raakPlan(V, p, z, 20)) { const L = vorm.get(it.id).slice().reverse(); for (const r of L) { if (gezien.has(`${r.id}:${it.id}`) || (enkelRand(r) && randAfstand(van.get(it.id), p) > marge)) continue; vanRegel(r, [it.id], naam(it), tekstIn(r.naam)); break; } }

  const eigen = raakTekening(inst.tekening || [], (ll) => proj.mm(ll), p, marge * 0.6).map((t) => ({ sleutel: `t:${t.id}`, naam: tekstIn(t.naam) || (t.bouw ? 'Gebouw' : t.soort === 'lijn' ? 'Lijn' : 'Vlak'), sub: t.bouw ? 'Getekend gebouw' : t.soort === 'lijn' ? 'Getekende lijn' : 'Getekend vlak', tekening: t.id, laag: t.laag, weg: { pad: ['tekening'], waarde: inst.tekening.filter((q) => q.id !== t.id) } })); uit.push(...eigen.filter((t) => t.laag !== 'boven')); if (!hit?.plek && !hit?.naam) uit.unshift(...eigen.filter((t) => t.laag === 'boven'));
  for (const g of inst.zones.slice().reverse()) {
    if (g.aan === false) continue; const ring = g.ring.map((ll) => proj.mm(ll)); if (!inVlak(p, [ring])) continue;
    // Structuren die de zone zelf uit het plan haalt.
    if (g.structuren) { const S = planVormen(items.filter((i) => i.geometrie?.type === 'Polygon' && !vorm.has(i.id) && !(g.zonder || []).includes(i.id)), proj, '').filter((v) => { const o = v.o / proj.k ** 2; return o >= (Number(g.structuurMin) || 0) && o < (Math.abs(opper(ring)) / proj.k ** 2) * 0.6 && inVlak([(v.k[0] + v.k[2]) / 2, (v.k[1] + v.k[3]) / 2], [ring]); }); for (const it of raakPlan(S, p, z, 3)) uit.push({ sleutel: `zs:${it.id}`, naam: naam(it), sub: tekstIn(g.naam), ids: [it.id], weg: { pad: ['zones'], waarde: inst.zones.map((q) => (q.id === g.id ? { ...q, zonder: [...(q.zonder || []), it.id] } : q)) } }); }
    uit.push({ sleutel: `z:${g.id}`, naam: tekstIn(g.naam) || 'Zone', sub: 'Zone', gebied: g.id, weg: { pad: ['zones'], waarde: inst.zones.filter((q) => q.id !== g.id) } });
  }
  const boom = (scene?.bomen || []).map((b) => ({ b, d: Math.hypot(b[0] - p[0], b[1] - 3 * b[2] - p[1]) })).filter((x) => x.d < Math.max(marge * 0.7, x.b[2] * 2)).sort((a, b) => a.d - b.d)[0]?.b;
  if (boom) { const id = boom[3]; uit[hit?.plek ? 'push' : 'unshift']({ sleutel: `b:${id}`, naam: 'Boom', sub: '', weg: id.startsWith('los:') ? { pad: ['bomen', 'los'], waarde: inst.bomen.los.filter((q) => `los:${q.id}` !== id) } : { pad: ['bomen', 'weg'], waarde: [...(inst.bomen.weg || []), id] } }); }
  if (hit?.soort === 'straat') uit.unshift({ sleutel: `st:${hit.id}`, naam: hit.id, sub: 'Straatnaam', weg: { pad: ['straten', 'keuze'], waarde: { ...inst.straten.keuze, [hit.id]: { ...(inst.straten.keuze[hit.id] || {}), aan: false } } } });
  if (inst.wandel?.opDruk) { const breed = (Number(inst.wandel.dikte) || 1) / 2 + marge / 2; if (wegen.some((w) => randAfstand({ p: [], l: [w.ll.map(proj.mm)], v: [] }, p) < breed)) uit.push({ sleutel: 'wandel', naam: 'Wandelwegen', sub: 'Blijven op de digitale kaart', wandel: true, weg: { pad: ['wandel', 'opDruk'], waarde: false } }); }
  if (inst.parcours.aan) { const breed = (Number(inst.parcours.dikte) || 2) / 2 + marge / 2; if ((scene?.parcoursMm || []).some((l) => randAfstand({ p: [], l: [l], v: [] }, p) < breed)) uit.push({ sleutel: 'parcours', naam: 'Parcours', sub: '', parcours: true, weg: { pad: ['parcours', 'aan'], waarde: false } }); }
  return uit;
}
const opper = (r) => { let s = 0; for (let a = 0, b = r.length - 1; a < r.length; b = a++) s += r[b][0] * r[a][1] - r[a][0] * r[b][1]; return s / 2; };
