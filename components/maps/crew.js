// Crew: stewardposten voor Crewdesk. Een post is een punt met velden.post; de zones zijn de lagen in de map Crew.
// Crewdesk leest de posten, maakt er shifts van en schrijft velden.crewdesk terug (stand per tijdvak).
// Is een tijdvak verzonden naar de vrijwilligers, dan liggen dag, uren en aantal vast tot iemand "Toch wijzigen" kiest.

export const CREW_MAP = 'Crew';
export const CREW_KLEUREN = ['#0E7490', '#7C3AED', '#C2410C', '#15803D', '#BE185D', '#1D4ED8', '#A16207', '#475569'];

export const isPost = (it) => !!it?.velden?.post && it.geometrie?.type === 'Point';
// Algemene post: shiften zonder plek op de kaart (bv. Algemeen, Op- en afbouw). Beheerd in de fiche › Crew,
// niet getekend op de kaart; in Crewdesk zonder kaartpunt.
export const isAlgemeen = (it) => !!it?.velden?.post?.algemeen;
export const crewZones = (lagen) => lagen.filter((l) => l.map === CREW_MAP).sort((a, b) => (a.volgorde ?? 0) - (b.volgorde ?? 0));
export const crewInst = (plan) => plan?.instellingen?.crew || {};

export const nieuwSlotId = () => (globalThis.crypto?.randomUUID?.() || `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`);

// Stand van één tijdvak zoals Crewdesk ze terugschreef.
export const slotStand = (it, slotId) => it?.velden?.crewdesk?.slots?.[slotId] || null;
export const slotVast = (it, slot) => !!slotStand(it, slot.id)?.verzonden && !slot.toch_wijzigen;

const pad = (n) => String(n).padStart(2, '0');
export const tijdGeldig = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t || '');
export const dagGeldig = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
export function normTijd(v) {
  const m = String(v || '').trim().match(/^(\d{1,2})(?:[:.hu]?(\d{2}))?$/i);
  if (!m) return null;
  const h = Number(m[1]); const mi = Number(m[2] || 0);
  return h < 24 && mi < 60 ? `${pad(h)}:${pad(mi)}` : null;
}
export const overNacht = (s) => tijdGeldig(s.van) && tijdGeldig(s.tot) && s.tot <= s.van;
export function dagLabel(d) {
  if (!dagGeldig(d)) return 'Geen dag';
  const dt = new Date(`${d}T12:00:00Z`);
  return dt.toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}
// Een tijdvak mag (nog) zonder uren: dag gekend, uren later. Zo'n tijdvak komt pas in Crewdesk zodra de uren er zijn.
export const zonderUren = (s) => !tijdGeldig(s?.van) || !tijdGeldig(s?.tot);
export const urenTekst = (s, kort = false) => (zonderUren(s) ? (kort ? 'uren?' : 'uren nog aan te vullen') : `${s.van}-${s.tot}${overNacht(s) ? ' (+1)' : ''}`);
export const slotLabel = (s) => `${dagLabel(s.dag)} ${urenTekst(s)}`;
/** De dag na een gegeven dag (YYYY-MM-DD). */
export function volgendeDag(d) {
  if (!dagGeldig(d)) return '';
  const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + 1);
  return x.toISOString().slice(0, 10);
}

// Dagen van het plan (wedstrijd van/tot), om een tijdvak snel op een dag te zetten.
export function planDagen(plan) {
  // Gekoppeld: alle dagen van het event in Crewdesk (opbouw, wedstrijd, afbouw).
  const cd = crewInst(plan).dagen;
  if (Array.isArray(cd) && cd.length) return cd.filter(dagGeldig);
  const v = plan?.wedstrijd_van; const t = plan?.wedstrijd_tot || v;
  if (!dagGeldig(v)) return [];
  const uit = []; const d = new Date(`${v}T12:00:00Z`); const eind = new Date(`${dagGeldig(t) ? t : v}T12:00:00Z`);
  while (d <= eind && uit.length < 31) { uit.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
  return uit;
}

// Overzicht per zone: posten, tijdvakken, nodig en bezet (bezet komt uit Crewdesk).
export function crewOverzicht(items, lagen) {
  const zones = crewZones(lagen);
  const perZone = new Map(zones.map((z) => [z.id, { zone: z, posten: [], nodig: 0, bezet: 0 }]));
  const los = { zone: null, posten: [], nodig: 0, bezet: 0 };
  let nodig = 0; let bezet = 0; let verzonden = 0; let gewijzigd = 0; let posten = 0;
  for (const it of items) {
    if (!isPost(it) || isAlgemeen(it)) continue;
    posten += 1;
    const g = perZone.get(it.laag_id) || los;
    g.posten.push(it);
    // Een post van een externe partij telt niet mee in de bezetting van eigen crew (geen shiften in Crewdesk).
    if (it.velden.post.extern?.sl) { g.extern = (g.extern || 0) + 1; continue; }
    for (const s of it.velden.post.slots || []) {
      const st = slotStand(it, s.id);
      const n = Number(s.aantal) || 0; const b = Number(st?.bezet) || 0;
      g.nodig += n; g.bezet += b; nodig += n; bezet += b;
      if (st?.verzonden) verzonden += 1;
      if (st?.gewijzigd_na_verzenden) gewijzigd += 1;
    }
  }
  for (const g of [...perZone.values(), los]) g.posten.sort((a, b) => (a.naam || '').localeCompare(b.naam || '', 'nl', { numeric: true }));
  return { zones: [...perZone.values()], los, posten, nodig, bezet, verzonden, gewijzigd };
}

export function crewCijfers(r) {
  if (!r) return '';
  return [`${r.posten} posten`, `${r.bezet}/${r.nodig} vrijwilligers`, r.verzonden ? `${r.verzonden} tijdvakken verzonden` : null, r.gewijzigd ? `${r.gewijzigd} gewijzigd na verzenden` : null].filter(Boolean).join(' · ');
}

// Klembord voor de bezetting: tijdvakken (en taak) van een post kopiëren naar andere posten, zonder het punt zelf.
const KLEMBORD = 'fm-crew-klembord';
export function leesKlembord() { try { return JSON.parse(localStorage.getItem(KLEMBORD) || 'null'); } catch { return null; } }
export function zetKlembord(item) {
  const post = item?.velden?.post || {};
  const k = { van: item.naam || 'Post', taak_id: post.taak_id || null, taak: post.taak || null, slots: (post.slots || []).map(({ dag, van, tot, aantal }) => ({ dag, van, tot, aantal })) };
  try { localStorage.setItem(KLEMBORD, JSON.stringify(k)); window.dispatchEvent(new Event(KLEMBORD)); } catch {}
  return k;
}
export function volgKlembord(f) { const h = () => f(leesKlembord()); window.addEventListener(KLEMBORD, h); window.addEventListener('storage', h); return () => { window.removeEventListener(KLEMBORD, h); window.removeEventListener('storage', h); }; }
// Nieuwe post-inhoud na plakken. Vervangen houdt verzonden tijdvakken (die liggen vast); gelijke tijdvakken komen er niet dubbel bij.
export function plakBezetting(item, k, vervang) {
  const post = item.velden?.post || {};
  const oud = post.slots || [];
  const blijft = vervang ? oud.filter((s) => slotVast(item, s)) : oud;
  const sleutel = (s) => `${s.dag}|${s.van}|${s.tot}`;
  const er = new Set(blijft.map(sleutel));
  const nieuw = k.slots.filter((s) => !er.has(sleutel(s))).map((s) => ({ ...s, id: nieuwSlotId() }));
  return { ...post, ...(k.taak || k.taak_id ? { taak_id: k.taak_id, taak: k.taak } : {}), slots: [...blijft, ...nieuw] };
}

// Opbouw, wedstrijd of afbouw (volgens de wedstrijddagen uit Crewdesk, anders die van het plan).
export function dagSoort(plan, d) {
  const w = crewInst(plan).wedstrijd;
  const lijst = Array.isArray(w) && w.length ? [...w].sort() : (dagGeldig(plan?.wedstrijd_van) ? [plan.wedstrijd_van, plan.wedstrijd_tot || plan.wedstrijd_van] : []);
  if (!lijst.length || !dagGeldig(d)) return '';
  if (d < lijst[0]) return 'opbouw';
  if (d > lijst[lijst.length - 1]) return 'afbouw';
  return Array.isArray(w) && w.length && !w.includes(d) ? '' : 'wedstrijd';
}

// Namen uit Crewdesk (voornaam en initiaal) per tijdvak, met hun status.
export const NAAM_STATUS = {
  bevestigd: { naam: 'bevestigd', kleur: '#067647', donker: '#4ADE80' },
  uitgenodigd: { naam: 'uitgenodigd', kleur: '#B54708', donker: '#FBBF24' },
  ingepland: { naam: 'ingepland', kleur: '#5B6472', donker: '#D6D6D3' },
  geweigerd: { naam: 'geweigerd', kleur: '#B42318', donker: '#F87171' },
  groep: { naam: 'groep', kleur: '#1D4ED8', donker: '#93C5FD' },
};
export const naamTekst = (x) => (x.s === 'groep' ? `${x.n} (${x.aantal || 0})` : x.n);
export const CREWDESK_URL = 'https://crewdesk.flcs.app';

// Dagnummer zoals de dagkeuze bovenaan (dagen sinds 1970); heeft de post een tijdvak op die dag?
export const dagNummer = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : null; };
export function postOpDag(it, nr) {
  for (const s of it?.velden?.post?.slots || []) {
    const d = dagNummer(s.dag);
    if (d === nr || (d === nr - 1 && overNacht(s))) return true;
  }
  return false;
}

// De uren zoals Crewdesk ze eerst verstuurde: "10:00-17:00", of "2027-01-29 10:00-17:00" als de dag ook anders was.
export const wasTekst = (w) => { const m = /^(\d{4}-\d{2}-\d{2}) (.+)$/.exec(w || ''); return m ? `${dagLabel(m[1])} ${m[2]}` : (w || ''); };

// ---- Meerdere posten tegelijk (selectie in werkplek Crew) ----
export const slotSleutel = (s) => `${s.dag}|${s.van}|${s.tot}`;

/** Tijdvakken over de geselecteerde posten heen, per dag en uren: op hoeveel posten, welke aantallen, hoeveel verzonden. */
export function gedeeldeSlots(posten) {
  const per = new Map();
  for (const it of posten) {
    for (const s of it.velden?.post?.slots || []) {
      const k = slotSleutel(s);
      const x = per.get(k) || { sleutel: k, dag: s.dag, van: s.van, tot: s.tot, posten: 0, aantallen: new Set(), vast: 0, nodig: 0, bezet: 0 };
      x.posten += 1; x.aantallen.add(Number(s.aantal) || 0); x.nodig += Number(s.aantal) || 0;
      x.bezet += Number(slotStand(it, s.id)?.bezet) || 0;
      if (slotVast(it, s)) x.vast += 1;
      per.set(k, x);
    }
  }
  return [...per.values()].sort((a, b) => a.sleutel.localeCompare(b.sleutel));
}

/** Een tijdvak toevoegen aan een post; null als die post dat tijdvak (zelfde dag en uren) al heeft. */
export function voegSlotToe(item, slot) {
  const post = item.velden?.post || {};
  const oud = post.slots || [];
  if (oud.some((s) => slotSleutel(s) === slotSleutel(slot))) return null;
  return { ...post, slots: [...oud, { id: nieuwSlotId(), dag: slot.dag, van: slot.van, tot: slot.tot, aantal: slot.aantal }] };
}

/** Een tijdvak weghalen of het aantal zetten bij een post; verzonden tijdvakken blijven staan. null = niets te doen. */
export function wijzigGedeeld(item, sleutel, actie) {
  const post = item.velden?.post || {};
  const oud = post.slots || [];
  let veranderd = false;
  const slots = [];
  for (const s of oud) {
    if (slotSleutel(s) !== sleutel || slotVast(item, s)) { slots.push(s); continue; }
    if (actie.weg) { veranderd = true; continue; }
    if (actie.aantal && actie.aantal !== s.aantal) { slots.push({ ...s, aantal: actie.aantal }); veranderd = true; continue; }
    slots.push(s);
  }
  return veranderd ? { ...post, slots } : null;
}
