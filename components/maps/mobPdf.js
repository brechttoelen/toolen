'use client';

// Mobiliteits-PDF (A4 staand): een overzichtsblad, per zone een blad met kaart en haar parkings, per parking een
// eigen blad met luchtfoto, dagen, bereikbaarheid en materiaal met leverancier, en materiaallijsten per leverancier
// (per zone en voor het hele plan). De kaartjes komen van een onzichtbare kaart met dezelfde ondergrond als het plan.
import * as maplibregl from 'maplibre-gl';
import './kaartwerker';
import { jsPDF } from 'jspdf';
import './pdfNaam';
import { basisStijl, registreerProtocollen, bronvermelding } from './ondergronden';
import { kader as bbox, middelpunt } from './geo';
import { mobBerekening, mobVan, teltAls, isTbc, zoneFocus } from './mobiliteit';
import { herkomstVan } from './stijl';
import { routeBeschrijving, afstandTekst } from './routeBeschrijving';

const W = 210; const H = 297; const M = 12; const B = W - 2 * M; // blad, marge en bruikbare breedte in mm
const PX = 7; // kaartpixels per mm
const g0 = (x) => Number(x || 0).toLocaleString('nl-BE', { maximumFractionDigits: 0 });
const EENHEID = { wagens: 'Plaatsen', fietsen: 'Fietsen', bussen: 'Bussen', campers: 'Campers' };
const rgb = (hex) => { const h = String(hex || '#686D76').replace('#', ''); const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0'); return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) || 0); };
const km1 = (v) => Number(v || 0).toLocaleString('nl-BE', { maximumFractionDigits: 1 });
const hoofdletter = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : '');
const GRIJS = [91, 100, 114]; const LIJN = [208, 213, 221]; const ZWART = [16, 24, 40];

// Wachten tot de kaart echt klaar is: alle tegels van het nieuwe kader binnen en drie keer na elkaar stil. Eén keer
// "idle" volstaat niet: vlak na het verleggen van het kader meldt de kaart zich nog even klaar met de oude tegels,
// en dan staan er vlakken in een andere scherpte of tint op de foto.
async function wachtKlaar(map, ms = 30000) {
  const slaap = (t) => new Promise((ok) => setTimeout(ok, t));
  const t0 = Date.now(); let goed = 0;
  await slaap(250);
  while (Date.now() - t0 < ms) {
    if (map.loaded() && map.areTilesLoaded() && !(map.isMoving && map.isMoving())) { goed += 1; if (goed >= 3) return true; } else goed = 0;
    await slaap(250);
  }
  return false;
}

// Eén onzichtbare kaart voor alle kaartjes: per blad andere vormen erop, ander kader, en een beeld nemen.
async function kaartMaker(ondergrond, centrum) {
  registreerProtocollen();
  const doos = document.createElement('div');
  Object.assign(doos.style, { position: 'fixed', left: '-100000px', top: '0', width: `${B * PX}px`, height: `${100 * PX}px` });
  document.body.appendChild(doos);
  const map = new maplibregl.Map({ container: doos, style: basisStijl(ondergrond), center: centrum, zoom: 15, interactive: false, pixelRatio: 1, preserveDrawingBuffer: true, attributionControl: false, fadeDuration: 0 });
  await new Promise((ok) => { const t = setTimeout(ok, 15000); const klaar = () => { clearTimeout(t); ok(); }; if (map.isStyleLoaded()) klaar(); else map.once('style.load', klaar); });
  map.addSource('mob', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  const is = (s) => ['==', ['get', 'soort'], s];
  map.addLayer({ id: 'mob-event', type: 'fill', source: 'mob', filter: is('event'), paint: { 'fill-color': '#ffffff', 'fill-opacity': 0.18 } });
  map.addLayer({ id: 'mob-event-l', type: 'line', source: 'mob', filter: is('event'), paint: { 'line-color': '#ffffff', 'line-width': 2.5, 'line-dasharray': [3, 2] } });
  map.addLayer({ id: 'mob-lijn-rand', type: 'line', source: 'mob', filter: ['in', ['get', 'soort'], ['literal', ['route', 'shuttle']]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 7 } });
  map.addLayer({ id: 'mob-route', type: 'line', source: 'mob', filter: is('route'), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'kleur'], 'line-width': 4 } });
  map.addLayer({ id: 'mob-shuttle', type: 'line', source: 'mob', filter: is('shuttle'), paint: { 'line-color': ['get', 'kleur'], 'line-width': 4, 'line-dasharray': [2, 1.5] } });
  // Wandel- en fietsroutes naar de site: groen gestippeld (te voet) en paars gestreept (fiets).
  map.addLayer({ id: 'mob-loop-rand', type: 'line', source: 'mob', filter: ['in', ['get', 'soort'], ['literal', ['voet', 'fiets']]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 6 } });
  map.addLayer({ id: 'mob-voet', type: 'line', source: 'mob', filter: is('voet'), layout: { 'line-cap': 'round' }, paint: { 'line-color': '#15803D', 'line-width': 3.5, 'line-dasharray': [0.2, 2] } });
  map.addLayer({ id: 'mob-fiets', type: 'line', source: 'mob', filter: is('fiets'), paint: { 'line-color': '#7C3AED', 'line-width': 3.5, 'line-dasharray': [3, 2] } });
  map.addLayer({ id: 'mob-vlak', type: 'fill', source: 'mob', filter: ['in', ['get', 'soort'], ['literal', ['vlak', 'tbc', 'licht']]], paint: { 'fill-color': ['get', 'kleur'], 'fill-opacity': ['match', ['get', 'soort'], 'vlak', 0.5, 'tbc', 0.25, 0.2] } });
  map.addLayer({ id: 'mob-vlak-l', type: 'line', source: 'mob', filter: ['in', ['get', 'soort'], ['literal', ['vlak', 'tbc']]], paint: { 'line-color': '#ffffff', 'line-width': 2 } });
  return {
    map,
    // Vormen zetten, het kader kiezen en het beeld nemen. Geeft { beeld, w, h } in mm terug, of null.
    async beeld(features, kader, hoogteMm, { maxZoom = 18, rand = 60 } = {}) {
      doos.style.height = `${hoogteMm * PX}px`; map.resize();
      map.getSource('mob').setData({ type: 'FeatureCollection', features });
      if (kader) { if (kader[0] === kader[2] && kader[1] === kader[3]) map.jumpTo({ center: [kader[0], kader[1]], zoom: 17 }); else map.fitBounds([[kader[0], kader[1]], [kader[2], kader[3]]], { padding: rand, maxZoom, duration: 0 }); }
      await wachtKlaar(map);
      try { return map.getCanvas().toDataURL('image/jpeg', 0.82); } catch { return null; }
    },
    punt(lngLat, x0, y0) { const q = map.project(lngLat); return [x0 + q.x / PX, y0 + q.y / PX]; },
    weg() { map.remove(); doos.remove(); },
  };
}

export async function mobiliteitPdf({ plan, items, lagenMap, elementenMap, contact = false, routes = false, voortgang = () => {}, stap = () => {} }) {
  const r = mobBerekening({ plan, items, lagenMap, elementenMap });
  if (!r.parkings.length) throw new Error('Er zijn nog geen parkings in dit plan.');
  const dagen = (r.inst.dagen || []).map((d) => ({ ...d, r: mobBerekening({ plan, items, lagenMap, elementenMap, dag: d.id }) }));
  const meldingen = [];
  const kleurVan = (gid) => r.groepen.find((x) => x.id === gid)?.kleur || '#98A2B3';
  const som = (xs) => xs.reduce((t, q) => t + (q.plaatsen || 0), 0);
  const wagens = (xs) => xs.filter((q) => teltAls(q) === 'wagens');
  const vast = (xs) => xs.filter((q) => !isTbc(q));
  const plaats = (q) => (q.dicht ? 'Dicht' : `${q.bron === 'geschat' ? '± ' : ''}${g0(q.plaatsen)}`);
  const opDag = (p, d) => d.r.parkingVan.get(p.it.id) || p;
  const zones = [...r.groepen.map((g) => ({ ...g, kleur: g.kleur || '#686D76' })), ...(r.zonderGroep.length ? [{ id: '', naam: 'Zonder zone', kleur: '#98A2B3', afrit: '', parkings: r.zonderGroep, routes: [], shuttles: [], haltes: [], zones: [] }] : [])].filter((g) => g.parkings.length);
  const itemVan = new Map(items.map((i) => [i.id, i]));
  const leverancierVan = (m) => { const s = [...new Set((m.ids || []).map((id) => herkomstVan(itemVan.get(id), m.el)).filter(Boolean))]; return s.join(' / ') || '—'; };
  const alleGeo = r.parkings.flatMap((p) => p.delen.map((d) => d.it.geometrie)).filter(Boolean);
  const kb = bbox(alleGeo) || [3, 51, 3.01, 51.01];
  const centrum = [(kb[0] + kb[2]) / 2, (kb[1] + kb[3]) / 2];
  const og = 'luchtfoto';

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const tk = (c) => doc.setTextColor(c[0], c[1], c[2]);
  const tekst = (t, x, y, { maat = 9, vet = false, kleur = ZWART, rechts = false, breed = null } = {}) => {
    doc.setFont('helvetica', vet ? 'bold' : 'normal'); doc.setFontSize(maat); tk(kleur);
    let s = String(t ?? '');
    if (breed && doc.getTextWidth(s) > breed) { while (s.length > 1 && doc.getTextWidth(`${s}…`) > breed) s = s.slice(0, -1); s = `${s}…`; }
    doc.text(s, x, y, rechts ? { align: 'right' } : undefined);
  };
  const lijn = (x1, y1, x2, y2, kleur = LIJN, dik = 0.2) => { doc.setDrawColor(kleur[0], kleur[1], kleur[2]); doc.setLineWidth(dik); doc.line(x1, y1, x2, y2); };
  const vlak = (x, y, w, h, kleur) => { const c = Array.isArray(kleur) ? kleur : rgb(kleur); doc.setFillColor(c[0], c[1], c[2]); doc.rect(x, y, w, h, 'F'); };
  const kop = () => {
    tekst(`${plan.naam} · Mobiliteitsplan`, M, M + 3, { maat: 8.5, vet: true });
    tekst([plan.editie_naam, plan.locatie].filter(Boolean).join(' · '), W - M, M + 3, { maat: 8, kleur: GRIJS, rechts: true, breed: 100 });
    lijn(M, M + 5.5, W - M, M + 5.5, ZWART, 0.3);
    return M + 12;
  };
  let eerste = true; let teller = 0;
  // Elk nieuw blad meldt de voortgang (blad x van ongeveer n) aan wie de export toont.
  const verwacht = 2 + zones.reduce((t, g) => t + 2 + g.parkings.length + (routes ? (g.routes || []).length + (g.shuttles || []).length : 0), 0);
  const blad = () => { if (eerste) eerste = false; else doc.addPage(); stap(Math.min(teller, verwacht - 1), verwacht, `Blad ${teller + 1}`); teller += 1; return kop(); };
  // Label op een kaart: wit vakje met de zonekleur als lijn eronder. Staat er op die plek al een label, dan schuift
  // het opzij (rechts, links, onder, boven) tot het vrij staat.
  let bezet = [];
  const etiket = (x, y, t, kleur, { vet = true, midden = true } = {}) => {
    doc.setFont('helvetica', vet ? 'bold' : 'normal'); doc.setFontSize(7.5);
    const w = doc.getTextWidth(String(t)) + 3; let x0 = midden ? x - w / 2 : x;
    const raakt = (ax, ay) => bezet.some((b) => ax < b.x + b.w + 0.6 && ax + w + 0.6 > b.x && ay < b.y + 5.6 && ay + 5.6 > b.y);
    if (raakt(x0, y)) { for (const [dx, dy] of [[w + 1, 0], [-(w + 1), 0], [0, 6], [0, -6], [w + 1, 6], [-(w + 1), 6], [w + 1, -6], [-(w + 1), -6], [2 * (w + 1), 0], [0, 12]]) { if (!raakt(x0 + dx, y + dy)) { x0 += dx; y += dy; break; } } }
    bezet.push({ x: x0, y, w });
    vlak(x0, y - 2.6, w, 4.4, [255, 255, 255]); if (kleur) vlak(x0, y + 1.8, w, 0.9, kleur);
    tk(ZWART); doc.text(String(t), x0 + 1.5, y + 0.6);
  };
  // Tabel: kolommen [{ t, w, r }], rijen [{ c: [...], vet, grijs: [bool], balk, groep }]. Breekt zelf af op een nieuw blad.
  const tabel = (y, kol, rijen, { rh = 6.2 } = {}) => {
    // Kolomkoppen: een lange kop (de naam van een parking) breekt af over hoogstens drie regels, onderaan uitgelijnd.
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5);
    const koppen = kol.map((k) => doc.splitTextToSize(String(k.t), Math.max(4, k.w - 2.5)).slice(0, 3));
    const kh = Math.max(...koppen.map((l) => l.length)) * 3.2 + 2.4;
    const hoofd = (yy) => { let x = M; kol.forEach((k, i) => { const l = koppen[i]; l.forEach((regel, j) => tekst(regel, k.r ? x + k.w - 1.5 : x + 1.5, yy + kh - 1.6 - (l.length - 1 - j) * 3.2, { maat: 7.5, vet: true, kleur: GRIJS, rechts: !!k.r, breed: k.w - 2 })); x += k.w; }); lijn(M, yy + kh, M + B, yy + kh, ZWART, 0.45); return yy + kh; };
    y = hoofd(y);
    for (const rij of rijen) {
      if (y + rh > H - 16) { y = blad(); y = hoofd(y); }
      if (rij.groep) { vlak(M, y, B, rh, [242, 244, 247]); tekst(rij.groep, M + 1.5, y + rh - 2, { maat: 8.5, vet: true, breed: B - 3 }); lijn(M, y + rh, M + B, y + rh, ZWART, 0.25); y += rh; continue; }
      if (rij.balk) vlak(M, y, 1.8, rh, rij.balk);
      let x = M;
      const span = rij.span || 0; const spanW = span ? kol.slice(0, span).reduce((t, k) => t + k.w, 0) : 0;
      rij.c.forEach((c, i) => { if (span && i > 0 && i < span) { x += 0; return; } const k = span && i === 0 ? { ...kol[0], w: spanW } : kol[i]; const gr = rij.grijs?.[i] || c === 'Dicht' || c === '—'; tekst(c, k.r ? x + k.w - 1.5 : x + (i === 0 && rij.balk ? 3.4 : 1.5) + (i === 0 ? rij.inspring || 0 : 0), y + rh - 2, { maat: 8.5, vet: rij.vet || rij.vetKol?.includes(i), kleur: gr ? GRIJS : ZWART, rechts: !!k.r, breed: k.w - (i === 0 && rij.balk ? 5 : 2.5) }); x += k.w; });
      lijn(M, y + rh, M + B, y + rh, rij.vet ? ZWART : LIJN, rij.vet ? 0.45 : 0.2);
      y += rh;
    }
    return y;
  };
  const feiten = (y, paren, { kolommen = 2 } = {}) => {
    const lijst = paren.filter(([, v]) => v); const kw = B / kolommen;
    lijst.forEach(([k, v], i) => { const x = M + (i % kolommen) * kw; const yy = y + Math.floor(i / kolommen) * 5.4; tekst(k, x, yy + 3.6, { maat: 8, kleur: GRIJS }); tekst(v, x + 26, yy + 3.6, { maat: 8.5, vet: true, breed: kw - 29 }); });
    return y + Math.ceil(lijst.length / kolommen) * 5.4;
  };
  // De vormen voor een kaart: parkings (eigen kleur, TBC lichter), routes, shuttles en eventzones.
  const vormen = (parkings, { routes = r.routes, shuttles = [], loop = [], licht = [] } = {}) => {
    const f = [];
    for (const e of r.eventzones || []) f.push({ type: 'Feature', geometry: e.it.geometrie, properties: { soort: 'event' } });
    for (const x of routes) f.push({ type: 'Feature', geometry: x.it.geometrie, properties: { soort: 'route', kleur: kleurVan(x.groep) } });
    for (const x of shuttles) f.push({ type: 'Feature', geometry: x.it.geometrie, properties: { soort: 'shuttle', kleur: kleurVan(x.groep) } });
    for (const x of loop) f.push({ type: 'Feature', geometry: x.it.geometrie, properties: { soort: x.wijze === 'fiets' ? 'fiets' : 'voet' } });
    for (const p of licht) for (const d of p.delen) if (d.it.geometrie) f.push({ type: 'Feature', geometry: d.it.geometrie, properties: { soort: 'licht', kleur: kleurVan(p.groep) } });
    for (const p of parkings) for (const d of p.delen) if (d.it.geometrie) f.push({ type: 'Feature', geometry: d.it.geometrie, properties: { soort: isTbc(p) ? 'tbc' : 'vlak', kleur: kleurVan(p.groep) } });
    return f;
  };
  const kaartVak = (y, h, beeld) => {
    bezet = [];
    if (beeld) doc.addImage(beeld, 'JPEG', M, y, B, h, undefined, 'FAST'); else { vlak(M, y, B, h, [238, 242, 234]); if (!meldingen.length) meldingen.push('De luchtfoto kon niet in de PDF: de kaartjes zijn zonder ondergrond.'); }
    doc.setDrawColor(ZWART[0], ZWART[1], ZWART[2]); doc.setLineWidth(0.25); doc.rect(M, y, B, h);
  };
  const dagTotaal = (d, xs) => { const o = wagens(xs.map((p) => opDag(p, d)).filter((q) => !q.dicht)); return { n: som(vast(o)), tbc: som(o.filter(isTbc)), open: o.length }; };

  const km = await kaartMaker(og, centrum);
  try {
    // ---------- Blad 1: overzicht ----------
    voortgang('Mobiliteits-PDF: overzicht…');
    let y = blad();
    tekst('Mobiliteitsplan: Overzicht', M, y + 6, { maat: 20, vet: true });
    tekst(`${zones.length} Zones · ${r.parkings.length} Parkings${dagen.length ? ` · ${dagen.length} Dagen` : ''}`, W - M, y + 6, { maat: 8.5, kleur: GRIJS, rechts: true });
    y += 11;
    if (dagen.length) {
      const bw = (B - (dagen.length - 1) * 3) / dagen.length;
      dagen.forEach((d, i) => { const t = dagTotaal(d, r.parkings); const x = M + i * (bw + 3); doc.setDrawColor(ZWART[0], ZWART[1], ZWART[2]); doc.setLineWidth(0.3); doc.rect(x, y, bw, 19); tekst(d.naam, x + 3, y + 5, { maat: 8.5, vet: true }); tekst(g0(t.n), x + 3, y + 12.5, { maat: 17, vet: true }); tekst(`${t.open} ${t.open === 1 ? 'Parking' : 'Parkings'} open${t.tbc ? ` · + ${g0(t.tbc)} TBC` : ''}`, x + 3, y + 17, { maat: 8, kleur: GRIJS, breed: bw - 6 }); });
      y += 23;
    }
    const kh1 = 78;
    kaartVak(y, kh1, await km.beeld(vormen(r.parkings), bbox([...alleGeo, ...r.routes.map((x) => x.it.geometrie)]) || kb, kh1, { maxZoom: 16 }));
    for (const g of zones) { const ps = g.parkings.filter((p) => p.pos); if (!ps.length) continue; const [x, yy] = km.punt([ps.reduce((t, p) => t + p.pos[0], 0) / ps.length, ps.reduce((t, p) => t + p.pos[1], 0) / ps.length], M, y); if (x > M + 6 && x < M + B - 6 && yy > y + 4 && yy < y + kh1 - 4) etiket(x, yy, g.naam, g.kleur); }
    for (const e of r.eventzones || []) { const [x, yy] = km.punt(middelpunt(e.it.geometrie), M, y); if (x > M + 8 && x < M + B - 8 && yy > y + 4 && yy < y + kh1 - 4) etiket(x, yy, e.naam, null); }
    tekst(bronvermelding(og, centrum) || '', M, y + kh1 + 3, { maat: 6, kleur: GRIJS, breed: B });
    y += kh1 + 6;
    const dk = dagen.length ? dagen.map((d) => ({ t: d.naam, w: 22, r: true })) : [{ t: 'Capaciteit', w: 26, r: true }];
    const vastB = B - dk.reduce((t, k) => t + k.w, 0);
    y = tabel(y, [{ t: 'Zone', w: vastB * 0.24 }, { t: 'Afrit snelweg', w: vastB * 0.36 }, { t: 'Type', w: vastB * 0.28 }, { t: 'Parkings', w: vastB * 0.12, r: true }, ...dk], [
      ...zones.map((g) => { const eenh = new Set(g.parkings.map((p) => teltAls(p))); const andere = eenh.size === 1 && !eenh.has('wagens') ? EENHEID[[...eenh][0]] : null; return { balk: g.kleur, vetKol: [0], c: [g.naam, hoofdletter(g.afrit) || '', andere || [...new Set(g.parkings.map((p) => p.mob.type).filter(Boolean))].join(', '), String(g.parkings.length), ...(dagen.length ? dagen.map((d) => { const o = g.parkings.map((p) => opDag(p, d)).filter((q) => !q.dicht); return o.length ? `${g0(som(vast(o)))}${som(o.filter(isTbc)) ? ` + ${g0(som(o.filter(isTbc)))}` : ''}` : 'Dicht'; }) : [g0(som(vast(g.parkings)))])] }; }),
      { vet: true, span: 4, c: ['Totaal wagens, bevestigd', '', '', '', ...(dagen.length ? dagen.map((d) => g0(dagTotaal(d, r.parkings).n)) : [g0(som(vast(wagens(r.parkings))))])] },
    ]);
    tekst('Een tweede getal na "+" is nog te bevestigen (TBC). Fietsen, bussen en campers tellen niet mee in het totaal voor wagens.', M, y + 5, { maat: 7.5, kleur: GRIJS, breed: B });

    // ---------- Per zone: zoneblad, parkingbladen, materiaal per leverancier ----------
    for (const g of zones) {
      voortgang(`Mobiliteits-PDF: zone ${g.naam}…`);
      const echte = r.groepen.find((x) => x.id === g.id);
      y = blad();
      vlak(M, y, 4, 13, g.kleur);
      tekst('Zone', M + 7, y + 4, { maat: 8, kleur: GRIJS }); tekst(g.naam, M + 7, y + 11.5, { maat: 20, vet: true, breed: 90 });
      dagen.slice().reverse().forEach((d, i) => { const o = g.parkings.map((p) => opDag(p, d)).filter((q) => !q.dicht); const x = W - M - 1.5 - i * 26; tekst(d.naam, x, y + 4, { maat: 8, kleur: GRIJS, rechts: true }); tekst(o.length ? g0(som(vast(o))) : 'Dicht', x, y + 11.5, { maat: 13, vet: true, kleur: o.length ? ZWART : GRIJS, rechts: true }); if (som(o.filter(isTbc))) tekst(`+ ${g0(som(o.filter(isTbc)))} TBC`, x, y + 15, { maat: 7, kleur: GRIJS, rechts: true }); });
      if (!dagen.length) { tekst(g0(som(vast(g.parkings))), W - M, y + 10.5, { maat: 15, vet: true, rechts: true }); }
      y += 18;
      const ingangen = [...new Set(g.parkings.map((p) => p.ingang?.naam).filter(Boolean))];
      y = feiten(y, [
        ['Afrit snelweg', hoofdletter(g.afrit)],
        ['Aanrijroute', (g.routes || []).map((x) => `${x.naam} · ${km1(x.km)} km`).join(', ')],
        ['Shuttle', (g.shuttles || []).map((x) => [x.naam, mobVan(x.it)?.uren, x.perUur ? `${g0(x.perUur)} p/u` : null].filter(Boolean).join(' · ')).join(', ')],
        ['Te voet of fiets', (g.looproutes || []).map((x) => `${x.naam} · ${x.wijze === 'fiets' ? 'fiets' : 'te voet'} ${km1(x.km)} km, ${x.minuten} min`).join('\n')],
        ['Opstappunten', [...new Set(g.parkings.map((p) => p.mob.opstap).filter(Boolean))].join(', ')],
        ['Ingang', ingangen.join(', ')],
      ]) + 3;
      const getekend = g.parkings.filter((p) => p.delen.some((d) => d.it.geometrie));
      if (getekend.length) {
        const kh = 88; const fo = echte ? zoneFocus(r, echte.id) : null;
        // Het kader volgt de parkings en haltes van de zone (met ruime rand); de hele aanrijroute staat op het overzicht.
        const geo = [...getekend.flatMap((p) => p.delen.map((d) => d.it.geometrie)), ...(g.haltes || []).map((x) => x.it.geometrie)].filter(Boolean);
        kaartVak(y, kh, await km.beeld(vormen(getekend, { routes: g.routes || [], shuttles: g.shuttles || [], loop: g.looproutes || [], licht: r.parkings.filter((p) => !g.parkings.includes(p)) }), bbox(geo), kh, { maxZoom: 17, rand: 110 }));
        g.parkings.forEach((p, i) => { if (!p.pos) return; const [x, yy] = km.punt(p.pos, M, y); if (x > M + 3 && x < M + B - 3 && yy > y + 3 && yy < y + kh - 3) etiket(x, yy, String(i + 1), g.kleur); });
        for (const x of (r.ingangen || []).filter((q) => !fo || fo.has(q.it.id))) { const [px, py] = km.punt(x.pos, M, y); if (px > M + 8 && px < M + B - 8 && py > y + 4 && py < y + kh - 4) etiket(px, py, x.naam, null, { vet: false }); }
        tekst(`Volle lijn: aanrijroute (volledig op het overzicht) · Streeplijn: shuttle${(g.looproutes || []).length ? ' · Groen gestippeld: te voet · Paars gestreept: fiets' : ''} · Lichter vlak: TBC of andere zone`, M, y + kh + 3.2, { maat: 7, kleur: GRIJS });
        y += kh + 6;
      }
      const dk2 = dagen.length ? dagen.map((d) => ({ t: d.naam, w: 26, r: true })) : [{ t: 'Capaciteit', w: 26, r: true }];
      const vb = B - dk2.reduce((t, k) => t + k.w, 0);
      y = tabel(y, [{ t: 'Nr', w: 8 }, { t: 'Parking', w: (vb - 8) * 0.38 }, { t: 'Type', w: (vb - 8) * 0.25 }, { t: 'Voor', w: (vb - 8) * 0.16 }, { t: 'Status', w: (vb - 8) * 0.21 }, ...dk2], [
        ...g.parkings.map((p, i) => ({ vetKol: [0, 1], c: [String(i + 1), p.naam, p.mob.type || (teltAls(p) !== 'wagens' ? EENHEID[teltAls(p)] : ''), p.mob.doelgroep || '', isTbc(p) ? 'TBC' : 'Bevestigd', ...(dagen.length ? dagen.map((d) => { const q = opDag(p, d); return q.dicht ? 'Dicht' : [p.mob.dagen?.[d.id]?.uren, plaats(q)].filter(Boolean).join(' · '); }) : [plaats(p)])] })),
        { vet: true, span: 5, inspring: 8, c: ['Totaal zone, bevestigd', '', '', '', '', ...(dagen.length ? dagen.map((d) => { const o = g.parkings.map((p) => opDag(p, d)).filter((q) => !q.dicht); return o.length ? g0(som(vast(o))) : 'Dicht'; }) : [g0(som(vast(g.parkings)))])] },
      ]);

      // Eén blad per aanrijroute en per shuttlelijn: kaart met genummerde stappen en de route uitgeschreven
      for (const [soort, x] of routes ? [...(g.routes || []).map((q) => ['Aanrijroute', q]), ...(g.shuttles || []).map((q) => ['Shuttle', q])] : []) {
        voortgang(`Mobiliteits-PDF: ${g.naam}, ${soort.toLowerCase()} ${x.naam}…`);
        const b = await routeBeschrijving(x.it.geometrie);
        y = blad();
        vlak(M, y, 4, 13, g.kleur);
        tekst(`Zone ${g.naam} · ${soort}`, M + 7, y + 4, { maat: 8, kleur: GRIJS }); tekst(x.naam, M + 7, y + 11.5, { maat: 18, vet: true, breed: 120 });
        tekst(`${km1(x.km)} km`, W - M, y + 9, { maat: 16, vet: true, rechts: true });
        tekst(b.stappen ? `${b.stappen.length} Stappen` : '', W - M, y + 13.5, { maat: 8, kleur: GRIJS, rechts: true });
        y += 18;
        const info = soort === 'Shuttle' ? [['Rijdt', mobVan(x.it)?.uren], ['Capaciteit', x.perUur ? `${g0(x.perUur)} personen per uur · ${x.bussen} bussen · om de ${km1(x.interval)} min` : ''], ['Haltes', (g.haltes || []).map((h) => h.naam).join(', ')]] : [['Afrit snelweg', hoofdletter(g.afrit)], ['Naar', g.parkings.map((p) => p.naam).join(', ')]];
        y = feiten(y, info, { kolommen: 1 }) + 3;
        const kh = 92;
        kaartVak(y, kh, await km.beeld(vormen(g.parkings.filter((p) => p.delen.some((d) => d.it.geometrie)), { routes: soort === 'Aanrijroute' ? [x] : [], shuttles: soort === 'Shuttle' ? [x] : [] }), bbox([x.it.geometrie]), kh, { maxZoom: 17, rand: 70 }));
        (b.stappen || []).forEach((st, i) => { if (!st.pos) return; const [px, py] = km.punt(st.pos, M, y); if (px > M + 3 && px < M + B - 3 && py > y + 3 && py < y + kh - 3) etiket(px, py, String(i + 1), g.kleur); });
        tekst(bronvermelding(og, centrum) || '', M, y + kh + 3, { maat: 6, kleur: GRIJS, breed: B });
        y += kh + 7;
        if (b.stappen) {
          y = tabel(y, [{ t: 'Stap', w: 12 }, { t: 'Aanwijzing', w: 66 }, { t: 'Weg', w: B - 12 - 66 - 22 }, { t: 'Daarna', w: 22, r: true }], b.stappen.map((st, i) => ({ vetKol: [0, 1], c: [String(i + 1), st.tekst, st.weg, afstandTekst(st.m)] })));
          if (b.afwijking > 0.05) { `Let op: de beschrijving is ${afstandTekst(b.meter)} lang en de getekende lijn ${afstandTekst(b.getekend)}. De routedienst volgt op een stuk een andere weg dan de lijn; controleer de stappen op de kaart.`.match(/.{1,118}(\s|$)/g).forEach((regel, k) => tekst(regel.trim(), M, y + 5 + k * 3.8, { maat: 8, vet: true })); meldingen.push(`De beschrijving van ${x.naam} wijkt af van de getekende lijn.`); }
          else tekst('De stappen volgen de getekende lijn. De afstand in de laatste kolom is wat je na die aanwijzing rijdt.', M, y + 5, { maat: 7.5, kleur: GRIJS, breed: B });
        } else { tekst(`Geen routebeschrijving: ${b.fout || 'onbekende fout'}`, M, y + 5, { maat: 9, kleur: GRIJS }); meldingen.push(`Geen routebeschrijving voor ${x.naam}.`); }
      }

      // Eén blad per parking
      for (let i = 0; i < g.parkings.length; i++) {
        const p = g.parkings[i];
        voortgang(`Mobiliteits-PDF: ${g.naam}, parking ${i + 1} van ${g.parkings.length}…`);
        y = blad();
        vlak(M, y, 4, 14, g.kleur);
        { const k = rgb(g.kleur); doc.setDrawColor(k[0], k[1], k[2]); doc.setLineWidth(0.6); doc.rect(M + 7, y + 2.5, 9, 9); doc.setFont('helvetica', 'bold'); doc.setFontSize(11); tk(ZWART); doc.text(String(i + 1), M + 11.5, y + 8.8, { align: 'center' }); }
        tekst([`Zone ${g.naam}`, p.mob.type, p.mob.doelgroep, isTbc(p) ? 'TBC' : 'Bevestigd'].filter(Boolean).join(' · '), M + 19, y + 4, { maat: 8, kleur: GRIJS, breed: 110 });
        tekst(p.naam, M + 19, y + 12, { maat: 19, vet: true, breed: 118 });
        tekst(p.dicht ? 'Dicht' : `${p.bron === 'geschat' ? '± ' : ''}${g0(p.plaatsen)}`, W - M, y + 9, { maat: 22, vet: true, rechts: true });
        tekst([EENHEID[teltAls(p)], p.opp ? `${g0(p.opp)} m²` : null].filter(Boolean).join(' · '), W - M, y + 13.5, { maat: 8, kleur: GRIJS, rechts: true });
        y += 18;
        const geoP = p.delen.map((d) => d.it.geometrie).filter(Boolean);
        if (geoP.length) {
          const kh = 96;
          kaartVak(y, kh, await km.beeld(vormen([p], { routes: p.routes || [], shuttles: p.shuttles || [], licht: r.parkings.filter((q) => q !== p) }), bbox(geoP), kh, { maxZoom: 18.5, rand: 150 }));
          { const [x, yy] = km.punt(p.pos, M, y); etiket(x, yy, plaats(p), g.kleur); }
          for (const h of p.haltes || []) { const [x, yy] = km.punt(h.pos, M, y); if (x > M + 8 && x < M + B - 8 && yy > y + 4 && yy < y + kh - 4) etiket(x, yy, h.naam, null, { vet: false }); }
          if (p.ingang) { const [x, yy] = km.punt(p.ingang.pos, M, y); if (x > M + 8 && x < M + B - 8 && yy > y + 4 && yy < y + kh - 4) etiket(x, yy, p.ingang.naam, null, { vet: false }); }
          tekst(bronvermelding(og, centrum) || '', M, y + kh + 3, { maat: 6, kleur: GRIJS, breed: B });
          y += kh + 7;
        } else { doc.setDrawColor(LIJN[0], LIJN[1], LIJN[2]); doc.setLineWidth(0.3); doc.rect(M, y, B, 14); tekst('Nog niet getekend op het plan: geen kaart voor deze parking.', M + 4, y + 8.5, { maat: 9, kleur: GRIJS }); y += 19; }
        if (dagen.length) {
          tekst('PER DAG', M, y + 3, { maat: 7.5, vet: true }); y += 4.5;
          y = tabel(y, [{ t: 'Dag', w: 34 }, { t: 'Open', w: 40 }, { t: 'Functie', w: B - 34 - 40 - 30 }, { t: 'Capaciteit', w: 30, r: true }], dagen.map((d) => { const q = opDag(p, d); return { vetKol: q.dicht ? [] : [3], c: [d.naam, q.dicht ? 'Dicht' : p.mob.dagen?.[d.id]?.uren || 'Open', q.dicht ? '' : [q.mob.doelgroep, q.mob.type || (teltAls(q) !== 'wagens' ? EENHEID[teltAls(q)] : '')].filter(Boolean).join(' · '), q.dicht ? '' : plaats(q)] }; })) + 5;
        }
        const c = contact ? p.it.velden?.mob_contact || plan.instellingen?.mobiliteit_contact?.[p.los] || {} : {};
        tekst(contact ? 'BEREIKBAARHEID EN CONTACT' : 'BEREIKBAARHEID', M, y + 3, { maat: 7.5, vet: true }); lijn(M, y + 4.6, M + B, y + 4.6, ZWART, 0.45); y += 6.5;
        y = feiten(y, [
          ['Afrit', hoofdletter(g.afrit)],
          ['Aanrijroute', (p.routes || []).map((x) => `${x.naam} · ${km1(x.km)} km`).join(', ')],
          ['Opstappunt', p.mob.opstap],
          ['Shuttle', [...new Set((p.shuttles || []).map((x) => mobVan(x.it)?.uren).filter(Boolean))].join(', ')],
          ['Ingang', p.ingang ? [p.ingang.naam, p.ingang.eventzone?.naam].filter(Boolean).join(' · ') : ''],
          ['Steward', p.mob.steward],
          ['Eigenaar', c.naam], ['Telefoon', c.tel], ['E-mail', c.mail], ['Opmerking', c.notitie],
        ]) + 5;
        if (p.materiaal.length) {
          const levs = new Set(p.materiaal.map(leverancierVan).filter((x) => x !== '—'));
          tekst('MATERIAAL OP DE PARKING', M, y + 3, { maat: 7.5, vet: true }); tekst(`${p.materiaal.length} ${p.materiaal.length === 1 ? 'Soort' : 'Soorten'}${levs.size ? ` · ${levs.size} ${levs.size === 1 ? 'Leverancier' : 'Leveranciers'}` : ''}`, W - M, y + 3, { maat: 7.5, kleur: GRIJS, rechts: true }); y += 4.5;
          y = tabel(y, [{ t: 'Materiaal', w: B - 28 - 70 }, { t: 'Aantal', w: 28, r: true }, { t: 'Leverancier', w: 70 }], p.materiaal.map((m) => ({ vetKol: [0, 1], c: [m.naam, `${g0(m.stuks)}${m.meter > 0 ? ` · ${g0(m.meter)} m` : ''}`, leverancierVan(m)] })));
        }
      }

      // Materiaal van de zone per leverancier, met de parkings als kolommen (tot acht parkings; anders alleen het totaal)
      const metMat = g.parkings.filter((p) => p.materiaal.length);
      if (metMat.length) {
        const perLev = new Map();
        g.parkings.forEach((p, i) => { for (const m of p.materiaal) { const lev = leverancierVan(m); if (!perLev.has(lev)) perLev.set(lev, new Map()); const rijen = perLev.get(lev); if (!rijen.has(m.naam)) rijen.set(m.naam, new Array(g.parkings.length).fill(0)); rijen.get(m.naam)[i] += m.stuks || 0; } });
        y = blad();
        vlak(M, y, 4, 13, g.kleur); tekst(`Zone ${g.naam}`, M + 7, y + 4, { maat: 8, kleur: GRIJS }); tekst('Materiaal per leverancier', M + 7, y + 11.5, { maat: 17, vet: true });
        tekst(`${perLev.size} ${perLev.size === 1 ? 'Leverancier' : 'Leveranciers'}`, W - M, y + 11.5, { maat: 8, kleur: GRIJS, rechts: true }); y += 18;
        const kolP = g.parkings.length <= 8; const pw = kolP ? Math.min(30, (B - 52 - 20) / g.parkings.length) : 0;
        const rijen = [];
        for (const lev of [...perLev.keys()].sort((a, b) => (a === '—') - (b === '—') || a.localeCompare(b, 'nl'))) {
          rijen.push({ groep: lev === '—' ? 'Zonder leverancier' : lev });
          for (const [naam, ns] of [...perLev.get(lev)].sort((a, b) => a[0].localeCompare(b[0], 'nl'))) rijen.push({ vetKol: [0, kolP ? g.parkings.length + 1 : 1], c: [naam, ...(kolP ? ns.map((n) => (n ? g0(n) : '—')) : []), g0(ns.reduce((t, n) => t + n, 0))] });
        }
        y = tabel(y, [{ t: 'Materiaal', w: B - 20 - pw * (kolP ? g.parkings.length : 0) }, ...(kolP ? g.parkings.map((p) => ({ t: p.naam, w: pw, r: true })) : []), { t: 'Totaal', w: 20, r: true }], rijen);
        if (!kolP) tekst('Meer dan acht parkings: de verdeling per parking staat op de parkingbladen.', M, y + 5, { maat: 7.5, kleur: GRIJS, breed: B });
      }
    }

    // ---------- Materiaal van het hele plan per leverancier ----------
    {
      const perLev = new Map();
      for (const g of zones) for (const p of g.parkings) for (const m of p.materiaal) { const lev = leverancierVan(m); if (!perLev.has(lev)) perLev.set(lev, new Map()); const rijen = perLev.get(lev); const x = rijen.get(m.naam) || { n: 0, zones: new Set() }; x.n += m.stuks || 0; x.zones.add(g.naam); rijen.set(m.naam, x); }
      if (perLev.size) {
        voortgang('Mobiliteits-PDF: materiaal…');
        y = blad();
        tekst('Materiaal per leverancier: het hele plan', M, y + 6, { maat: 17, vet: true }); y += 12;
        const rijen = [];
        for (const lev of [...perLev.keys()].sort((a, b) => (a === '—') - (b === '—') || a.localeCompare(b, 'nl'))) {
          rijen.push({ groep: lev === '—' ? 'Zonder leverancier' : lev });
          for (const [naam, x] of [...perLev.get(lev)].sort((a, b) => a[0].localeCompare(b[0], 'nl'))) rijen.push({ vetKol: [0, 1], c: [naam, g0(x.n), [...x.zones].join(', ')] });
        }
        tabel(y, [{ t: 'Materiaal', w: 70 }, { t: 'Aantal', w: 24, r: true }, { t: 'Zones', w: B - 94 }], rijen);
      }
    }
  } finally { km.weg(); }

  // Voet op elk blad, nu het aantal bladen gekend is.
  const n = doc.getNumberOfPages(); const datum = new Date().toLocaleDateString('nl-BE', { day: 'numeric', month: 'long', year: 'numeric' });
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    lijn(M, H - 11, W - M, H - 11, LIJN, 0.2);
    tekst(`Versie ${datum} · Bevestigd telt mee, TBC staat apart · ± = geschat`, M, H - 7, { maat: 7.5, kleur: GRIJS });
    tekst(`Blad ${i} van ${n}`, W - M, H - 7, { maat: 7.5, kleur: GRIJS, rechts: true });
  }
  return { doc, meldingen, bladen: n };
}
