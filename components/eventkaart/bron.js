// Kaartgegevens als vector: GRB (Digitaal Vlaanderen) voor gebouwen, wegen, spoor en water, en OpenFreeMap
// (OpenStreetMap) voor zee, strand, groen en alles buiten Vlaanderen. Beide laten opvragen vanuit de browser toe.
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';

const GRB = 'https://geo.api.vlaanderen.be/GRB/ogc/features/collections';
const OFM = 'https://tiles.openfreemap.org/planet';
const CACHE = 'eventkaart-bron-v1'; const BEWAAR_MS = 14 * 864e5;
export const VLAANDEREN = [2.53, 50.67, 5.93, 51.51];
export const inVlaanderenBox = ([a, b, c, d]) => a >= VLAANDEREN[0] && b >= VLAANDEREN[1] && c <= VLAANDEREN[2] && d <= VLAANDEREN[3];

// Ophalen met een bewaarde kopie (twee weken); valt de dienst weg, dan een oudere kopie.
async function haal(url, soort, signal) {
  const c = typeof caches !== 'undefined' ? await caches.open(CACHE).catch(() => null) : null; const oud = c ? await c.match(url).catch(() => null) : null;
  const vers = oud && Date.now() - Number(oud.headers.get('x-tijd') || 0) < BEWAAR_MS;
  if (vers) return soort === 'json' ? oud.json() : oud.arrayBuffer();
  for (let poging = 0; ; poging++) {
    try {
      const r = await fetch(url, { signal }); if (r.status === 404 || r.status === 204) return null; if (!r.ok) throw new Error(`${new URL(url).hostname} antwoordt met ${r.status}`);
      const buf = await r.arrayBuffer(); if (c) c.put(url, new Response(buf.slice(0), { headers: { 'x-tijd': String(Date.now()) } })).catch(() => {});
      return soort === 'json' ? JSON.parse(new TextDecoder().decode(buf)) : buf;
    } catch (e) { if (signal?.aborted) throw e; if (poging < 2) { await new Promise((ok) => setTimeout(ok, 600 * (poging + 1))); continue; } if (oud) return soort === 'json' ? oud.json() : oud.arrayBuffer(); throw e; }
  }
}
export async function grbLaag(naam, bbox, signal) {
  const uit = []; let url = `${GRB}/${naam}/items?f=application/json&bbox=${bbox.map((v) => v.toFixed(5)).join(',')}&limit=1000`;
  for (let n = 0; url && n < 60; n++) { const j = await haal(url, 'json', signal); if (!j) break; uit.push(...(j.features || [])); url = j.features?.length ? (j.links || []).find((l) => l.rel === 'next')?.href || null : null; }
  return uit.filter((f) => f.geometry).map((f) => ({ g: f.geometry, p: f.properties || {} }));
}
const tegelX = (lng, n) => Math.floor(((lng + 180) / 360) * n);
const tegelY = (lat, n) => { const r = (lat * Math.PI) / 180; return Math.floor(((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * n); };
export async function osmTegels(bbox, signal) {
  const t = await haal(OFM, 'json', signal); const sjabloon = t?.tiles?.[0]; if (!sjabloon) throw new Error('De kaartgegevens van OpenFreeMap zijn niet bereikbaar'); const z = Math.min(14, t.maxzoom || 14); const n = 2 ** z;
  const lijst = []; for (let x = tegelX(bbox[0], n); x <= tegelX(bbox[2], n); x++) for (let y = tegelY(bbox[3], n); y <= tegelY(bbox[1], n); y++) lijst.push([x, y]);
  if (lijst.length > 120) throw new Error('Het gebied is te groot voor deze schaal. Kies een kleinere uitsnede.');
  const uit = { water: [], landcover: [], landuse: [], park: [], transportation: [], building: [], poi: [], transportation_name: [] };
  await Promise.all(lijst.map(async ([x, y]) => {
    const buf = await haal(sjabloon.replace('{z}', z).replace('{x}', x).replace('{y}', y), 'buf', signal); if (!buf || !buf.byteLength) return; const vt = new VectorTile(new PbfReader(new Uint8Array(buf)));
    for (const naam of Object.keys(uit)) { const l = vt.layers[naam]; if (!l) continue; for (let i = 0; i < l.length; i++) { const f = l.feature(i); const gj = f.toGeoJSON(x, y, z); uit[naam].push({ g: gj.geometry, p: f.properties }); } }
  }));
  return uit;
}
// Alles voor een gebied. bron: 'auto' (GRB in Vlaanderen, anders OSM), 'grb' of 'osm'.
export async function haalBronnen(bbox, { bron = 'auto', signal, stap = () => {} } = {}) {
  stap('Zee, strand en groen ophalen'); const osm = await osmTegels(bbox, signal); let grb = null; const meldingen = [];
  if (bron !== 'osm' && (bron === 'grb' || inVlaanderenBox(bbox))) {
    stap('Gebouwen en wegen ophalen');
    try {
      const [GBG, KNW, WBN, SBN, weg] = await Promise.all(['GBG', 'KNW', 'WBN', 'SBN', 'Wegsegment'].map((n) => grbLaag(n, bbox, signal)));
      if (GBG.length + WBN.length) grb = { GBG, KNW, WBN, SBN, weg };
    } catch (e) { if (signal?.aborted) throw e; meldingen.push('Het GRB van Vlaanderen is niet bereikbaar; gebouwen en wegen komen uit OpenStreetMap.'); }
  }
  return { osm, grb, meldingen };
}
