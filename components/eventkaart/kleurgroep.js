// Kleuren per groep: iconen voor het publiek, de VIP's, de pers en de televisie krijgen elk één kleur.
// Een icoon hoort vanzelf bij een groep (eerst op naam, dan op tekening) en is per icoon anders te zetten.
export const GROEPEN = [
  { id: 'publiek', naam: 'Publiek', kleur: '#231f20', aan: true },
  { id: 'vip', naam: 'VIP', kleur: '#124c8c', aan: true },
  { id: 'media', naam: 'Pers en media', kleur: '#1c8a45', aan: true },
  { id: 'tv', naam: 'TV', kleur: '#6b2c91', aan: true },
  { id: 'hulp', naam: 'Hulp en veiligheid', kleur: '#da3649', aan: false },
  { id: 'parcours', naam: 'Parcours', kleur: '#da3649', aan: false },
];
const F = (...n) => n.map((x) => `flcs-${x}`);
const PER = {
  publiek: F(1, 5, 11, 15, 26, 31, 42, 43, 44, 46, 47, 51, 58, 59, 62, 72, 73, 75, 78, 'scherm', 'expo', 'toilet-rolstoel', 'uitzicht', 'wandel', 'brug-trap', 'brug-onder'),
  vip: F('vip', 20), media: F(19, 27, 79), tv: F(24, 28), hulp: F(17, 21, 33, 48, 50, 53),
  parcours: F(2, 3, 4, 6, 7, 8, 13, 14, 23, 49, 55, 56, 57, 60, 61, 74, 80, 81, 'start-alt', 'finish-alt', 'schuine-kant', 'zand'),
};
const OP = new Map(Object.entries(PER).flatMap(([g, L]) => L.map((k) => [k, g])));
const WOORD = [['vip', /\bvips?\b/i], ['tv', /\b(tv|televisie|television)\b/i], ['media', /\b(media|pers|press|presse|fotografen|photographers)\b/i]];
export function groepVan(x, gekozen = {}) { const k = gekozen?.[x.id]; if (k !== undefined) return k || null; const n = Object.values(x.naam || {}).filter((v) => typeof v === 'string').join(' '); return WOORD.find(([, re]) => re.test(n))?.[0] || OP.get(x.icoon) || null; }
const heeftIcoon = (x) => !!x.icoon && x.icoon !== 'basis-punt' && x.aan !== false;
// Alles met een icoon op deze kaart: uit het plan, los gezet of een groep van plekken.
export const icoonDragers = (inst) => [...inst.regels.filter((r) => heeftIcoon(r) && (r.vorm === 'icoon' || r.metIcoon)), ...inst.los.filter((x) => x.soort === 'icoon' && heeftIcoon(x)), ...(inst.groepen || []).filter(heeftIcoon)];
export const stand = (inst) => GROEPEN.map((g) => ({ ...g, ...(inst.iconen.kleurgroep?.[g.id] || {}) }));
export function kleurIn(inst) {
  const S = new Map(stand(inst).filter((g) => g.aan).map((g) => [g.id, g])); const D = new Set(icoonDragers(inst)); let n = 0;
  const w = (x) => { const g = D.has(x) && S.get(groepVan(x, inst.iconen.ingroep)); if (!g || (x.kleur === g.kleur && x.teken === '#ffffff')) return x; n += 1; return { ...x, kleur: g.kleur, teken: '#ffffff' }; };
  const uit = { regels: inst.regels.map(w), los: inst.los.map(w), groepen: (inst.groepen || []).map(w) }; return { ...uit, n };
}
