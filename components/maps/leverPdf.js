'use client';

// PDF Leverplan (A4 staand). Per leverancier een overzichtsblad met alle leverpunten op de kaart en in een tabel,
// daarna een blad per leverpunt: wanneer, waar, contact, een ingezoomd kaartje met de elementen die er geleverd
// worden, de foto van de plek, de opmerking voor de chauffeur en wat er geleverd wordt.
import * as maplibregl from 'maplibre-gl';
import './kaartwerker';
import { jsPDF } from 'jspdf';
import { basisStijl, registreerProtocollen, kiesFotoVl } from './ondergronden';
import { naarGeojson, kaartLagen, zorgVoorPatronen } from './stijl';
import { publiekeUrl } from './db';
import { leverLijst, leverLabel, leverTitel, leverInhoud, plekkenVan, perLeverancier, wanneerTekst, ophaalTekst, leverKader, leverGeojson, LEVER_KLEUR } from './leverpunten';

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
export async function leverplanPdf({ plan, items, lagen = [], elementenMap = new Map(), leverancier = null, enkel = null, voortgang = () => {}, bewaren = true, doc: bestaand = null, zonderOverzicht = false }) {
  const alle = leverLijst(plan);
  if (!alle.length) throw new Error('er zijn nog geen leverpunten');
  const lagenMap = new Map(lagen.map((l) => [l.id, l]));
  const itemsMap = new Map(items.map((i) => [i.id, i]));
  let groepen = perLeverancier(alle);
  if (enkel) { const lp = alle.find((l) => l.id === enkel); groepen = groepen.map((g) => ({ ...g, punten: g.punten.filter((p) => p.id === enkel) })).filter((g) => g.punten.length); if (!lp) throw new Error('dit leverpunt bestaat niet meer'); }
  else if (leverancier) groepen = groepen.filter((g) => g.naam === leverancier);
  if (!groepen.length) throw new Error('geen leverpunten voor deze leverancier');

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
        // Overzicht: één liggende tabel met elke regel van elke levering (wat, aantal, levering, ophaling, waar, opmerking),
        // in de volgorde van de leverdag. De kaart en de foto staan op het blad van de levering zelf.
        nr += 1; voortgang(`Blad ${nr} van ${totaal}`);
        const LW = 297; const LH = 210; const LB = LW - 2 * M;
        const liggend = () => { if (eerste && !bestaand) { doc.addPage('a4', 'landscape'); doc.deletePage(1); } else doc.addPage('a4', 'landscape'); eerste = false; };
        const kol = [64, 16, 40, 40, 12, 56, LB - 228];
        const kx = kol.map((_, n) => M + kol.slice(0, n).reduce((a, b) => a + b, 0));
        const voetL = () => tekst([plan.naam, `Leverplan ${g.naam}`, datum].filter(Boolean).join(' · '), M, LH - 8, { maat: 7.5, kleur: GRIJS });
        const kop = (vervolg) => {
          liggend();
          tekst('Leverplan', M, 18, { maat: 18, vet: true }); tekst(`${g.naam} · ${plekkenVan(g.punten).length} ${plekkenVan(g.punten).length === 1 ? 'leverpunt' : 'leverpunten'} · ${g.punten.length} ${g.punten.length === 1 ? 'levering' : 'leveringen'}${vervolg ? ' · vervolg' : ''}`, M + 34, 18, { maat: 10, kleur: GRIJS, breed: LB - 36 });
          tekst([plan.naam, plan.editie_naam, plan.locatie].filter(Boolean).join(' · '), M, 24, { maat: 9, kleur: GRIJS, breed: LB });
          doc.setFillColor(...ZWART); doc.rect(M, 29, LB, 7, 'F');
          ['Omschrijving', 'Aantal', 'Levering', 'Ophaling', 'Punt', 'Locatie', 'Opmerking'].forEach((t, n) => tekst(t, n === 1 ? kx[1] + kol[1] - 4 : kx[n] + 1.5, 33.8, { maat: 8.5, vet: true, kleur: [255, 255, 255], rechts: n === 1 }));
          return 41.5;
        };
        let y = kop(false);
        const opDag = [...g.punten].sort((a, b) => String(a.dag || '9').localeCompare(String(b.dag || '9')) || String(a.uur || '').localeCompare(String(b.uur || '')) || (a.nr || 0) - (b.nr || 0));
        const snij = (t, w) => (t ? doc.setFont('helvetica', 'normal').setFontSize(9).splitTextToSize(String(t), w - 3).slice(0, 3) : []);
        for (const p of opDag) {
          const inh = leverInhoud(p, itemsMap, elementenMap, lagenMap);
          const rijen = inh.length ? inh : [{ naam: 'Nog niets gekoppeld', aantal: '', leeg: true }];
          for (const [ri, r] of rijen.entries()) {
            // De opmerking geldt voor de hele levering: één keer, bij de eerste regel.
            const waar = snij(p.naam, kol[5]); const opm = snij([ri === 0 ? p.opmerking : '', r.opmerking].filter(Boolean).join(' · '), kol[6]); const wat = snij(r.naam, kol[0]);
            const h = Math.max(1, waar.length, opm.length, wat.length) * 4.3 + 2.6;
            if (y + h > LH - 14) { voetL(); y = kop(true); }
            wat.forEach((t, n) => tekst(t, kx[0] + 1.5, y + n * 4.3, { kleur: r.leeg ? GRIJS : ZWART }));
            tekst(r.leeg ? '' : String(r.aantal || `${Math.round(r.meter)} m`), kx[1] + kol[1] - 4, y, { vet: true, rechts: true });
            tekst(wanneerTekst(p), kx[2] + 1.5, y, { breed: kol[2] - 3 }); tekst(ophaalTekst(p), kx[3] + 1.5, y, { breed: kol[3] - 3 });
            tekst(leverLabel(p), kx[4] + 1.5, y, { vet: true, kleur: ORANJE });
            waar.forEach((t, n) => tekst(t, kx[5] + 1.5, y + n * 4.3)); opm.forEach((t, n) => tekst(t, kx[6] + 1.5, y + n * 4.3));
            y += h; lijn(M, y - 3.4, M + LB, y - 3.4, [208, 213, 221]);
          }
        }
        voetL();
      }
      for (let i = 0; i < g.punten.length; i += 1) {
        const p = g.punten[i]; nr += 1; voortgang(`Blad ${nr} van ${totaal}`);
        blad();
        tekst(leverTitel(p), M, 22, { maat: 18, vet: true });
        tekst(`${g.naam}${enkel ? '' : ` · ${i + 1} van ${g.punten.length}`}`, M + 44, 22, { maat: 10, kleur: GRIJS, breed: B - 46 });
        const feit = (t, v, x, y) => { tekst(t, x, y, { vet: true }); tekst(v || '-', x + doc.getTextWidth(`${t} `) + 1.5, y, { breed: B / 2 - 6 - doc.getTextWidth(`${t} `) }); };
        feit('Leveren', wanneerTekst(p), M, 30); feit('Lossen', p.naam, M + B / 2, 30);
        feit('Ophalen', ophaalTekst(p), M, 35.5); feit('Komt te staan', p.bestemming, M + B / 2, 35.5);
        feit('Contact', [p.contact, p.tel].filter(Boolean).join(' · '), M, 41); feit('Uitzetten door', p.uitzetten, M + B / 2, 41);
        // Volgorde: wat er geleverd wordt, de opmerking, de luchtfoto met het lospunt, de foto van de plek.
        let y = 50;
        const nieuwBlad = () => { voet(g.naam); doc.addPage('a4', 'portrait'); y = 22; };
        const rij = (c, vet = false, kleur = ZWART) => { tekst(c[0], M, y, { maat: vet ? 8 : 9, vet, kleur, breed: B - 30 }); tekst(c[1], M + B, y, { maat: vet ? 8 : 9, vet: true, kleur, rechts: true }); };
        rij(['Wat', 'Aantal'], true, GRIJS); y += 2.5; lijn(M, y, M + B, y); y += 5.5;
        const inh = leverInhoud(p, itemsMap, elementenMap, lagenMap);
        for (const r of inh) { if (y > H - 16) nieuwBlad(); rij([r.opmerking ? `${r.naam} · ${r.opmerking}` : r.naam, String(r.aantal || `${Math.round(r.meter)} m`)]); y += 2.4; lijn(M, y, M + B, y, [238, 240, 243]); y += 5; }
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
        if (foto) {
          const fw = 110; let fh = Math.min(70, H - 14 - y - 6);
          if (fh < 40) { nieuwBlad(); fh = 70; }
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
