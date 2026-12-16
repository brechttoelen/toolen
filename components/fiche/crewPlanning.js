// Vrijwilligers uit Crewdesk in de tab Planning van de fiche.
// Crewdesk stuurt in plan.instellingen.crew.shiften de shiften zonder post op de kaart (bv. Op- en afbouw):
//   { id, taak_id, dag: 'YYYY-MM-DD', van: 'HH:MM', tot: 'HH:MM', nodig, bezet, mensen: [{ k, n, s, g?, aantal? }] }
// Welke taken uit Crewdesk de planning toont, staat in plan.instellingen.crew_planning.taken (ids).
// Wie aan een taak gekoppeld is, staat per taakdag in taak_dagen.crew = { mensen: [{ k, n }], aantal }.
// Die koppeling blijft in Toolen: de vrijwilliger ziet in Crewdesk enkel zijn shift.
import { datumVan, isoDag } from './dagen';

const UUR = /^([01]\d|2[0-3]):[0-5]\d$/;
const min = (u) => (UUR.test(u || '') ? Number(u.slice(0, 2)) * 60 + Number(u.slice(3, 5)) : null);

export const crewVan = (plan) => plan?.instellingen?.crew || null;
export const gekoppeld = (plan) => !!crewVan(plan)?.event_id;
export const gekozenTaken = (plan) => {
  const l = plan?.instellingen?.crew_planning?.taken;
  return Array.isArray(l) ? l.filter((x) => typeof x === 'string') : [];
};

/** Takenlijst uit Crewdesk: [{ id, naam, ouder? }]. */
export const crewTaken = (plan) => (Array.isArray(crewVan(plan)?.taken) ? crewVan(plan).taken : []);

/** Alle shiften zonder post, geldig gevormd. */
export function alleShiften(plan) {
  const l = crewVan(plan)?.shiften;
  if (!Array.isArray(l)) return [];
  return l.filter((s) => s && typeof s.id === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.dag || '') && UUR.test(s.van || '') && UUR.test(s.tot || ''));
}

/** Shiften van de gekozen taken (een deeltaak volgt zijn hoofdtaak). */
export function zichtbareShiften(plan) {
  const kies = new Set(gekozenTaken(plan));
  if (!kies.size) return [];
  const ouder = new Map(crewTaken(plan).map((t) => [t.id, t.ouder || null]));
  return alleShiften(plan).filter((s) => s.taak_id && (kies.has(s.taak_id) || kies.has(ouder.get(s.taak_id))));
}

/** Aantal shiften per taak (hoofdtaak telt zijn deeltaken mee), voor de keuzelijst. */
export function shiftenPerTaak(plan) {
  const ouder = new Map(crewTaken(plan).map((t) => [t.id, t.ouder || null]));
  const n = new Map(); const dagen = new Map();
  const tel = (id, s) => { if (!id) return; n.set(id, (n.get(id) || 0) + 1); const d = dagen.get(id) || []; d.push(s.dag); dagen.set(id, d); };
  for (const s of alleShiften(plan)) { tel(s.taak_id, s); const o = ouder.get(s.taak_id); if (o) tel(o, s); }
  return { aantal: n, dagen };
}

/** ISO-datum van een dag in de planning (anker + dag), of null zonder wedstrijddag. */
export function isoVan(plan, anker, dag) {
  const d = datumVan(plan, anker, dag);
  return d ? isoDag(d) : null;
}

const telt = (m) => m && m.s !== 'geweigerd';

/**
 * Mensen op een dag, één regel per persoon of groep (wie op twee shiften staat: van het vroegste begin tot het
 * laatste einde). { k, n, van, tot, aantal, groep, s }.
 */
export function mensenOpDag(shiften, iso) {
  const per = new Map(); let zonder = 0;
  for (const s of shiften) {
    if (s.dag !== iso) continue;
    for (const m of Array.isArray(s.mensen) ? s.mensen : []) {
      if (!telt(m)) continue;
      const k = m.k || `z${zonder++}`;
      const oud = per.get(k);
      const groep = m.s === 'groep';
      const x = { k, n: String(m.n || 'Onbekend'), van: s.van, tot: s.tot, aantal: groep ? Math.max(0, Number(m.aantal) || 0) : 1, groep, s: m.s, koppelbaar: !!m.k };
      if (!oud) { per.set(k, x); continue; }
      if (min(s.van) < min(oud.van)) oud.van = s.van;
      if (eindMin(s) > eindMin(oud)) oud.tot = s.tot;
    }
  }
  return [...per.values()].sort((a, b) => (min(a.van) - min(b.van)) || a.n.localeCompare(b.n, 'nl'));
}
const eindMin = (x) => { const v = min(x.van); const t = min(x.tot); return t <= v ? t + 1440 : t; };

/** Plaatsen per dag: nodig en bezet over alle zichtbare shiften. */
export function plaatsenOpDag(shiften, iso) {
  let nodig = 0; let bezet = 0;
  for (const s of shiften) if (s.dag === iso) { nodig += Number(s.nodig) || 0; bezet += Number(s.bezet) || 0; }
  return { nodig, bezet, open: Math.max(0, nodig - bezet) };
}

/** Uren van de shiften van een dag, bv. ["08:00-17:00 · 10 plaatsen, 9 ingepland"]. */
export function urenOpDag(shiften, iso) {
  const per = new Map();
  for (const s of shiften) {
    if (s.dag !== iso) continue;
    const k = `${s.van}-${s.tot}`;
    const x = per.get(k) || { uren: k, nodig: 0, bezet: 0 };
    x.nodig += Number(s.nodig) || 0; x.bezet += Number(s.bezet) || 0; per.set(k, x);
  }
  return [...per.values()].sort((a, b) => a.uren.localeCompare(b.uren));
}

/** Koppeling van een taakdag: { mensen: [{k, n}], aantal }. */
export function crewVanDag(d) {
  const c = d?.crew;
  if (!c || typeof c !== 'object') return { mensen: [], aantal: null };
  const mensen = Array.isArray(c.mensen) ? c.mensen.filter((m) => m && typeof m.k === 'string') : [];
  const a = Number(c.aantal);
  return { mensen, aantal: Number.isFinite(a) && a > 0 ? Math.round(a) : null };
}

/** Hoeveel mensen een taakdag heeft: de gekozen personen (een groep telt met haar aantal), anders het aantal. */
export function aantalVanDag(d, opDag = []) {
  const c = crewVanDag(d);
  if (!c.mensen.length) return c.aantal || 0;
  const per = new Map(opDag.map((m) => [m.k, m]));
  return c.mensen.reduce((t, m) => t + (per.get(m.k)?.groep ? per.get(m.k).aantal || 1 : 1), 0);
}

/** Korte tekst voor de kolom Wie: "4 vrijwilligers: Ludo V., Mieke P. +2" of "4 van 10 vrijwilligers". */
export function crewTekst(d, opDag = [], totaal = 0) {
  const c = crewVanDag(d);
  if (!c.mensen.length && !c.aantal) return '';
  if (!c.mensen.length) return totaal ? `${c.aantal} van ${totaal} vrijwilligers` : `${c.aantal} ${c.aantal === 1 ? 'vrijwilliger' : 'vrijwilligers'}`;
  const per = new Map(opDag.map((m) => [m.k, m]));
  const namen = c.mensen.map((m) => per.get(m.k)?.n || m.n || 'Onbekend');
  const n = aantalVanDag(d, opDag);
  const eerste = namen.slice(0, 2).join(', ');
  return `${n} ${n === 1 ? 'vrijwilliger' : 'vrijwilligers'}: ${eerste}${namen.length > 2 ? ` +${namen.length - 2}` : ''}`;
}

/**
 * Past een persoon in de uren van een taakdag? { ok: true } of { ok: false, reden }.
 * Zonder uren bij de taak: altijd ok.
 */
export function pastIn(m, d) {
  const tv = min(String(d?.uur_van || '').slice(0, 5)); const tt0 = min(String(d?.uur_tot || '').slice(0, 5));
  const mv = min(m.van); const mt0 = min(m.tot);
  if (mv == null || mt0 == null) return { ok: true };
  const mt = mt0 <= mv ? mt0 + 1440 : mt0;
  if (tv != null && mv > tv) return { ok: false, reden: `Begint om ${m.van}, de taak start om ${String(d.uur_van).slice(0, 5)}` };
  if (tt0 != null) {
    const tt = tv != null && tt0 <= tv ? tt0 + 1440 : tt0;
    if (mt < tt) return { ok: false, reden: `Stopt om ${m.tot}, de taak loopt tot ${String(d.uur_tot).slice(0, 5)}` };
  } else if (tv != null && mt <= tv) return { ok: false, reden: `Stopt om ${m.tot}, voor de taak start` };
  return { ok: true };
}

/**
 * Stand van een dag: wie er is, wie aan welke taak hangt en wie nog vrij is.
 * taakDagen: [{ d, t }] van die dag (d = taak_dagen-rij, t = taak).
 */
export function dagStand(shiften, iso, taakDagen) {
  const mensen = mensenOpDag(shiften, iso);
  const per = new Map(mensen.map((m) => [m.k, m]));
  const bij = new Map(); // k → [{ d, t }]
  const perTaak = [];
  let aantalZonderNaam = 0;
  for (const x of taakDagen) {
    const c = crewVanDag(x.d);
    if (!c.mensen.length && !c.aantal) continue;
    const lijst = c.mensen.map((m) => per.get(m.k) || { k: m.k, n: m.n || 'Onbekend', weg: true });
    for (const m of c.mensen) { const l = bij.get(m.k) || []; l.push(x); bij.set(m.k, l); }
    if (!c.mensen.length) aantalZonderNaam += c.aantal;
    perTaak.push({ ...x, mensen: lijst, aantal: c.mensen.length ? null : c.aantal });
  }
  const tel = (l) => l.reduce((t, m) => t + (m.groep ? m.aantal || 1 : 1), 0);
  const aanTaak = mensen.filter((m) => bij.has(m.k));
  const vrij = mensen.filter((m) => !bij.has(m.k));
  const totaal = tel(mensen);
  return {
    mensen, bij, perTaak, vrij,
    totaal,
    gekoppeld: Math.min(totaal, tel(aanTaak) + aantalZonderNaam),
    nVrij: Math.max(0, tel(vrij) - aantalZonderNaam),
  };
}
