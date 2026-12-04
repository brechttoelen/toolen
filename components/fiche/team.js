// Wie bij een taak: de verantwoordelijke(n) en wie er meehelpt.
// De eerste verantwoordelijke staat in wie_persoon_id / wie_persoon_tekst; extra verantwoordelijken en helpers in team:
//   [{ p: persoon-id | null, n: vrije naam | null, rol: 'verantwoordelijk' | 'mee', aantal: getal | null }]
// Extra uitvoerende firma's (de eerste staat in wie_leverancier_id / wie_tekst): { l: leverancier-id | null, n: vrije naam | null, rol: 'uitvoerder' }

export const teamVan = (t) => (Array.isArray(t?.team) ? t.team : []);

/** Naam van één teamregel, bv. "Teun" of "4 vrijwilligers". */
export function teamNaam(x, personen) {
  const naam = (x.p && personen.get(x.p)?.naam) || x.n || '';
  const a = Number(x.aantal) || 0;
  return a > 1 ? `${a} ${naam || 'personen'}` : naam;
}

/** { ver: [namen], mee: [namen], aantal: totaal aantal mensen } */
export function wieVan(t, personen) {
  const eerste = (t?.wie_persoon_id && personen.get(t.wie_persoon_id)?.naam) || t?.wie_persoon_tekst || '';
  const ver = [eerste, ...teamVan(t).filter((x) => x.rol === 'verantwoordelijk').map((x) => teamNaam(x, personen))].filter(Boolean);
  const meeRijen = teamVan(t).filter((x) => x.rol !== 'verantwoordelijk' && x.rol !== 'uitvoerder');
  const mee = meeRijen.map((x) => teamNaam(x, personen)).filter(Boolean);
  const aantal = ver.length + meeRijen.reduce((s, x) => s + Math.max(1, Number(x.aantal) || 1), 0);
  return { ver, mee, aantal };
}

/** Korte tekst voor een lijst: "Brecht, Teun + 4 vrijwilligers". */
export function wieKort(t, personen) {
  const { ver, mee } = wieVan(t, personen);
  return [ver.join(', '), mee.length ? `+ ${mee.join(', ')}` : ''].filter(Boolean).join(' ');
}

/** Hoort deze persoon bij de taak (verantwoordelijk of mee)? */
export const inTeam = (t, persoonId) => !!persoonId && (t?.wie_persoon_id === persoonId || teamVan(t).some((x) => x.p === persoonId));

// Namen die je zelf typte (geen persoon in de app): onthouden als suggestie.
// Uit alle taken van de site, plus wat je op dit toestel ooit typte (ook op andere sites).
const SLEUTEL = 'pf-getypte-namen';
export function getypteNamen(taken = []) {
  const n = new Map();
  const zet = (x) => { const v = String(x || '').trim(); if (v && v.length < 60 && !n.has(v.toLowerCase())) n.set(v.toLowerCase(), v); };
  for (const t of taken) { zet(t.wie_persoon_tekst); for (const x of teamVan(t)) if (!x.p) zet(x.n); }
  try { for (const v of JSON.parse(localStorage.getItem(SLEUTEL) || '[]')) zet(v); } catch { /* geen opslag */ }
  return [...n.values()].sort((a, b) => a.localeCompare(b, 'nl'));
}
export function onthoudNaam(naam) {
  const v = String(naam || '').trim(); if (!v) return;
  try {
    const l = JSON.parse(localStorage.getItem(SLEUTEL) || '[]').filter((x) => x.toLowerCase() !== v.toLowerCase());
    localStorage.setItem(SLEUTEL, JSON.stringify([v, ...l].slice(0, 200)));
  } catch { /* geen opslag */ }
}

/** Uitvoerende firma's: de eerste (wie_leverancier_id of wie_tekst) en de extra in team (rol uitvoerder). */
export function uitvoerdersVan(t, leveranciers) {
  const naam = (l, n) => (l && leveranciers.get(l)?.naam) || n || '';
  return [naam(t?.wie_leverancier_id, t?.wie_tekst), ...teamVan(t).filter((x) => x.rol === 'uitvoerder').map((x) => naam(x.l, x.n))].filter(Boolean);
}
/** Doet deze leverancier mee aan de taak (als eerste of extra uitvoerder)? */
export const levInTaak = (t, levId) => !!levId && (t?.wie_leverancier_id === levId || teamVan(t).some((x) => x.rol === 'uitvoerder' && x.l === levId));
