'use client';

// De lijst regels van een leverancier als liggende tabel in een PDF: Omschrijving, Aantal, Levering, Ophaling,
// Locatie, Opmerking, in de volgorde van de leverdag. Een reservering die nog niet over leverpunten verdeeld is,
// staat er als één regel met haar periode, zonder punt en locatie.
// Gebruikt door de leverfiche (enkel de tabel) en als eerste blad van het leverplan.
import { jsPDF } from 'jspdf';
import '../maps/pdfNaam';
import { leverLabel } from '../maps/leverpunten';
import { kop as stijlKop, onder } from '../maps/pdfStijl';

const ZWART = [16, 24, 40]; const GRIJS = [91, 100, 114];
const dagTekst = (d) => { if (!d) return ''; const x = new Date(`${d}T12:00:00`); return Number.isNaN(x.getTime()) ? d : new Intl.DateTimeFormat('nl-BE', { weekday: 'short', day: 'numeric', month: 'short' }).format(x).replace(/\./g, '').replace(/^./, (c) => c.toUpperCase()); };
const getal = (n) => Number(n || 0).toLocaleString('nl-BE');
// Een moment in twee delen: de dag (met t/m) en daaronder het uur (van–tot).
const moment = (dag, tot, uur, uurTot) => ({ dag: [dagTekst(dag), tot && tot !== dag ? `t/m ${dagTekst(tot)}` : ''].filter(Boolean).join(' '), uur: uur ? `${String(uur).slice(0, 5)}${uurTot ? `–${String(uurTot).slice(0, 5)}` : ''}` : '' });

// De rijen van de tabel, in volgorde. Een opmerking van een levering staat één keer, bij haar eerste regel.
export function lijstRijen(regels) {
  const dag = (r) => (r.lp ? r.lp.dag : r.dag) || '9999';
  const volg = [...regels].sort((a, b) => dag(a).localeCompare(dag(b)) || String(a.lp?.uur || '').localeCompare(String(b.lp?.uur || '')) || (a.lp?.nr || 999) - (b.lp?.nr || 999) || (!!a.res - !!b.res) || a.wat.localeCompare(b.wat, 'nl'));
  const gezien = new Set();
  return volg.map((r) => {
    const eerste = r.lp && !gezien.has(r.lp.id); if (r.lp) gezien.add(r.lp.id);
    const opm = [eerste ? r.lp.opmerking : '', r.opmerking].filter(Boolean).join(' · ');
    return {
      wat: r.wat,
      aantal: `${getal(r.aantal)}${r.eenheid === 'm' ? ' m' : ''}`, n: r.aantal, eenheid: r.eenheid,
      ...(() => { const l = r.lp ? moment(r.lp.dag, r.lp.dag_tot, r.lp.uur, r.lp.uur_tot) : moment(r.dag, '', r.uur, r.uurTot); const o = r.lp ? moment(r.lp.ophaal_dag, r.lp.ophaal_dag_tot, r.lp.ophaal_uur, r.lp.ophaal_uur_tot) : moment(r.ophaal, '', r.ophaalUur, r.ophaalUurTot); return { levering: l.dag, leveringUur: l.uur, ophaling: o.dag, ophalingUur: o.uur }; })(),
      punt: r.lp ? leverLabel(r.lp) : '',
      locatie: r.lp ? r.lp.naam || '' : r.res ? '' : r.bestel ? r.locatie || '' : r.gepland ? ['Op de plek', r.moment].filter(Boolean).join(' · ') : 'Op de kaart, nog zonder leverpunt',
      opmerking: opm,
      vrij: !r.lp && !r.gepland,
    };
  });
}

// Tekent de tabel op liggende bladen van doc. nieuwBlad() voegt een liggend blad toe (of hergebruikt het eerste).
export function tekenLijst(doc, { titel, sub, kop, regels, voet, nieuwBlad, stijl = null }) {
  const LW = 297; const LH = 210; const M = 14; const LB = LW - 2 * M;
  // Smalle kolommen voor aantal en momenten (uur onder de dag); de rest gaat naar omschrijving, locatie en opmerking.
  const kol = [52, 16, 28, 28, 62, LB - 186];
  const kx = kol.map((_, n) => M + kol.slice(0, n).reduce((a, b) => a + b, 0));
  const tekst = (t, x, y, { maat = 9, vet = false, kleur = ZWART, rechts = false } = {}) => { doc.setFont('helvetica', vet ? 'bold' : 'normal'); doc.setFontSize(maat); doc.setTextColor(kleur[0], kleur[1], kleur[2]); doc.text(String(t ?? ''), x, y, rechts ? { align: 'right' } : undefined); };
  const snij = (t, w, max = 4) => (t ? doc.setFont('helvetica', 'normal').setFontSize(9).splitTextToSize(String(t), w - 3).slice(0, max) : []);
  const blad = (vervolg) => {
    nieuwBlad();
    if (stijl) {
      const y0 = stijlKop(doc, stijl, { titel: `${titel} · ${sub}${vervolg ? ' · vervolg' : ''}`, sub: kop });
      ['Omschrijving', 'Aantal', 'Levering', 'Ophaling', 'Locatie', 'Opmerking'].forEach((t, n) => tekst(t, n === 1 ? kx[1] + kol[1] - 3 : kx[n] + 1.5, y0 + 4, { maat: 7.5, vet: true, kleur: GRIJS, rechts: n === 1 }));
      doc.setDrawColor(...ZWART); doc.setLineWidth(0.4); doc.line(M, y0 + 5.8, M + LB, y0 + 5.8);
      return y0 + 11;
    }
    tekst(titel, M, 18, { maat: 18, vet: true }); doc.setFontSize(18); const tw = doc.getTextWidth(titel);
    tekst(`${sub}${vervolg ? ' · vervolg' : ''}`, M + tw + 5, 18, { maat: 10, kleur: GRIJS });
    if (kop) tekst(kop, M, 24, { maat: 9, kleur: GRIJS });
    doc.setFillColor(...ZWART); doc.rect(M, 29, LB, 7, 'F');
    ['Omschrijving', 'Aantal', 'Levering', 'Ophaling', 'Locatie', 'Opmerking'].forEach((t, n) => tekst(t, n === 1 ? kx[1] + kol[1] - 3 : kx[n] + 1.5, 33.8, { maat: 8.5, vet: true, kleur: [255, 255, 255], rechts: n === 1 }));
    return 41.5;
  };
  let y = blad(false);
  const rijen = lijstRijen(regels);
  for (const r of rijen) {
    const wat = snij(r.wat, kol[0]); const waar = snij(r.locatie, kol[4]); const opm = snij(r.opmerking, kol[5], 8);
    const h = Math.max(1, wat.length, waar.length, opm.length, r.leveringUur || r.ophalingUur ? 2 : 1) * 4.3 + 2.6;
    if (y + h > (stijl ? onder(doc, stijl) : LH - 14)) { if (!stijl) voet?.(); y = blad(true); }
    wat.forEach((t, n) => tekst(t, kx[0] + 1.5, y + n * 4.3));
    tekst(r.aantal, kx[1] + kol[1] - 3, y, { vet: true, rechts: true });
    tekst(r.levering, kx[2] + 1.5, y); if (r.leveringUur) tekst(r.leveringUur, kx[2] + 1.5, y + 4.3, { kleur: GRIJS });
    tekst(r.ophaling, kx[3] + 1.5, y); if (r.ophalingUur) tekst(r.ophalingUur, kx[3] + 1.5, y + 4.3, { kleur: GRIJS });
    waar.forEach((t, n) => tekst(t, kx[4] + 1.5, y + n * 4.3));
    opm.forEach((t, n) => tekst(t, kx[5] + 1.5, y + n * 4.3));
    y += h; doc.setDrawColor(208, 213, 221); doc.setLineWidth(0.2); doc.line(M, y - 3.4, M + LB, y - 3.4);
  }
  if (!rijen.length) tekst('Nog geen regels.', M, y, { kleur: GRIJS });
  if (!stijl) voet?.();
}

// Leverfiche: enkel de tabel, voor één leverancier.
export function maakLijstPdf({ plan, leverancier, wat = '', regels }) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
  let eerste = true;
  const datum = new Date().toLocaleDateString('nl-BE', { day: 'numeric', month: 'short', year: 'numeric' });
  const leverpunten = new Set(regels.filter((r) => r.lp).map((r) => r.lp.plek || r.lp.id)).size;
  tekenLijst(doc, {
    titel: 'Leverfiche', sub: [leverancier, wat, `${leverpunten} ${leverpunten === 1 ? 'leverpunt' : 'leverpunten'}`].filter(Boolean).join(' · '),
    kop: [plan.naam, plan.editie_naam, plan.locatie].filter(Boolean).join(' · '), regels,
    nieuwBlad: () => { if (!eerste) doc.addPage('a4', 'landscape'); eerste = false; },
    voet: () => { doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...GRIJS); doc.text([plan.naam, `Leverfiche ${leverancier}`, datum].filter(Boolean).join(' · '), 14, 202); },
  });
  return doc;
}
