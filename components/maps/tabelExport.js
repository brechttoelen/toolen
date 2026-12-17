'use client';

// Tabellen als echt Excel-bestand (.xlsx) of als PDF, voor bestel- en leverlijsten.
// xlsx: zelf opgebouwd (SpreadsheetML in een zip via jszip): vette kop, kop vastgezet, filter, kolombreedtes,
// getallen als getal en links als hyperlink. PDF: jsPDF, A4, kop met plan en leverancier, tabel over meerdere pagina's.
import JSZip from 'jszip';
import { jsPDF } from 'jspdf';
import { kop, voet, tabel, nuTekst, STANDAARD } from './pdfStijl';
import './pdfNaam';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
const kolNaam = (i) => { let s = ''; i += 1; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
const isGetal = (v) => typeof v === 'number' && Number.isFinite(v);
// Een Date wordt een echte Excel-datum (sorteren, filteren en rekenen werkt), getoond als "ma 11/01/2027".
const isDatum = (v) => v instanceof Date && !Number.isNaN(v.getTime());
const excelDag = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5 + 25569;
const isLink = (v) => typeof v === 'string' && /^https?:\/\//.test(v);

function blad(rijen, kopRijen) {
  const n = Math.max(...rijen.map((r) => r.length));
  const breed = Array.from({ length: n }, (_, c) => Math.min(60, Math.max(8, ...rijen.map((r) => (isLink(r[c]) ? 14 : isDatum(r[c]) ? 16 : String(r[c] ?? '').length + 2)))));
  const links = [];
  const xml = rijen.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => {
    const ref = `${kolNaam(ci)}${ri + 1}`; const kop = ri < kopRijen;
    if (v === '' || v == null) return '';
    if (isDatum(v)) return `<c r="${ref}" s="3"><v>${excelDag(v)}</v></c>`;
    if (isGetal(v)) return `<c r="${ref}"${kop ? ' s="1"' : ''}><v>${v}</v></c>`;
    if (isLink(v)) { links.push([ref, v]); return `<c r="${ref}" t="inlineStr" s="2"><is><t>Kaart</t></is></c>`; }
    return `<c r="${ref}" t="inlineStr"${kop ? ' s="1"' : ''}><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  }).join('')}</row>`).join('');
  const laatste = `${kolNaam(n - 1)}${rijen.length}`;
  return {
    xml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetViews><sheetView workbookViewId="0">${kopRijen ? `<pane ySplit="${kopRijen}" topLeftCell="A${kopRijen + 1}" activePane="bottomLeft" state="frozen"/>` : ''}</sheetView></sheetViews>
<cols>${breed.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>
<sheetData>${xml}</sheetData>
${kopRijen && rijen.length > kopRijen ? `<autoFilter ref="A${kopRijen}:${laatste}"/>` : ''}
${links.length ? `<hyperlinks>${links.map(([ref], i) => `<hyperlink ref="${ref}" r:id="rId${i + 1}"/>`).join('')}</hyperlinks>` : ''}
</worksheet>`,
    rels: links.length ? `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${links.map(([, url], i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${esc(url)}" TargetMode="External"/>`).join('')}</Relationships>` : null,
  };
}

// bladen: [{ naam, rijen: [[...kop], [...], ...] }] — de eerste rij is de kop.
export async function maakXlsx(bladen) {
  const zip = new JSZip();
  const namen = bladen.map((b, i) => (String(b.naam || `Blad ${i + 1}`).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || `Blad ${i + 1}`));
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${bladen.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`);
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  zip.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${namen.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`);
  zip.file('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${bladen.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${bladen.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  zip.file('xl/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="ddd dd/mm/yyyy"/></numFmts>
<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><u/><sz val="11"/><color rgb="FF0563C1"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEDEDEB"/></patternFill></fill></fills>
<borders count="1"><border/></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left"/></xf></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`);
  bladen.forEach((b, i) => {
    const { xml, rels } = blad(b.rijen, b.rijen.length ? 1 : 0);
    zip.file(`xl/worksheets/sheet${i + 1}.xml`, xml);
    if (rels) zip.file(`xl/worksheets/_rels/sheet${i + 1}.xml.rels`, rels);
  });
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

// PDF-tabel in de huisstijl van het event (stijl: uit laadPdfStijl). kop: titel + regels, rijen: eerste rij = kolomkoppen.
// breedtes: relatief per kolom. rechts: kolomindexen die rechts uitlijnen (aantallen). Rijen met enkel een naam in de
// eerste kolom zijn een tussenkop.
export function maakPdf({ titel, regels = [], rijen, breedtes, rechts = [], liggend = false, stijl = null }) {
  const S = stijl || { ...STANDAARD, logo: null, rechtsboven: null, linksonder: null, letters: null, balkRgb: [0, 0, 0], balkTekstRgb: [255, 255, 255], gemaakt: nuTekst(), organisatie: '', event: '' };
  const doc = new jsPDF({ orientation: liggend ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' });
  const [kopRij, ...data] = rijen;
  const kolommen = kopRij.map((k, i) => ({ titel: k, breedte: breedtes?.[i] || 1, rechts: rechts.includes(i), vet: (r) => r.__tussen }));
  const y = kop(doc, S, { titel, sub: regels.filter(Boolean).join(' · ') });
  tabel(doc, S, y, kolommen, data.map((r) => { const tussen = r.length > 1 && r.slice(1).every((v) => v === '' || v == null); const x = r.map((v) => v ?? ''); x.__tussen = tussen; return x; }),
    { opNieuwBlad: () => kop(doc, S, { titel: `${titel} (vervolg)` }) });
  voet(doc, S, { bron: titel });
  return doc.output('blob');
}

export function bewaarBestand(blob, naam) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = naam.replace(/[\\/:*?"<>|]/g, ''); a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
