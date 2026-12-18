// Eén regel voor "wat zit er onder de muis", gedeeld door oplichten, selecteren en slepen,
// zodat wat oplicht ook is wat je selecteert (zoals in Figma).
// Tolerantie ±6 px. Voorrang: punten en teksten > deur/poort in een hekkenlijn > lijnen > kleinste vlak > vloeren; binnen een soort
// wint wat bovenaan getekend is.
import * as turf from '@turf/turf';

export const ITEMLAGEN = ['fm-sign', 'fm-punt', 'fm-punt-icoon', 'fm-tekst', 'fm-lijn-vol', 'fm-lijn-streep', 'fm-lijn-stip', 'fm-lijn-streeppunt', 'fm-stuk-vulling', 'fm-stuk-lijn-vol', 'fm-vulling', 'fm-patroon', 'fm-vloer', 'fm-vloer-lijn'];

const oppCache = new WeakMap();
const opp = (g) => {
  if (!g || g.type !== 'Polygon') return 0;
  let a = oppCache.get(g);
  if (a == null) { try { a = turf.area(g); } catch { a = 0; } oppCache.set(g, a); }
  return a;
};

// Vinger (gsm, tablet): eerst zoals met de muis, raak je niets dan een ruimere zone, zodat smalle
// dingen (truss, hekken, kabels) ook zonder ver in te zoomen te kiezen zijn.
const isVinger = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
export function hitOp(map, point, items, opt = {}) {
  const eerst = hitOp1(map, point, items, opt);
  if (eerst || opt.tol != null || !isVinger()) return eerst;
  return hitOp1(map, point, items, { ...opt, tol: 20 });
}
function hitOp1(map, point, items, { tol = 6, mag = null, stellingEerst = false } = {}) {
  if (!map) return null;
  const lagen = ITEMLAGEN.filter((l) => map.getLayer(l));
  if (!lagen.length) return null;
  let f;
  try { f = map.queryRenderedFeatures([[point.x - tol, point.y - tol], [point.x + tol, point.y + tol]], { layers: lagen }); } catch { return null; }
  const gezien = new Map(); const kand = [];
  for (const x of f) {
    const id = x.properties?.id;
    if (!id) continue;
    const vloer = x.layer?.id === 'fm-vloer' || x.layer?.id === 'fm-vloer-lijn';
    if (gezien.has(id)) { if (!vloer) gezien.get(id).vloer = false; continue; }
    let it = items.find((y) => y.id === id);
    // Vloerstukken van een tent horen bij de tent: wie erop klikt, kiest (en versleept) de tent.
    if (it?.velden?.tentStuk?.tent) { const t = items.find((y) => y.id === it.velden.tentStuk.tent); if (t) { it = t; if (gezien.has(t.id)) continue; } }
    if (!it || (mag && !mag(it))) { gezien.set(id, {}); continue; }
    // Het gebied van een mobiliteitszone is alleen op zijn rand aan te klikken: binnenin ligt het nergens in de weg.
    if (['zone', 'eventzone'].includes(it.velden?.mob?.soort) && it.geometrie?.type === 'Polygon') {
      let opRand = false;
      try {
        const ll = map.unproject([point.x, point.y]);
        const mPerPx = (78271.517 * Math.cos((ll.lat * Math.PI) / 180)) / 2 ** map.getZoom();
        opRand = turf.pointToLineDistance([ll.lng, ll.lat], turf.lineString(it.geometrie.coordinates[0]), { units: 'meters' }) <= (tol + 4) * mPerPx;
      } catch { opRand = true; }
      if (!opRand) { gezien.set(id, {}); continue; }
    }
    const k = { it, i: kand.length, vloer };
    gezien.set(id, k); if (it.id !== id) gezien.set(it.id, k); kand.push(k);
  }
  if (!kand.length) return null;
  // Vloeren (rijplaten, grondbescherming, stellingvloer …) liggen onder alles: wat erop staat wint.
  // Een kabel eindigt op zijn kast of generator: klik je op dat toestel, dan kies je het toestel, niet de kabel erop.
  const vlakIds = new Set(kand.filter((k) => k.it.geometrie?.type === 'Polygon').map((k) => k.it.id));
  const opToestel = (it) => { const s = it.velden?.stroom; return s?.rol === 'kabel' && (vlakIds.has(s.van) || vlakIds.has(String(s.naar || '').split('#')[0])); };
  const rang = (it, k) => {
    if (opToestel(it)) return 2.95;
    // Een parking of fietsstalling ligt helemaal onderaan: alles wat erop staat (ook rijplaten) wint bij het klikken.
    if (it.velden?.mob && it.geometrie?.type === 'Polygon') return 4;
    if (k.vloer) return 3;
    const t = it.geometrie?.type;
    if (t === 'Point') return 0;
    // Een deur of poort ligt óp haar hekkenlijn: die moet je kunnen aanklikken zonder de lijn te raken.
    if (t === 'Polygon' && it.parameters?.inLijn) return 0.5;
    // Een gebouwde stelling (brug, podium, camerastelling) is een lijn als anker, maar op de kaart een vlak waar
    // mensen en camera's op staan: wat erop staat wint, de stelling komt net boven de vloeren.
    // In een deellink (alleen kijken) is het omgekeerd: daar tik je op een brug om haar te bekijken, en moet ze winnen van
    // de lijnen en vlakken die eronder of erover lopen (parcours, hekken, doeken). Enkel punten gaan nog voor.
    if (t === 'LineString' && it.velden?.stelling?.vakken && Object.keys(it.velden.stelling.vakken).length) return stellingEerst ? 0.4 : 2.9;
    if (t === 'LineString') return 1;
    return 2;
  };
  kand.sort((a, b) => rang(a.it, a) - rang(b.it, b) || (rang(a.it, a) >= 2 && rang(a.it, a) < 2.9 ? opp(a.it.geometrie) - opp(b.it.geometrie) : 0) || a.i - b.i);
  return kand[0].it;
}
