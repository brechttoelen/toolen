'use client';

// PDF Leverplan (A4 staand). Per leverancier een overzichtsblad met alle leverpunten op de kaart en in een tabel,
// daarna een blad per leverpunt: wanneer, waar, contact, een ingezoomd kaartje met de elementen die er geleverd
// worden, de foto van de plek, de opmerking voor de chauffeur en wat er geleverd wordt.
import * as maplibregl from 'maplibre-gl';
import './kaartwerker';
import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import './pdfNaam';
import { basisStijl, registreerProtocollen, kiesFotoVl } from './ondergronden';
import { naarGeojson, kaartLagen, zorgVoorPatronen, herkomstVan } from './stijl';
import { publiekeUrl } from './db';
import { materiaalRegels } from '../fiche/materiaal';
import { tekenLijst } from '../fiche/lijstPdf';
import { leverLijst, leverLabel, leverInhoud, plekkenVan, perLeverancier, wanneerTekst, ophaalTekst, leverKader, leverGeojson, LEVER_KLEUR, mapsUrl, isOpPlek } from './leverpunten';

const W = 210; const H = 297; const M = 14; const B = W - 2 * M; const PX = 7;
const GRIJS = [91, 100, 114]; const LIJN = [208, 213, 221]; const ZWART = [16, 24, 40]; const ORANJE = [180, 83, 9];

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

export async function kaartMaker(plan, centrum) {
  registreerProtocollen();
  try { kiesFotoVl(plan.instellingen); } catch { /* standaard luchtfoto */ }
  const doos = document.createElement('div');
  Object.assign(doos.style, { position: 'fixed', left: '-100000px', top: '0', width: `${B * PX}px`, height: `${100 * PX}px` });
  document.body.appendChild(doos);
  const map = new maplibregl.Map({ container: doos, style: basisStijl('luchtfoto', centrum), center: centrum, zoom: 16, interactive: false, pixelRatio: 1, preserveDrawingBuffer: true, attributionControl: false, fadeDuration: 0 });
  await new Promise((ok) => { const t = setTimeout(ok, 15000); const klaar = () => { clearTimeout(t); ok(); }; if (map.isStyleLoaded()) klaar(); else map.once('style.load', klaar); });
  const leeg = { type: 'FeatureCollection', features: [] };
  map.addSource('fm-vormen', { type: 'geojson', data: leeg }); map.addSource('fm-labels', { type: 'geojson', data: leeg });
  for (const l of kaartLagen(centrum[1])) { try { map.addLayer(l); } catch { /* laag die hier niet kan */ } }
  map.addSource('lv-rand', { type: 'geojson', data: leeg });
  map.addLayer({ id: 'lv-rand-w', type: 'line', source: 'lv-rand', layout: { 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 6 } });
  map.addLayer({ id: 'lv-rand', type: 'line', source: 'lv-rand', layout: { 'line-join': 'round' }, paint: { 'line-color': LEVER_KLEUR, 'line-width': 3.5 } });
  return {
    zetPlan(vormen, labels) { try { zorgVoorPatronen(map, vormen.features, labels.features); } catch { /* zonder patronen */ } map.getSource('fm-vormen').setData(vormen); map.getSource('fm-labels').setData(labels); },
    async beeld(randen, kader, hoogteMm, { maxZoom = 18.5, rand = 110 } = {}) {
      doos.style.height = `${hoogteMm * PX}px`; map.resize();
      map.getSource('lv-rand').setData(randen);
      if (kader[0] === kader[2] && kader[1] === kader[3]) map.jumpTo({ center: [kader[0], kader[1]], zoom: 17.5 });
      else map.fitBounds([[kader[0], kader[1]], [kader[2], kader[3]]], { padding: rand, maxZoom, duration: 0 });
      await wachtKlaar(map);
      try { return map.getCanvas().toDataURL('image/jpeg', 0.84); } catch { return null; }
    },
    punt(lngLat, x0, y0) { const q = map.project(lngLat); return [x0 + q.x / PX, y0 + q.y / PX]; },
    weg() { try { map.remove(); } catch { /* */ } doos.remove(); },
  };
}

async function fotoData(pad) {
  try {
    const r = await fetch(publiekeUrl(pad)); if (!r.ok) return null;
    const bm = await createImageBitmap(await r.blob());
    const s = Math.min(1, 1400 / Math.max(bm.width, bm.height));
    const c = document.createElement('canvas'); c.width = Math.round(bm.width * s); c.height = Math.round(bm.height * s);
    c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
    return { data: c.toDataURL('image/jpeg', 0.85), w: c.width, h: c.height };
  } catch { return null; }
}

// leverancier: naam (of null voor alle); enkel: id van één leverpunt (dan alleen dat blad).
export async function leverplanPdf({ plan, items, lagen = [], elementenMap = new Map(), leverancier = null, enkel = null, voortgang = () => {}, bewaren = true, doc: bestaand = null, zonderOverzicht = false, bestelregels = [], leveringen = [], ritten = [] }) {
  // ritten: leveringen uit de planning zonder leverpunt (op de plek), in de vorm van een leverpunt.
  const alle = [...leverLijst(plan), ...ritten];
  if (!alle.length) throw new Error('er zijn nog geen leverpunten');
  const lagenMap = new Map(lagen.map((l) => [l.id, l]));
  const itemsMap = new Map(items.map((i) => [i.id, i]));
  let groepen = perLeverancier(alle);
  if (enkel) { const lp = alle.find((l) => l.id === enkel); groepen = groepen.map((g) => ({ ...g, punten: g.punten.filter((p) => p.id === enkel) })).filter((g) => g.punten.length); if (!lp) throw new Error('dit leverpunt bestaat niet meer'); }
  else if (leverancier) groepen = groepen.filter((g) => g.naam === leverancier);
  if (!groepen.length) throw new Error('geen leverpunten voor deze leverancier');
  // Een rit op de plek met meerdere plekken: één blad per plek, met het kaartje, de QR en de coördinaten van die plek.
  const middenVan = (g) => { const xs = []; const ys = []; const loop = (c) => { if (typeof c[0] === 'number') { xs.push(c[0]); ys.push(c[1]); } else c.forEach(loop); }; try { loop(g.coordinates); } catch { return null; } return xs.length ? [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2] : null; };
  groepen = groepen.map((g) => ({ ...g, punten: g.punten.flatMap((lp) => {
    const ids = (lp.items || []).filter((id) => itemsMap.get(id) && !itemsMap.get(id).verborgen);
    if (!isOpPlek(lp) || ids.length < 2) return [lp];
    return ids.map((id, k) => { const it = itemsMap.get(id); return { ...lp, items: [id], ...(k ? { extra: [] } : {}), punt: (it.geometrie && middenVan(it.geometrie)) || lp.punt, naam: it.naam || lp.naam }; });
  }) }));

  const doc = bestaand || new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const tekst = (t, x, y, { maat = 9, vet = false, kleur = ZWART, rechts = false, breed = null } = {}) => {
    doc.setFont('helvetica', vet ? 'bold' : 'normal'); doc.setFontSize(maat); doc.setTextColor(kleur[0], kleur[1], kleur[2]);
    let s = String(t ?? '');
    if (breed && doc.getTextWidth(s) > breed) { while (s.length > 1 && doc.getTextWidth(`${s}…`) > breed) s = s.slice(0, -1); s = `${s}…`; }
    doc.text(s, x, y, rechts ? { align: 'right' } : undefined);
  };
  const lijn = (x1, y1, x2, y2, kleur = LIJN, dik = 0.2) => { doc.setDrawColor(kleur[0], kleur[1], kleur[2]); doc.setLineWidth(dik); doc.line(x1, y1, x2, y2); };
  const kader = (x, y, w, h) => { doc.setDrawColor(152, 162, 179); doc.setLineWidth(0.25); doc.rect(x, y, w, h); };
  const merkMidden = (lp, x, y, gekozen = false, maat = 7) => {
    doc.setFillColor(...(gekozen ? ZWART : [255, 255, 255])); doc.setDrawColor(...ORANJE); doc.setLineWidth(0.7); doc.rect(x - maat / 2, y - maat / 2, maat, maat, 'FD');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(...(gekozen ? [255, 255, 255] : ORANJE)); doc.text(leverLabel(lp), x, y + 1.1, { align: 'center' });
  };
  const datum = new Date().toLocaleDateString('nl-BE', { day: 'numeric', month: 'short', year: 'numeric' });
  const voet = (naam) => { tekst([plan.naam, `Leverplan ${naam}`, datum].filter(Boolean).join(' · '), M, H - 9, { maat: 7.5, kleur: GRIJS }); };
  let eerste = !bestaand; const blad = () => { if (!eerste) doc.addPage('a4', 'portrait'); eerste = false; };

  const centrum = alle[0].punt;
  const km = await kaartMaker(plan, centrum);
  try {
    // Het plan op de kaart: alles behalve binnenplannen, kabels en darmen. Niet gedimd, de geleverde elementen krijgen een rand.
    const planItems = items.filter((i) => !i.verborgen && i.geometrie && !i.velden?.binnen && i.velden?.stroom?.rol !== 'kabel' && !i.velden?.water?.darm);
    // Per blad staan enkel de elementen van dat leverpunt (of van die leverancier) op de luchtfoto: de rest van het plan leidt af.
    const toonEnkel = (ids) => { const set = new Set(ids); const { vormen } = naarGeojson(planItems.filter((i) => set.has(i.id)), lagenMap, elementenMap, { camNamen: false }); km.zetPlan(vormen, { type: 'FeatureCollection', features: [] }); };
    const totaal = groepen.reduce((t, g) => t + g.punten.length + (enkel ? 0 : 1), 0); let nr = 0;
    for (const g of groepen) {
      if (!enkel && !zonderOverzicht) {
        // Overzicht: dezelfde tabel als de leverfiche (de lijst regels van de leverancier), met de reserveringen die nog
        // niet over leverpunten verdeeld zijn. De kaart en de foto staan op het blad van de levering zelf.
        nr += 1; voortgang(`Blad ${nr} van ${totaal}`);
        const std = plan.instellingen?.leveranciers || null;
        const regels = materiaalRegels({ plan, leverancier: g.naam, items: items.filter((it) => !it.vast), elementenMap, lagenMap, herkomst: (it) => herkomstVan(it, elementenMap.get(it.element_id), std), bestelregels: groepen.length === 1 ? bestelregels : [], leveringen });
        const n = plekkenVan(g.punten).length;
        tekenLijst(doc, {
          titel: 'Leverplan', sub: `${g.naam} · ${n} ${n === 1 ? 'leverpunt' : 'leverpunten'} · ${g.punten.length} ${g.punten.length === 1 ? 'levering' : 'leveringen'}`,
          kop: [plan.naam, plan.editie_naam, plan.locatie].filter(Boolean).join(' · '), regels,
          nieuwBlad: () => { if (eerste && !bestaand) { doc.addPage('a4', 'landscape'); doc.deletePage(1); } else doc.addPage('a4', 'landscape'); eerste = false; },
          voet: () => tekst([plan.naam, `Leverplan ${g.naam}`, datum].filter(Boolean).join(' · '), M, 202, { maat: 7.5, kleur: GRIJS }),
        });
      }
      // Een blad per levering, in de volgorde van de leverdag (en het uur), niet op nummer van het leverpunt.
      const opDag = [...g.punten].sort((a, b) => String(a.dag || '9999').localeCompare(String(b.dag || '9999')) || String(a.uur || '').localeCompare(String(b.uur || '')) || (a.nr || 0) - (b.nr || 0));
      for (let i = 0; i < opDag.length; i += 1) {
        const p = opDag[i]; nr += 1; voortgang(`Blad ${nr} van ${totaal}`);
        blad();
        // Titel = het moment van de levering (de bladen staan op leverdag); het leverpunt staat bij Lossen en op de kaart.
        const titel = wanneerTekst(p) ? `Levering ${wanneerTekst(p)}` : 'Levering, nog zonder dag';
        tekst(titel, M, 22, { maat: 18, vet: true }); doc.setFont('helvetica', 'bold'); doc.setFontSize(18); const tw = doc.getTextWidth(titel);
        tekst([enkel ? '' : `${i + 1} van ${g.punten.length}`, g.naam].filter(Boolean).join(' · '), M + tw + 5, 22, { maat: 10, kleur: GRIJS, breed: B - tw - 7 });
        const feit = (t, v, x, y) => { tekst(t, x, y, { vet: true }); tekst(v || '-', x + doc.getTextWidth(`${t} `) + 1.5, y, { breed: B / 2 - 6 - doc.getTextWidth(`${t} `) }); };
        feit('Leveren', wanneerTekst(p), M, 30); feit('Lossen', [leverLabel(p), p.naam].filter(Boolean).join(' · '), M + B / 2, 30);
        feit('Ophalen', ophaalTekst(p), M, 35.5); feit('Komt te staan', p.bestemming, M + B / 2, 35.5);
        feit('Contact', [p.contact, p.tel].filter(Boolean).join(' · '), M, 41); feit('Uitzetten door', p.uitzetten, M + B / 2, 41);
        // Volgorde: wat er geleverd wordt, de opmerking, de luchtfoto met het lospunt, de foto van de plek.
        let y = 50;
        const nieuwBlad = () => { voet(g.naam); doc.addPage('a4', 'portrait'); y = 22; };
        // Drie kolommen: wat, aantal (rechts) en de opmerking van de regel (mag over meerdere regels lopen).
        const KW = 74; const KA = 18; const KO = B - KW - KA - 6;
        const kop3 = () => { tekst('Wat', M, y, { maat: 8, vet: true, kleur: GRIJS }); tekst('Aantal', M + KW + KA, y, { maat: 8, vet: true, kleur: GRIJS, rechts: true }); tekst('Opmerking', M + KW + KA + 6, y, { maat: 8, vet: true, kleur: GRIJS }); y += 2.5; lijn(M, y, M + B, y); y += 5.5; };
        kop3();
        const inh = leverInhoud(p, itemsMap, elementenMap, lagenMap);
        for (const r of inh) {
          const wat = doc.setFont('helvetica', 'normal').setFontSize(9).splitTextToSize(r.naam, KW - 3).slice(0, 3);
          const opm = r.opmerking ? doc.setFont('helvetica', 'normal').setFontSize(9).splitTextToSize(r.opmerking, KO).slice(0, 6) : [];
          const h = Math.max(wat.length, opm.length, 1) * 4.3;
          if (y + h > H - 16) { nieuwBlad(); kop3(); }
          wat.forEach((t, k) => tekst(t, M, y + k * 4.3));
          tekst(String(r.aantal || `${Math.round(r.meter)} m`), M + KW + KA, y, { vet: true, rechts: true });
          opm.forEach((t, k) => tekst(t, M + KW + KA + 6, y + k * 4.3));
          y += h - 1.9; lijn(M, y, M + B, y, [238, 240, 243]); y += 5;
        }
        if (!inh.length) { tekst('Nog niets gekoppeld aan dit leverpunt.', M, y, { kleur: GRIJS }); y += 6; }
        if (p.opmerking) {
          const regels = doc.setFont('helvetica', 'normal').setFontSize(9).splitTextToSize(p.opmerking, B - 6).slice(0, 8);
          const oh = 9.5 + regels.length * 4.4;
          if (y + oh > H - 14) nieuwBlad();
          y += 1; kader(M, y, B, oh); tekst('Opmerking', M + 3, y + 5.5, { vet: true });
          regels.forEach((t, k) => tekst(t, M + 3, y + 10.5 + k * 4.4));
          y += oh + 5;
        } else y += 1;
        // De luchtfoto: zo groot als er plaats is (hoogstens 100 mm); minder dan 70 mm plaats, dan op een nieuw blad.
        if (H - 16 - y < 70) nieuwBlad();
        const ky = y; const kh = Math.min(100, H - 16 - y);
        const d = leverGeojson([p], itemsMap, { gekozen: p.id });
        toonEnkel(p.items || []);
        const beeld = await km.beeld(d.randen, leverKader(p, itemsMap), kh, { maxZoom: 18.5, rand: 190 });
        if (beeld) doc.addImage(beeld, 'JPEG', M, ky, B, kh); kader(M, ky, B, kh);
        { const [x, y] = km.punt(p.punt, M, ky); const mx = Math.max(M + 5, Math.min(M + B - 5, x)); const my = Math.max(ky + 5, Math.min(ky + kh - 5, y)); merkMidden(p, mx, my, true, 8); doc.setFillColor(255, 255, 255); const t = 'Lossen hier'; doc.setFont('helvetica', 'bold'); doc.setFontSize(8); const tw = doc.getTextWidth(t) + 3; const tx = mx + 5.5 + tw > M + B ? mx - 5.5 - tw : mx + 5.5; doc.rect(tx, my - 2.8, tw, 5.6, 'F'); tekst(t, tx + 1.5, my + 1.1, { maat: 8, vet: true }); }
        y = ky + kh + 6;
        const foto = p.foto ? await fotoData(p.foto) : null;
        // Locatie: QR-code en knop naar Google Maps op de coördinaten van het leverpunt, rechts naast de foto.
        const url = mapsUrl(p.punt);
        const QW = 56; const QX = M + B - QW;
        const locatie = async (ly) => {
          if (!url) return;
          tekst('Locatie leverpunt', QX, ly + 3, { maat: 8, vet: true, kleur: GRIJS });
          try { const qr = await QRCode.toDataURL(url, { margin: 0, width: 320 }); doc.addImage(qr, 'PNG', QX, ly + 6, 30, 30); doc.link(QX, ly + 6, 30, 30, { url }); } catch { /* zonder QR */ }
          tekst(`${p.punt[1].toFixed(6).replace('.', ',')}  ${p.punt[0].toFixed(6).replace('.', ',')}`, QX + 32, ly + 10, { maat: 7.5, kleur: GRIJS });
          tekst('Scan of klik', QX + 32, ly + 14.5, { maat: 7.5, kleur: GRIJS });
          doc.setFillColor(...ZWART); doc.rect(QX, ly + 39, QW, 9, 'F');
          doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(255, 255, 255); doc.text('Open in Google Maps', QX + QW / 2, ly + 44.6, { align: 'center' });
          doc.link(QX, ly + 39, QW, 9, { url });
        };
        if (url && !foto) { if (H - 14 - y < 50) nieuwBlad(); await locatie(y); }
        if (foto) {
          const fw = Math.min(110, B - QW - 8); let fh = Math.min(70, H - 14 - y - 6);
          if (fh < 50) { nieuwBlad(); fh = 70; }
          await locatie(y);
          const sch = Math.min(fw / foto.w, fh / foto.h); const w = foto.w * sch; const h = foto.h * sch;
          tekst('Foto van de plek', M, y + 3, { maat: 8, vet: true, kleur: GRIJS }); y += 5.5;
          doc.addImage(foto.data, 'JPEG', M, y, w, h); kader(M, y, w, h);
        }
        voet(g.naam);
      }
    }
  } finally { km.weg(); }
  const schoon = (t) => String(t || '').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim();
  const naam = `Leverplan - ${schoon(groepen.length === 1 ? groepen[0].naam : plan.naam) || 'plan'}.pdf`;
  if (bewaren) doc.save(naam);
  return { doc, naam };
}
