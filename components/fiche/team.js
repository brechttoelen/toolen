// Wie bij een taak: de verantwoordelijke(n) en wie er meehelpt.
// De eerste verantwoordelijke staat in wie_persoon_id / wie_persoon_tekst; extra verantwoordelijken en helpers in team:
//   [{ p: persoon-id | null, n: vrije naam | null, rol: 'verantwoordelijk' | 'mee', aantal: getal | null }]

export const teamVan = (t) => (Array.isArray(t?.team) ? t.team : []);

/** Naam van één teamregel, bv. "Teun" of "4 vrijwilligers". */
export function teamNaam(x, personen) {
  const naam = (x.p && personen.get(x.p)?.naam) || x.n || '';
  const a = Number(x.aantal) || 0;
  return a > 1 ? `${a} ${(naam || 'personen').replace(/^[A-Z]/, (c) => (x.p ? c : c.toLowerCase()))}` : naam;
}

/** { ver: [namen], mee: [namen], aantal: totaal aantal mensen } */
export function wieVan(t, personen) {
  const eerste = (t?.wie_persoon_id && personen.get(t.wie_persoon_id)?.naam) || t?.wie_persoon_tekst || '';
  const ver = [eerste, ...teamVan(t).filter((x) => x.rol === 'verantwoordelijk').map((x) => teamNaam(x, personen))].filter(Boolean);
  const meeRijen = teamVan(t).filter((x) => x.rol !== 'verantwoordelijk');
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
