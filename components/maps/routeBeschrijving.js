// Routebeschrijving stap voor stap (links, rechts, rotonde, afrit) voor een getekende aanrijroute of shuttlelijn.
// De aanwijzingen komen van dezelfde routedienst die de lijnen op de weg legt (OSRM van FOSSGIS), gevraagd mét stappen.
// De getekende lijn blijft de waarheid: haar punten gaan mee als verplichte doorgangspunten (geen tussenstops), zodat
// de dienst dezelfde weg volgt en er geen "aankomst" halverwege staat. De dienst vat zelf al samen zoals een
// routeplanner; hier worden de stappen nog verder samengevoegd en in het Nederlands gezet.
import * as turf from '@turf/turf';

const DIENST = 'https://routing.openstreetmap.de/routed-car/route/v1/driving/';
const MAX_PUNTEN = 40;

// De doorgangspunten uit de lijn: haar eigen knikken, uitgedund tot hoogstens MAX_PUNTEN (begin en einde blijven).
export function routePunten(geometrie) {
  let c = (geometrie?.coordinates || []).filter((p) => Array.isArray(p) && p.length >= 2);
  if (c.length < 2) return [];
  try { if (c.length > MAX_PUNTEN) c = turf.simplify(turf.lineString(c), { tolerance: 0.00008, highQuality: true }).geometry.coordinates; } catch {}
  if (c.length > MAX_PUNTEN) { const stap = (c.length - 1) / (MAX_PUNTEN - 1); c = Array.from({ length: MAX_PUNTEN }, (_, i) => c[Math.round(i * stap)]); }
  return c.map((p) => [Math.round(p[0] * 1e6) / 1e6, Math.round(p[1] * 1e6) / 1e6]);
}

const KANT = { left: 'links', right: 'rechts', 'slight left': 'links', 'slight right': 'rechts', 'sharp left': 'links', 'sharp right': 'rechts' };
const DRAAI = {
  left: 'Sla links af', right: 'Sla rechts af', 'slight left': 'Houd links aan', 'slight right': 'Houd rechts aan',
  'sharp left': 'Sla scherp links af', 'sharp right': 'Sla scherp rechts af', straight: 'Rechtdoor', uturn: 'Keer om',
};
const weg = (s) => { const n = String(s.name || '').trim(); const r = String(s.ref || '').split(';')[0].trim(); return n && r && !n.includes(r) ? `${n} (${r})` : n || r; };
export const afstandTekst = (m) => (m >= 1000 ? `${(Math.round(m / 100) / 10).toLocaleString('nl-BE', { maximumFractionDigits: 1 })} km` : m >= 10 ? `${Math.round(m / 10) * 10} m` : m > 0 ? `${Math.round(m)} m` : '');

// De ruwe stappen van de dienst → korte Nederlandse stappen: { tekst, weg, m, pos }.
// Samengevoegd zoals een routeplanner: een naamswissel zonder afslag hoort bij de vorige stap, het verlaten van een
// rotonde bij de rotonde zelf, en een heel kort stukje bij de volgende aanwijzing ("…, daarna meteen …").
export function routeTekst(steps) {
  const uit = [];
  const vorige = () => uit[uit.length - 1];
  for (const s of steps || []) {
    const m = s.maneuver || {}; const type = m.type; const mod = m.modifier || ''; const w = weg(s); const d = Number(s.distance) || 0;
    const nieuw = (tekst, extra = {}) => uit.push({ tekst, weg: w, m: d, pos: m.location || null, ...extra });
    const sluitAan = () => { const v = vorige(); if (!v) return false; v.m += d; if (w && w !== v.weg && !(v.ook || []).includes(w)) v.ook = [...(v.ook || []), w]; return true; };
    if (type === 'depart') nieuw('Vertrek');
    else if (type === 'arrive') nieuw('Aankomst', { m: 0, einde: true });
    else if (type === 'exit roundabout' || type === 'exit rotary') { const v = vorige(); if (v && v.rotonde) { v.m += d; if (w) v.weg = w; } else sluitAan(); }
    else if (type === 'roundabout' || type === 'rotary') nieuw(m.exit ? `Rotonde: neem de ${m.exit}e afslag` : 'Rij de rotonde op', { rotonde: true });
    else if (type === 'roundabout turn') nieuw(mod === 'straight' ? 'Rotonde: rechtdoor' : KANT[mod] ? `Rotonde: sla ${KANT[mod]} af` : 'Rotonde', {});
    else if (type === 'new name' || type === 'continue' || type === 'notification' || type === 'use lane') { if (!mod || mod === 'straight' || type === 'notification' || type === 'use lane') { if (!sluitAan()) nieuw('Rechtdoor'); } else nieuw(DRAAI[mod] || 'Rechtdoor'); }
    else if (type === 'merge') nieuw(KANT[mod] ? `Voeg ${KANT[mod]} in` : 'Voeg in');
    else if (type === 'on ramp') nieuw(KANT[mod] ? `Neem de oprit ${KANT[mod]}` : 'Neem de oprit');
    else if (type === 'off ramp') { const nr = String(s.exits || '').split(';')[0].trim(); nieuw(nr ? `Neem afrit ${nr}` : KANT[mod] ? `Neem de afrit ${KANT[mod]}` : 'Neem de afrit'); }
    else if (type === 'fork') nieuw(KANT[mod] ? `Houd ${KANT[mod]} aan op de splitsing` : 'Rechtdoor op de splitsing');
    else if (type === 'end of road') nieuw(KANT[mod] ? `Einde van de weg: sla ${KANT[mod]} af` : 'Einde van de weg');
    else if (type === 'turn') { if (mod === 'straight') { if (!sluitAan()) nieuw('Rechtdoor'); } else nieuw(DRAAI[mod] || 'Rechtdoor'); }
    else if (!sluitAan()) nieuw('Rechtdoor');
  }
  // Een heel kort stukje (< 25 m) tussen twee aanwijzingen: één regel, zodat er geen losse regel "20 m" staat.
  const kort = [];
  for (const s of uit) {
    const v = kort[kort.length - 1];
    if (v && !v.einde && !s.einde && v.m < 25 && v.tekst !== 'Vertrek') { v.tekst = `${v.tekst}, daarna meteen ${(s.tekst.charAt(0).toLowerCase() + s.tekst.slice(1)).replace(/^sla /, '')}`; v.m += s.m; v.weg = s.weg || v.weg; v.ook = s.ook; v.rotonde = v.rotonde || s.rotonde; } else kort.push({ ...s });
  }
  return kort.map((s) => ({ tekst: s.tekst, weg: [s.weg, ...(s.ook || []).map((x) => `verder ${x}`)].filter(Boolean).join(', '), m: Math.round(s.m), pos: s.pos }));
}

// De beschrijving van één getekende lijn. Geeft { stappen, meter, getekend, afwijking } terug, of { fout }.
export async function routeBeschrijving(geometrie) {
  const punten = routePunten(geometrie);
  if (punten.length < 2) return { fout: 'De lijn heeft te weinig punten.' };
  const getekend = turf.length(turf.lineString(geometrie.coordinates), { units: 'meters' });
  try {
    const url = `${DIENST}${punten.map((p) => p.join(',')).join(';')}?steps=true&overview=false&continue_straight=true&waypoints=0;${punten.length - 1}`;
    const res = await fetch(url);
    const j = await res.json();
    const route = j?.routes?.[0];
    if (j?.code !== 'Ok' || !route) return { fout: 'De routedienst vond geen route langs deze lijn.', getekend };
    const stappen = routeTekst(route.legs.flatMap((l) => l.steps || []));
    const meter = Number(route.distance) || 0;
    // Volgt de dienst een andere weg dan de getekende lijn, dan verschilt de lengte: dat hoort op het blad te staan.
    return { stappen, meter, getekend, afwijking: getekend > 0 ? Math.abs(meter - getekend) / getekend : 0 };
  } catch { return { fout: 'De routedienst antwoordde niet.', getekend }; }
}
