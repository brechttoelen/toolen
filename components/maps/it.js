// IT: netwerkboxen met hun access points (AP's) en camera's, en de netwerkkabels ernaartoe.
// Alles zijn gewone items met velden.it.soort:
//   'box'    punt: de netwerkbox (centraal, zoals een stroompunt). velden.it: { nr, status: 'bevestigd'|'optie', leverancier, opmerking }
//   'ap'     punt: één access point
//   'aplijn' lijn: AP's om de velden.it.om meter langs de lijn (bv. een cateringlijn)
//   'camera' punt: een camera. velden.it: { richting (graden), status }
//   'kabel'  lijn: netwerkkabel van de box naar een AP of camera
// Wat bij welke box hoort volgt uit velden.it.box, anders de dichtstbijzijnde box.
// Een box is ook een stroomverbruiker (velden.stroom), zodat hij in de werkplek Stroom bij zijn stroompunt staat.
import * as turf from '@turf/turf';

export const IT_SOORTEN = ['box', 'ap', 'aplijn', 'camera', 'kabel'];
export const IT_KLEUR = '#0F766E';
export const AP_OM = 20; // m tussen twee AP's langs een lijn
export const STATUS = [['bevestigd', 'Bevestigd'], ['optie', 'Optie']];
const M = { units: 'meters' };

export const itSoort = (it) => (IT_SOORTEN.includes(it?.velden?.it?.soort) ? it.velden.it.soort : null);
export const isIt = (it) => !!itSoort(it);
export const isBox = (it) => itSoort(it) === 'box' && it.geometrie?.type === 'Point';

export function lengteM(geom) {
  try { return geom?.type === 'LineString' ? turf.length(turf.lineString(geom.coordinates), M) : 0; } catch { return 0; }
}
// Aantal AP's op een lijn: één aan het begin en dan om de `om` meter, het einde inbegrepen.
export function apsOpLijn(it) {
  const om = Number(it.velden?.it?.om) > 0 ? Number(it.velden.it.om) : AP_OM;
  const l = lengteM(it.geometrie);
  return l > 0 ? Math.floor(l / om) + 1 : 0;
}
// De punten van die AP's (om ze op de kaart te tonen).
export function apPunten(it) {
  const om = Number(it.velden?.it?.om) > 0 ? Number(it.velden.it.om) : AP_OM;
  try {
    const lijn = turf.lineString(it.geometrie.coordinates); const l = turf.length(lijn, M); const uit = [];
    for (let d = 0; d <= l + 0.01; d += om) uit.push(turf.along(lijn, Math.min(d, l), M).geometry.coordinates);
    return uit;
  } catch { return []; }
}

function ankerVan(it) {
  const g = it.geometrie;
  if (g?.type === 'Point') return g.coordinates;
  if (g?.type === 'LineString' && g.coordinates.length) return g.coordinates[0];
  return null;
}

// Per box wat eraan hangt, plus totalen. Volgorde van de boxen: nummer, dan naam.
export function itBerekening(items = []) {
  const zicht = items.filter((i) => i && !i.verborgen && i.geometrie && !i.velden?.binnen && isIt(i));
  const boxen = zicht.filter(isBox);
  const perBox = new Map(boxen.map((b) => [b.id, { box: b, aps: 0, apItems: [], cams: [], kabel: 0, kabels: [] }]));
  const zonder = { aps: 0, apItems: [], cams: [], kabel: 0, kabels: [] };
  const kiesBox = (it) => {
    const eigen = it.velden?.it?.box;
    if (eigen && perBox.has(eigen)) return perBox.get(eigen);
    const p = ankerVan(it); if (!p || !boxen.length) return zonder;
    let best = null; let d = Infinity;
    for (const b of boxen) { const x = turf.distance(p, b.geometrie.coordinates, M); if (x < d) { d = x; best = b; } }
    // Bij een kabel telt ook het andere uiteinde: dicht bij een box is dat de box.
    if (itSoort(it) === 'kabel') {
      const q = it.geometrie.coordinates[it.geometrie.coordinates.length - 1];
      for (const b of boxen) { const x = turf.distance(q, b.geometrie.coordinates, M); if (x < d) { d = x; best = b; } }
    }
    return best ? perBox.get(best.id) : zonder;
  };
  for (const it of zicht) {
    const s = itSoort(it); if (s === 'box') continue;
    const g = kiesBox(it);
    if (s === 'ap') { g.aps += 1; g.apItems.push(it); }
    if (s === 'aplijn') { g.aps += apsOpLijn(it); g.apItems.push(it); }
    if (s === 'camera') g.cams.push(it);
    if (s === 'kabel') { g.kabel += lengteM(it.geometrie); g.kabels.push(it); }
  }
  const lijst = [...perBox.values()].map((g) => ({
    ...g, id: g.box.id, nr: g.box.velden?.it?.nr ?? null, naam: g.box.naam || 'Netwerkbox',
    status: g.box.velden?.it?.status === 'optie' ? 'optie' : 'bevestigd', leverancier: g.box.velden?.it?.leverancier || '',
    opmerking: g.box.velden?.it?.opmerking || '', kabel: Math.round(g.kabel + (Number(g.box.velden?.it?.kabel_m) || 0)),
    camOptie: g.cams.filter((c) => c.velden?.it?.status === 'optie').length,
  })).sort((a, b) => (Number(a.nr) || 999) - (Number(b.nr) || 999) || a.naam.localeCompare(b.naam, 'nl'));
  const camAlle = lijst.reduce((t, b) => t + b.cams.length, 0) + zonder.cams.length;
  const camOptie = lijst.reduce((t, b) => t + b.camOptie, 0) + zonder.cams.filter((c) => c.velden?.it?.status === 'optie').length;
  return {
    boxen: lijst, zonder,
    totaal: { boxen: lijst.length, aps: lijst.reduce((t, b) => t + b.aps, 0) + zonder.aps, cams: camAlle - camOptie, camOptie, kabel: lijst.reduce((t, b) => t + b.kabel, 0) + Math.round(zonder.kabel) },
  };
}

export const itCijfers = (r) => [`${r.totaal.boxen} ${r.totaal.boxen === 1 ? 'netwerkbox' : 'netwerkboxen'}`, `${r.totaal.aps} AP's`, `${r.totaal.cams} camera's${r.totaal.camOptie ? ` + ${r.totaal.camOptie} optie` : ''}`, r.totaal.kabel ? `${r.totaal.kabel} m kabel` : null].filter(Boolean).join(' · ');
