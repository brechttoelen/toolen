// Twee soorten bruggen op een parcours. Renners erover: het publiek wandelt eronder. Trappen: het publiek gaat over het
// parcours. Het verschil komt uit de naam, en anders uit de stellingbouwer: hellingen zijn voor renners, enkel trappen voor publiek.
import { itemsVanRegel } from './uitplan';

export const BRUGGEN = {
  renners: { icoon: 'brug-onder', kleur: '#da3649', stap: 'onder', naam: { nl: 'Onder de brug door', fr: 'Passage sous le pont', en: 'Walk under the bridge', de: 'Unter der Brücke durch' }, kort: 'Renners erover, publiek eronder' },
  publiek: { icoon: 'brug-trap', kleur: '#2f9e50', stap: 'trapover', naam: { nl: 'Trap over het parcours', fr: 'Escalier au-dessus du parcours', en: 'Stairs over the course', de: 'Treppe über die Strecke' }, kort: 'Publiek erover, met trappen' },
};
// Een eigen icoon van de organisatie gaat voor op dat uit de basisset.
export const brugIcoon = (k, iconen) => [`flcs-${BRUGGEN[k].icoon}`, `basis-${BRUGGEN[k].icoon}`].find((s) => iconen?.has(s)) || `basis-${BRUGGEN[k].icoon}`;
export function brugSoort(it) {
  const st = it.velden?.stelling; const n = String(it.naam || ''); const heet = /brug|passerelle|bridge/i.test(n); if (!heet) return null;
  if (/renner/i.test(n)) return 'renners'; if (/voetgang|publiek|trap(pen)?brug/i.test(n)) return 'publiek'; if (!st) return null;
  const v = new Set([st, ...(st.delen || [])].flatMap((d) => Object.values(d?.vakken || {}).map((x) => x.soort))); return v.has('helling') ? 'renners' : v.has('trap') || st.trappen?.length ? 'publiek' : null;
}
// Een stelling die niet over het parcours gaat, zoals een podium.
export const geenBrug = (it) => !!it.velden?.stelling && brugSoort(it) === null;
// Ooit bij de bruggen beland, omdat het ook een stelling is: krijgt een eigen regel.
export function haalUitBruggen(inst, items, maak) { const erbij = []; const regels = inst.regels.map((r) => { if (!r.brug || r.bron.soort !== 'items') return r; const L = itemsVanRegel(r, items).filter(geenBrug); if (!L.length || L.length === r.bron.ids.length) return r; erbij.push(...L); const weg = new Set(L.map((i) => i.id)); return { ...r, bron: { ...r.bron, ids: r.bron.ids.filter((i) => !weg.has(i)) } }; }); return erbij.length ? [...regels, ...erbij.map(maak)] : null; }
// Hebben al deze items dezelfde soort? Dan krijgt een nieuwe regel meteen het juiste icoon.
export const eenBrug = (items) => { const s = new Set(items.map(brugSoort)); const [k] = s; return s.size === 1 && k ? k : null; };
export function telBruggen(items) { const u = { renners: 0, publiek: 0 }; for (const i of items) { const k = brugSoort(i); if (k) u[k] += 1; } return u; }

// Wat bij een icoon hoort (plaats, wijspunt, label) verhuist mee naar de andere regel.
export const sleutels = (o, van, naar, ids) => { const u = {}; for (const [k, v] of Object.entries(o || {})) { const l = k.startsWith('l:') ? 'l:' : ''; const [r, i] = k.slice(l.length).split(':'); u[r === van && ids.has(i) ? `${l}${naar}:${i}` : k] = v; } return u; };
const kies = (o, ids) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => ids.has(k)));

// Eén regel met bruggen wordt er twee. Wat geen duidelijke soort heeft, blijft bij de renners. Geeft de velden die wijzigen.
export function splitsBruggen(inst, id, items, nieuw, iconen) {
  const r = inst.regels.find((x) => x.id === id); const L = itemsVanRegel(r, items); const trap = new Set(L.filter((i) => brugSoort(i) === 'publiek').map((i) => i.id)); const rest = (r.bron.soort === 'items' ? r.bron.ids : L.map((i) => i.id)).filter((i) => !trap.has(i)); if (!trap.size || !rest.length) return null;
  const maak = (k, ids) => ({ ...r, brug: k, bron: { soort: 'items', ids }, zonder: [], samen: 0, vorm: 'icoon', naam: { ...BRUGGEN[k].naam }, icoon: brugIcoon(k, iconen), kleur: BRUGGEN[k].kleur, teken: '#ffffff', namen: kies(r.namen, new Set(ids)) });
  return { regels: inst.regels.flatMap((x) => (x.id === id ? [maak('renners', rest), { ...maak('publiek', [...trap]), id: nieuw }] : [x])), schuif: sleutels(inst.schuif, id, nieuw, trap), wijs: sleutels(inst.wijs, id, nieuw, trap), naamplek: sleutels(inst.naamplek, id, nieuw, trap), wijsMeer: sleutels(inst.wijsMeer, id, nieuw, trap) };
}
// Eén brug naar de andere soort zetten.
export function verzetBrug(inst, vanId, ids, items) {
  const van = inst.regels.find((x) => x.id === vanId); const naar = van?.brug && inst.regels.find((x) => x.brug && x.brug !== van.brug && x.bron.soort === 'items'); if (!naar || van.bron.soort !== 'items') return null; const weg = new Set(ids);
  const over = itemsVanRegel(van, items).filter((i) => !weg.has(i.id)).map((i) => i.id); const erbij = ids.filter((i) => !naar.bron.ids.includes(i));
  return { naar, velden: { regels: inst.regels.map((x) => (x.id === van.id ? { ...x, bron: { soort: 'items', ids: over } } : x.id === naar.id ? { ...x, zonder: (x.zonder || []).filter((i) => !weg.has(i)), bron: { soort: 'items', ids: [...x.bron.ids, ...erbij] }, namen: { ...(x.namen || {}), ...kies(van.namen, weg) } } : x)), schuif: sleutels(inst.schuif, van.id, naar.id, weg), wijs: sleutels(inst.wijs, van.id, naar.id, weg), naamplek: sleutels(inst.naamplek, van.id, naar.id, weg), wijsMeer: sleutels(inst.wijsMeer, van.id, naar.id, weg) } };
}
// Voor de aanwijzingen op de gsm: loop je hier onder de brug door, of over de trap?
export const brugStap = (regel, icoon) => { if (regel?.brug) return BRUGGEN[regel.brug].stap; for (const b of Object.values(BRUGGEN)) if (String(icoon || '').endsWith(`-${b.icoon}`)) return b.stap; return /brug|flcs-55$/.test(icoon || '') ? 'brug' : null; };
