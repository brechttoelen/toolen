// Een groep bundelt plekken die dicht bij elkaar liggen (VIP Area Hippodroom: Skybox, Lunch, Club, Tribune). Op de gsm staat er één
// icoon met het aantal; na een tik verschijnen de plekken zelf. Op de drukkaart kies je per export: samen of afzonderlijk.
import { nieuwId, tekstIn } from './instellingen';

export const plekId = (sleutel) => sleutel.slice(sleutel.indexOf(':') + 1);
export const nieuweGroep = (plekken, naam = {}) => { const p = plekken[0]; return { id: nieuwId(), aan: true, naam, icoon: p?.icoon || 'basis-punt', kleur: p?.kleur || '#211e2e', teken: p?.teken || '#ffffff', vorm: 'naam', leden: plekken.map((q) => q.sleutel) }; };
const midden = (L) => [L.reduce((t, p) => t + p.ax, 0) / L.length, L.reduce((t, p) => t + p.ay, 0) / L.length];
export const groepenVan = (inst, plekken) => { const heb = new Set(); return (inst.groepen || []).filter((g) => g.aan !== false).map((g) => { const L = plekken.filter((p) => g.leden.includes(p.sleutel) && !heb.has(p.sleutel)); L.forEach((p) => heb.add(p.sleutel)); return { g, L }; }).filter((x) => x.L.length > 1); };
// Drukkaart, samen: de plekken van een groep worden één plek.
export function voegSamen(inst, plekken, taal) {
  const uit = plekken.slice(); for (const { g, L } of groepenVan(inst, plekken)) { const [ax, ay] = midden(L); const i = uit.indexOf(L[0]); for (const p of L) uit.splice(uit.indexOf(p), 1); const naam = tekstIn(g.naam, taal); uit.splice(i, 0, { sleutel: `groep:${g.id}`, groep: g.id, naam, ax, ay, x: ax, y: ay, icoon: g.icoon, kleur: g.kleur, teken: g.teken, plaatje: g.vorm !== 'icoon' && !!naam, tekstkleur: g.teken, label: g.vorm !== 'icoon' ? naam : '', naast: false, vast: false, geenLijn: true }); }
  return uit;
}
// Digitale kaart: waar het groepsicoon staat, en welke plekken erbij horen.
export function groepGsm(inst, bi, plekken, online) {
  return groepenVan(inst, plekken).filter(({ g }) => bi.groepen?.[g.id] !== 'apart').map(({ g, L }) => { const leden = L.map((p) => plekId(p.sleutel)).filter((id) => online.has(id)); const [x, y] = midden(L); const s = inst.schuif[`groep:${g.id}`] || [0, 0]; return { g, leden, x: x + s[0], y: y + s[1] }; }).filter((x) => x.leden.length > 1);
}
// Voorstel: minstens twee losse iconen met hetzelfde beeld binnen 80 m van elkaar, die nog in geen groep zitten.
export function groepVoorstel(inst, plekken, k) {
  const heb = new Set((inst.groepen || []).flatMap((g) => g.leden)); const vrij = plekken.filter((p) => p.los && !heb.has(p.sleutel) && (p.label || p.naamtekst || tekstIn(p.los.naam))); const klaar = new Set(); const uit = [];
  for (const p of vrij) { if (klaar.has(p)) continue; const G = [p]; klaar.add(p); for (let i = 0; i < G.length; i++) for (const q of vrij) if (!klaar.has(q) && q.icoon === p.icoon && q.kleur === p.kleur && Math.hypot(q.ax - G[i].ax, q.ay - G[i].ay) < 80 * k) { klaar.add(q); G.push(q); } if (G.length > 1) uit.push(G); }
  return uit;
}
