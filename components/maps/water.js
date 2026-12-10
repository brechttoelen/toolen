// Water: darmen van een hydrant of tappunt (vaste aansluiting) naar verbruikers, eventueel via een verdeler.
// Een darm is een lijn met velden.water.darm; een verdeler een punt met velden.water.verdeler (aantal uitgangen).
// Wat waar aan hangt volgt uit de tekening: een uiteinde van een darm hoort bij het waterpunt, de verdeler of het
// element waar het tegen ligt. Verbruik (m³/u) staat op de verbruiker: velden.water.verbruik.
import * as turf from '@turf/turf';
import { WATER_SOORTEN } from './vasteAansluitingen';

export const DARM_STUK = 20; // m per darm
export const DARM_SPELING = 1.1; // 10 % extra lengte
export const DARM_MAX = 80; // m op één uitgang voor je best een dikkere darm of een tweede uitgang neemt
const BIJ_PUNT = 6; const BIJ_VERBRUIKER = 4; // m: hoe dicht een uiteinde moet liggen

export const isDarm = (it) => !!it?.velden?.water?.darm && it.geometrie?.type === 'LineString';
export const isVerdeler = (it) => !!it?.velden?.water?.verdeler && it.geometrie?.type === 'Point';
export const isWaterpunt = (v) => !!v && v.actief !== false && v.geometrie?.type === 'Point' && (WATER_SOORTEN.has(v.soort) || !!v.water);
export const darmStuks = (meter) => (meter > 0 ? Math.ceil((meter * DARM_SPELING) / DARM_STUK) : 0);
const M = { units: 'meters' };

function afstandTot(p, geom) {
  try {
    if (geom.type === 'Point') return turf.distance(p, geom.coordinates, M);
    if (geom.type === 'Polygon') return turf.booleanPointInPolygon(p, geom) ? 0 : turf.pointToLineDistance(p, turf.lineString(geom.coordinates[0]), M);
    if (geom.type === 'LineString') return turf.pointToLineDistance(p, geom, M);
  } catch { /* ongeldige vorm */ }
  return Infinity;
}

export const AANVRAAG = [['', 'Nog aan te vragen'], ['aangevraagd', 'Aangevraagd'], ['goedgekeurd', 'Goedgekeurd']];
export const AFVOER = [['', 'Niet ingevuld'], ['riool', 'Riool'], ['tank', 'Opvangtank'], ['geen', 'Geen afvoer nodig']];
// Lijnen waar verkeer of publiek over gaat (routes van Mobiliteit, omleidingen): een darm die erover loopt, vraagt een slangenbrug.
const isWeg = (it) => it.geometrie?.type === 'LineString' && !it.velden?.water && (!!it.velden?.mob || it.velden?.verkeer?.soort === 'omleiding' || !!it.parameters?.route);

// inst = plan.instellingen.water: { punten: { [id van het waterpunt]: { aanvraag, debiet (m³/u), van, tot (datums), opmerking } } }
export function waterBerekening({ items = [], vast = [], elementenMap = new Map(), inst = null } = {}) {
  const zicht = items.filter((i) => i && !i.verborgen && i.geometrie && !i.velden?.binnen);
  const darmItems = zicht.filter(isDarm);
  const leeg = { darmen: [], punten: [], verdelers: [], meldingen: [], stuklijst: [], perItem: new Map(), totaal: 0, afvoer: [] };
  if (!darmItems.length) return leeg;
  const bronnen = vast.filter(isWaterpunt); const verdelers = zicht.filter(isVerdeler);
  // Verbruikers: elementen en vlakken (geen lijnen: hekken, kabels en andere darmen liggen overal langs).
  const kand = zicht.filter((i) => !isDarm(i) && !isVerdeler(i) && i.geometrie.type !== 'LineString' && (i.element_id || i.velden?.water));
  const knoop = (p) => {
    let best = null;
    for (const v of bronnen) { const d = afstandTot(p, v.geometrie); if (d <= BIJ_PUNT && (!best || d < best.d)) best = { soort: 'bron', id: `va:${v.id}`, va: v, d }; }
    for (const v of verdelers) { const d = afstandTot(p, v.geometrie); if (d <= BIJ_PUNT && (!best || d < best.d)) best = { soort: 'verdeler', id: v.id, it: v, d }; }
    if (best) return best;
    for (const v of kand) { const d = afstandTot(p, v.geometrie); if (d <= BIJ_VERBRUIKER && (!best || d < best.d)) best = { soort: 'verbruiker', id: v.id, it: v, d }; }
    return best;
  };
  const wegen = zicht.filter(isWeg);
  const darmen = darmItems.map((it) => {
    const c = it.geometrie.coordinates; let lengte = 0; try { lengte = turf.length(it.geometrie, M); } catch { /* */ }
    // Slangenbruggen: wat je zelf opgaf, of minstens één per route die de darm kruist.
    const kruist = []; for (const w of wegen) { try { if (turf.lineIntersect(it.geometrie, w.geometrie).features.length) kruist.push(w.naam || 'een route'); } catch { /* */ } }
    const zelf = Number(it.velden.water.bruggen) || 0;
    return { it, lengte, stuks: darmStuks(lengte), a: knoop(c[0]), b: knoop(c[c.length - 1]), kruist, bruggen: Math.max(zelf, kruist.length), bruggenZelf: zelf };
  });
  // Vanuit elk waterpunt de boom volgen: via verdelers verder, tot bij de verbruikers.
  const buren = new Map();
  const leg = (x, y, d) => { if (!buren.has(x.id)) buren.set(x.id, []); buren.get(x.id).push({ naar: y, d }); };
  for (const d of darmen) if (d.a && d.b && d.a.id !== d.b.id) { leg(d.a, d.b, d); leg(d.b, d.a, d); }
  const perItem = new Map(); const meldingen = []; const punten = [];
  const naamVan = (k) => (k.va ? k.va.naam : k.it.naam || elementenMap.get(k.it.element_id)?.naam || 'Item');
  for (const v of bronnen) {
    const start = `va:${v.id}`; if (!buren.has(start)) continue;
    const gezien = new Set([start]); const rij = [{ id: start, lengte: 0, pad: [] }]; const verbruikers = []; const gebruikt = new Set();
    while (rij.length) {
      const nu = rij.shift();
      for (const { naar, d } of buren.get(nu.id) || []) {
        if (gezien.has(naar.id)) continue; gezien.add(naar.id); gebruikt.add(d);
        const stap = { id: naar.id, lengte: nu.lengte + d.lengte, pad: [...nu.pad, d.it.id] };
        d.bron = v; d.van = nu.id === start ? v.naam : naamVan({ it: zicht.find((x) => x.id === nu.id) || {} }); d.naar = naamVan(naar);
        if (naar.soort === 'verbruiker') {
          const verbruik = Number(naar.it.velden?.water?.verbruik) || 0;
          verbruikers.push({ it: naar.it, naam: naamVan(naar), lengte: stap.lengte, darmIds: stap.pad, verbruik });
          perItem.set(naar.it.id, { bron: v, lengte: stap.lengte, darmIds: stap.pad, verbruik, afvoer: naar.it.velden?.water?.afvoer || '' });
          if (stap.lengte > DARM_MAX) meldingen.push({ soort: 'let-op', ids: [naar.it.id], tekst: `${naamVan(naar)}: ${Math.round(stap.lengte)} m darm vanaf ${v.naam}. Reken op drukverlies; een dikkere darm of een tweede uitgang helpt.` });
        } else if (naar.soort === 'verdeler') rij.push(stap);
      }
    }
    const lengte = [...gebruikt].reduce((t, d) => t + d.lengte, 0);
    const pi = inst?.punten?.[v.id] || {}; const debiet = Number(pi.debiet) || 0; const gevraagd = verbruikers.reduce((t, x) => t + x.verbruik, 0);
    punten.push({ va: v, verbruikers: verbruikers.sort((a, b) => a.naam.localeCompare(b.naam, 'nl')), lengte, gevraagd, debiet, aanvraag: pi.aanvraag || '', van: pi.van || '', tot: pi.tot || '', opmerking: pi.opmerking || '', darmen: [...gebruikt] });
    if (v.soort === 'hydrant' && !pi.aanvraag) meldingen.push({ soort: 'let-op', ids: [], va: v.id, tekst: `${v.naam || 'Hydrant'}: gebruik nog aanvragen bij de waterbeheerder, met standpijp en teller.` });
    if (debiet > 0 && gevraagd > debiet + 1e-9) meldingen.push({ soort: 'fout', ids: verbruikers.map((x) => x.it.id), va: v.id, tekst: `${v.naam || 'Waterpunt'}: ${String(Math.round(gevraagd * 10) / 10).replace('.', ',')} m³/u gevraagd, ${String(debiet).replace('.', ',')} m³/u beschikbaar.` });
  }
  for (const d of darmen) {
    if (!d.a || !d.b) meldingen.push({ soort: 'fout', ids: [d.it.id], tekst: `${d.it.naam || 'Waterdarm'}: ${!d.a && !d.b ? 'beide uiteinden liggen' : 'een uiteinde ligt'} nergens tegen. Leg het tegen een waterpunt, een verdeler of de verbruiker.` });
    else if (!d.bron) meldingen.push({ soort: 'fout', ids: [d.it.id], tekst: `${d.it.naam || 'Waterdarm'}: hangt niet aan een hydrant of tappunt.` });
    if (d.kruist.length > d.bruggenZelf) meldingen.push({ soort: 'let-op', ids: [d.it.id], tekst: `${d.it.naam || 'Waterdarm'} kruist ${[...new Set(d.kruist)].join(', ')}: slangenbrug voorzien.` });
    perItem.set(d.it.id, { darm: d });
  }
  for (const v of verdelers) {
    const n = (buren.get(v.id) || []).length; const uit = Number(v.velden.water.verdeler) || 3;
    if (n - 1 > uit) meldingen.push({ soort: 'fout', ids: [v.id], tekst: `${v.naam || 'Verdeler'}: ${n - 1} darmen op ${uit} uitgangen.` });
  }
  // Afvoer per verbruiker (ook zonder darm): riool, opvangtank met ledigen, of niet nodig.
  const afvoer = zicht.filter((i) => !isDarm(i) && !isVerdeler(i) && (i.velden?.water?.afvoer || perItem.get(i.id)?.bron)).map((i) => ({ it: i, naam: i.naam || elementenMap.get(i.element_id)?.naam || 'Item', afvoer: i.velden?.water?.afvoer || '', tank: Number(i.velden?.water?.tank) || 0, ledigen: i.velden?.water?.ledigen || '' }));
  for (const x of afvoer) if (!x.afvoer && perItem.get(x.it.id)?.bron) meldingen.push({ soort: 'let-op', ids: [x.it.id], tekst: `${x.naam}: afvoer nog niet ingevuld.` });
  const totaal = darmen.reduce((t, d) => t + d.lengte, 0);
  const stuklijst = [
    { naam: `Waterdarm ${DARM_STUK} m`, aantal: darmen.reduce((t, d) => t + d.stuks, 0), uitleg: `${Math.round(totaal)} m + 10 % speling` },
    { naam: 'Standpijp met teller', aantal: punten.filter((p) => p.va.soort === 'hydrant').length, uitleg: 'Per hydrant in gebruik' },
    { naam: 'Verdeler', aantal: verdelers.length, uitleg: '' },
    { naam: 'Slangenbrug', aantal: darmen.reduce((t, d) => t + d.bruggen, 0), uitleg: 'Oversteek van een rijweg of looppad' },
    { naam: 'Opvangtank', aantal: afvoer.filter((x) => x.afvoer === 'tank').length, uitleg: afvoer.filter((x) => x.afvoer === 'tank').map((x) => x.naam).join(', ') },
  ].filter((r) => r.aantal > 0);
  return { darmen, punten, verdelers, meldingen, stuklijst, perItem, totaal, afvoer };
}
