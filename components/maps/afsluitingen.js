// Wegafsluitingen: de lijst voor de politievergunning, als Excel (CSV) of PDF.
import { middelpunt, lengte } from './geo';

export const AFS = { volledig: 'Volledig afgesloten', plaatselijk: 'Plaatselijk verkeer', eenrichting: 'Eenrichting', parkeerverbod: 'Parkeerverbod' };
export const afsluitingenVan = (items) => items.filter((i) => i.velden?.afsluiting?.soort && i.geometrie);
const tijd = (t) => (t ? new Date(t).toLocaleString('nl-BE', { dateStyle: 'short', timeStyle: 'short' }) : '');

export function afsluitingenCsv(plan, items) {
  const r = [['Straat', 'Soort', 'Van', 'Tot', 'Lengte (m)', 'Naam', 'Breedtegraad', 'Lengtegraad']];
  for (const i of afsluitingenVan(items)) {
    const a = i.velden.afsluiting; const m = middelpunt(i.geometrie) || [];
    r.push([a.straat || '', AFS[a.soort] || a.soort, tijd(a.van), tijd(a.tot), i.geometrie.type === 'LineString' ? Math.round(lengte(i.geometrie)) : '', i.naam || '', m[1]?.toFixed(6) || '', m[0]?.toFixed(6) || '']);
  }
  const blob = new Blob(['﻿' + r.map((x) => x.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `Wegafsluitingen - ${plan.naam}.csv`; a.click();
}

export async function afsluitingenPdf(plan, items) {
  const { jsPDF } = await import('jspdf'); await import('./pdfNaam');
  const { laadPdfStijl, kop, voet, tabel } = await import('./pdfStijl');
  const S = await laadPdfStijl(plan);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const titel = `Wegafsluitingen · ${plan.editie_naam || plan.naam}`;
  const y = kop(doc, S, { titel, sub: [plan.naam, plan.locatie, `versie ${plan.versie}`].filter(Boolean).join(' · ') });
  const rijen = [...afsluitingenVan(items)].sort((a, b) => String(a.velden.afsluiting.van || '').localeCompare(String(b.velden.afsluiting.van || ''))).map((i) => {
    const a = i.velden.afsluiting;
    return [a.straat || i.naam || '', AFS[a.soort] || a.soort, tijd(a.van), tijd(a.tot), i.geometrie.type === 'LineString' ? `${Math.round(lengte(i.geometrie))} m` : '', i.notitie || ''];
  });
  tabel(doc, S, y, [{ titel: 'Straat', breedte: 3, vet: true }, { titel: 'Soort', breedte: 2 }, { titel: 'Van', breedte: 1.6 }, { titel: 'Tot', breedte: 1.6 }, { titel: 'Lengte', breedte: 1, rechts: true }, { titel: 'Opmerking', breedte: 3 }], rijen,
    { opNieuwBlad: () => kop(doc, S, { titel: `${titel} (vervolg)` }) });
  voet(doc, S, { bron: titel });
  doc.save(`Wegafsluitingen - ${plan.naam}.pdf`.replace(/[\\/:*?"<>|]/g, ''));
}
