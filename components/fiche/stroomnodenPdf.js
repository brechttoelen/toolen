'use client';

// PDF "Stroomnoden voor de leverancier" (A4 liggend): een overzicht met de algemene gegevens en alle stroompunten,
// daarna één blad per stroompunt met links de kaart (de verbruikers genummerd tegenover de bron) en rechts wat de
// leverancier moet weten. Een stroompunt zonder plaats op de kaart krijgt een blad zonder kaart.
import { jsPDF } from 'jspdf';
import '../maps/pdfNaam';
import { maakPdf, indeling, passendeSchaal } from '../maps/pdf';
import { plaatser, bolNaast } from '../maps/stroomDossier';
import * as geo from '../maps/geo';
import { metTekeningen } from '../maps/tekeningen';
import { laadPdfStijl, kop as stijlKop, voet as stijlVoet, onder, zonderVoet } from '../maps/pdfStijl';

const WIJZIG = [138, 59, 0]; const NAVY = [16, 24, 40]; const BLAUW = [3, 105, 161]; const GRIJS = [91, 100, 114]; const LIJN = [201, 206, 214]; const VLAK = [241, 243, 246];
const PB = 297; const PH = 210; const M = 12;
const veilig = (t) => String(t ?? '').replace(/→/g, '>').replace(/≈/g, '±').replace(/[‘’]/g, "'");

function voet(doc, plan) {
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...GRIJS);
  doc.text(veilig(`${plan.naam} · Stroomnoden · versie van ${new Date().toLocaleDateString('nl-BE')}`), M, PH - 6);
  doc.text(`blz. ${doc.getNumberOfPages()}`, PB - M, PH - 6, { align: 'right' });
  doc.setTextColor(0);
}
// Rijen met een label links en de waarde rechts (meerdere regels mag). Geeft de nieuwe y terug.
function feiten(doc, x, y, b, rijen, labelB = 34) {
  doc.setFontSize(8.5); doc.setLineWidth(0.15); doc.setDrawColor(...LIJN);
  for (const [l, v] of rijen) {
    const regels = doc.splitTextToSize(veilig(v), b - labelB - 4);
    const h = Math.max(1, regels.length) * 3.9 + 2.6;
    doc.setFillColor(...VLAK); doc.rect(x, y, labelB, h, 'F');
    doc.rect(x, y, b, h);
    doc.setFont('helvetica', 'bold'); doc.text(veilig(l), x + 2, y + 4.3);
    doc.setFont('helvetica', 'normal'); doc.text(regels, x + labelB + 2, y + 4.3);
    y += h;
  }
  return y;
}
// Tabel met een kop. kol: [{ t, b, r? }]. Geeft de nieuwe y terug; nieuweBlz() begint een blad en geeft de start-y.
function tabel(doc, x, y, kol, rijen, { maxY = PH - 12, nieuweBlz = null, pt = 8.5 } = {}) {
  const b = kol.reduce((t, k) => t + k.b, 0);
  const kop = () => {
    doc.setFillColor(...VLAK); doc.rect(x, y, b, 5.6, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(...GRIJS);
    let cx = x; for (const k of kol) { doc.text(veilig(k.t), k.r ? cx + k.b - 1.5 : cx + 1.5, y + 3.9, k.r ? { align: 'right' } : undefined); cx += k.b; }
    doc.setTextColor(0); y += 5.6;
  };
  kop();
  doc.setLineWidth(0.15); doc.setDrawColor(...LIJN);
  for (const rij of rijen) {
    doc.setFontSize(pt);
    const cellen = rij.map((c, i) => doc.splitTextToSize(veilig(c), kol[i].b - 3));
    const h = Math.max(...cellen.map((c) => c.length), 1) * 3.8 + 2.2;
    if (y + h > maxY && nieuweBlz) { y = nieuweBlz(); kop(); doc.setFontSize(pt); }
    let cx = x;
    cellen.forEach((c, i) => { doc.setFont('helvetica', kol[i].vet ? 'bold' : 'normal'); doc.text(c, kol[i].r ? cx + kol[i].b - 1.5 : cx + 1.5, y + 4, kol[i].r ? { align: 'right' } : undefined); cx += kol[i].b; });
    y += h; doc.line(x, y, x + b, y);
  }
  return y;
}
const titel = (doc, x, y, t, sub = '') => {
  doc.setTextColor(...NAVY); doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.text(doc.splitTextToSize(veilig(t), PB - 2 * M)[0], x, y);
  if (sub) { doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...GRIJS); doc.text(veilig(sub), x, y + 5); }
  doc.setTextColor(0);
};
const tussenkop = (doc, x, y, t) => { doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...NAVY); doc.text(veilig(t), x, y); doc.setTextColor(0); return y + 2.5; };

// Wat de leverancier over één stroompunt moet weten, in een kolom van breedte b. Loopt het blad vol, dan gaat het
// verder op een nieuw blad over de volle breedte.
function puntBlok(doc, plan, p, x, y, b, S) {
  let bx = x; let bb = b;
  const nieuw = () => { doc.addPage([PB, PH], 'landscape'); bx = M; bb = PB - 2 * M; return stijlKop(doc, S, { titel: `${p.code} · ${p.naam} (vervolg)` }) + 2; };
  doc.setTextColor(...NAVY); doc.setFont('helvetica', 'bold'); doc.setFontSize(14);
  const tr = doc.splitTextToSize(veilig(`${p.code} · ${p.naam}`), bb); doc.text(tr, bx, y); y += tr.length * 5.6;
  if (p.sub) { doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...GRIJS); doc.text(doc.splitTextToSize(veilig(p.sub), bb)[0], bx, y); y += 4.5; }
  if (p.tag) { doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...WIJZIG); const tg = doc.splitTextToSize(veilig(p.tag), bb); doc.text(tg, bx, y); y += tg.length * 3.9 + 0.6; }
  doc.setTextColor(0); y += 1;
  y = feiten(doc, bx, y, bb, p.rijen, 30);
  if (p.verbruikers.length) {
    y += 7; if (y > onder(doc, S) - 28) y = nieuw();
    y = tussenkop(doc, bx, y, 'Verbruikers');
    const uren = p.verbruikers.some((v) => v.uren); const wie = p.verbruikers.some((v) => v.wie);
    // Naam krijgt wat overblijft; "Sluit aan" (wie instaat voor de aansluiting) en "Uren" enkel als ze ingevuld zijn.
    const bW = wie ? bb * 0.19 : 0; const bU = uren ? bb * 0.24 : 0; const bA = bb * (wie || uren ? 0.17 : 0.25);
    const kol = [{ t: 'Nr', b: 8, vet: true }, { t: 'Verbruiker', b: bb - 19 - bA - bW - bU, vet: true }, { t: 'Aansluiting', b: bA }, ...(wie ? [{ t: 'Sluit aan', b: bW }] : []), { t: 'kW', b: 11, r: true }, ...(uren ? [{ t: 'Uren', b: bU }] : [])];
    y = tabel(doc, bx, y, kol, p.verbruikers.map((v) => [v.nr, v.naam, v.aansluiting, ...(wie ? [v.wie || ''] : []), v.kw, ...(uren ? [v.uren || ''] : [])]), { nieuweBlz: nieuw, pt: 8, maxY: onder(doc, S) });
  }
  if (p.materiaal.length) {
    y += 7; if (y > onder(doc, S) - 18) y = nieuw();
    y = tussenkop(doc, bx, y, 'Materiaal');
    // Locatie en functie in eigen kolommen, als er materiaal per ruimte is.
    const mw = p.materiaal.some((m) => m.waar); const mf = p.materiaal.some((m) => m.functie); const rest = bb - 16; const bm = mw && mf ? rest * 0.44 : mw ? rest * 0.6 : rest; const bw = mw ? (mf ? rest * 0.26 : rest - bm) : 0;
    y = tabel(doc, bx, y, [{ t: 'Aantal', b: 16, r: true }, { t: 'Materiaal', b: bm, vet: true }, ...(mw ? [{ t: 'Locatie', b: bw }] : []), ...(mf ? [{ t: 'Functie', b: rest - bm - bw }] : [])], p.materiaal.map((m) => [m.aantal, mw ? m.kaal || m.naam : m.naam, ...(mw ? [m.waar || ''] : []), ...(mf ? [m.functie || ''] : [])]), { nieuweBlz: nieuw, pt: 8, maxY: onder(doc, S) });
  }
  return y;
}

export async function stroomnodenPdf({ plan, lagen, items, elementenMap: elementen0, gegevens, voortgang = () => {} }) {
  // Met de meegeleverde tekeningen: een container of kraam staat er als element, niet als leeg vak.
  const elementenMap = new Map(metTekeningen([...elementen0.values()]).map((e) => [e.id, e]));
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [PB, PH], compress: true, floatPrecision: 3 });
  const meldingen = [];
  const S = await laadPdfStijl(plan);
  const ONDER = onder(doc, S);

  // 1. Overzicht.
  let y = feiten(doc, M, stijlKop(doc, S, { titel: `Stroomnoden · ${plan.editie_naam || plan.naam}`, sub: gegevens.sub }) + 1, 150, gegevens.kop, 38) + 9;
  const nieuweBlz = (t) => () => { doc.addPage([PB, PH], 'landscape'); return stijlKop(doc, S, { titel: t }) + 2; };
  if (gegevens.punten.length) {
    y = tussenkop(doc, M, y, 'Stroompunten');
    const metTag = gegevens.punten.some((p) => p.tag);
    y = tabel(doc, M, y, metTag
      ? [{ t: '', b: 10, vet: true }, { t: 'Stroompunt', b: 58, vet: true }, { t: 'Oplossing', b: 52 }, { t: 'Inschatting', b: 24 }, { t: 'Draaitijd', b: 70 }, { t: 'Uren', b: 16, r: true }, { t: 'Sinds de vorige versie', b: 43 }]
      : [{ t: '', b: 10, vet: true }, { t: 'Stroompunt', b: 70, vet: true }, { t: 'Oplossing', b: 62 }, { t: 'Inschatting', b: 26 }, { t: 'Draaitijd', b: 85 }, { t: 'Uren', b: 20, r: true }],
      gegevens.punten.map((p) => { const rij = [p.code, p.sub ? `${p.naam}\n${p.sub}` : p.naam, p.oplossing, p.inschatting, p.draaitijd, p.uren]; return metTag ? [...rij, p.tag || ''] : rij; }), { nieuweBlz: nieuweBlz('Stroompunten (vervolg)'), maxY: ONDER });
    if (gegevens.geschrapt?.length) { y += 5; doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...WIJZIG); const g = doc.splitTextToSize(veilig(`Geschrapt sinds de vorige versie: ${gegevens.geschrapt.join(', ')}`), PB - 2 * M); doc.text(g, M, y); doc.setTextColor(0); y += g.length * 3.9; }
  }
  if (gegevens.materiaal.length) {
    y += 9; if (y > ONDER - 28) y = nieuweBlz('Algemeen materiaal')();
    y = tussenkop(doc, M, y, 'Algemeen materiaal');
    tabel(doc, M, y, [{ t: 'Aantal', b: 20, r: true }, { t: 'Materiaal', b: 120, vet: true }, { t: 'Waarvoor', b: 133 }], gegevens.materiaal.map((m) => [m.aantal, m.naam, m.waarvoor || '']), { nieuweBlz: nieuweBlz('Algemeen materiaal (vervolg)'), maxY: ONDER });
  }

  // 2. Eén blad per stroompunt.
  const ondergrond = plan.basiskaart === 'stratenkaart' ? 'lijntekening' : plan.basiskaart || 'luchtfoto';
  const inst0 = { papier: 'A4', orientatie: 'liggend', ondergrond, legende: false, stuklijst: false, maten: false, dpi: 130, raster: { aan: false }, lagen: lagen.filter((l) => l.printbaar !== false).map((l) => l.id), doek: false, toebehoren: 'nooit', onderleggers: true, titelblok: false };
  const L = indeling(inst0);
  const PANEEL = 130; // breedte van de kolom rechts
  const kaartB = L.kader.b - PANEEL;
  let n = 0;
  for (const p of gegevens.punten) {
    n += 1; voortgang(`${p.code} · ${p.naam} (${n} van ${gegevens.punten.length})`, n, gegevens.punten.length, [p.code, p.naam].filter(Boolean).join(' · '));
    const opKaart = gegevens.kaart === false ? [] : [p.pos, p.netPos, ...p.verbruikers.map((v) => v.pos)].filter(Boolean);
    if (!opKaart.length) {
      doc.addPage([PB, PH], 'landscape');
      puntBlok(doc, plan, p, M, stijlKop(doc, S, {}) + 2, PB - 2 * M, S);
      continue;
    }
    const eigen = new Set(p.itemIds);
    const kader = geo.kader(opKaart.map((c) => ({ type: 'Point', coordinates: c })));
    const schaal = Math.max(250, passendeSchaal(kaartB * 0.8, L.kader.h * 0.8, kader));
    // Het midden schuift op, zodat alles in het stuk links van de kolom valt.
    const lat = (kader[1] + kader[3]) / 2;
    const mPerLng = 111320 * Math.cos((lat * Math.PI) / 180);
    const centrum = [(kader[0] + kader[2]) / 2 + ((PANEEL / 2) * schaal / 1000) / mPerLng, lat];
    // Enkel wat in beeld ligt meetekenen: het hele plan op elk blad maakt de PDF tientallen MB groot.
    const dLng = ((L.kader.b / 2) * schaal / 1000) / mPerLng; const dLat = ((L.kader.h / 2) * schaal / 1000) / 111320;
    const beeld = [centrum[0] - dLng, centrum[1] - dLat, centrum[0] + dLng, centrum[1] + dLat];
    const inBeeld = (it) => { if (!it.geometrie) return false; const k = geo.kader([it.geometrie]); return !!k && k[0] <= beeld[2] && k[2] >= beeld[0] && k[1] <= beeld[3] && k[3] >= beeld[1]; };
    const lijst = items.filter(inBeeld);
    const r = await maakPdf({
      plan, lagen, items: lijst, elementenMap, fase: null, voortgang: () => {}, doc,
      inst: {
        ...inst0, centrum, schaal, focus: eigen, grijs: true, dimmen: 0.35, camNamen: false, beeldKwaliteit: 0.68, // grijze, gedimde achtergrond: lichter bewaard scheelt de helft
       
        erbij: ({ doc: dd, project, kader: k }) => {
          dd.saveGraphicsState(); dd.rect(k.x, k.y, kaartB, k.h, null); dd.clip(); dd.discardPath();
          const pl = plaatser({ x: k.x, y: k.y, b: kaartB, h: k.h });
          const punten = p.verbruikers.filter((v) => v.pos).map((v) => ({ v, xy: project(v.pos) }));
          const bron = p.pos ? project(p.pos) : null;
          if (bron) pl.neem([bron[0] - 3, bron[1] - 3, bron[0] + 3, bron[1] + 3]);
          for (const { xy: [x, yy] } of punten) pl.neem([x - 2, yy - 2, x + 2, yy + 2]);
          if (bron) { for (const { xy: [x, yy] } of punten) { dd.setDrawColor(...NAVY); dd.setLineWidth(0.25); dd.setLineDashPattern([1.2, 1], 0); dd.line(bron[0], bron[1], x, yy); } dd.setLineDashPattern([], 0); }
          // Hybride: de vaste aansluiting die deze bron bijspringt, met een volle lijn ernaartoe.
          if (bron && p.netPos) { const [nx, ny] = project(p.netPos); dd.setDrawColor(...NAVY); dd.setLineWidth(0.5); dd.line(bron[0], bron[1], nx, ny); bolNaast(dd, pl, nx, ny, 3.4, 'Net', NAVY, 6); }
          if (bron) bolNaast(dd, pl, bron[0], bron[1], 4.6, p.code, NAVY, 10);
          for (const { v, xy: [x, yy] } of punten) bolNaast(dd, pl, x, yy, 3, String(v.nr), BLAUW, 7);
          dd.restoreGraphicsState();
          // De kolom rechts, over de kaart heen.
          dd.setFillColor(255, 255, 255); dd.rect(k.x + kaartB, k.y - 0.5, PANEEL + 0.5, k.h + 1, 'F');
          dd.setDrawColor(...LIJN); dd.setLineWidth(0.2); dd.rect(k.x, k.y, kaartB, k.h);
          dd.setFont('helvetica', 'normal'); dd.setFontSize(7); dd.setTextColor(...GRIJS); dd.text(`Schaal 1:${schaal}`, k.x + 2, k.y + k.h - 2); dd.setTextColor(0);
          const kaartBlad = dd.getCurrentPageInfo().pageNumber; voet(dd, plan); zonderVoet(dd, kaartBlad);
          puntBlok(dd, plan, p, k.x + kaartB + 6, k.y + 6, PANEEL - 6, S);
        },
      },
    });
    meldingen.push(...(r.meldingen || []));
  }
  stijlVoet(doc, S, { bron: [plan.editie_naam || plan.naam, 'Stroomnoden'].join(' · ') });
  return { doc, meldingen: [...new Set(meldingen)] };
}
