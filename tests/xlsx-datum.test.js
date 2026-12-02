import { test, expect } from 'vitest';
import JSZip from 'jszip';
import { maakXlsx } from '../components/maps/tabelExport';
import { momentCel } from '../components/fiche/bestelling';

const lees = async (blob) => { const zip = await JSZip.loadAsync(await blob.arrayBuffer()); return { blad: await zip.file('xl/worksheets/sheet1.xml').async('string'), stijl: await zip.file('xl/styles.xml').async('string') }; };

test('een Date wordt een echte Excel-datum met datumopmaak', async () => {
  const { blad, stijl } = await lees(await maakXlsx([{ naam: 'x', rijen: [['Van', 'Aantal', 'Naam'], [new Date(2027, 0, 11), 3, 'Gator']] }]));
  expect(blad).toContain('<c r="A2" s="3"><v>46398</v></c>'); // 11 jan 2027
  expect(blad).toContain('<c r="B2"><v>3</v></c>');
  expect(stijl).toContain('formatCode="ddd dd/mm/yyyy"'); expect(stijl).toContain('<cellXfs count="4">');
});

test('momentCel: één vaste dag is een datum, een periode of een dag met uren blijft tekst', () => {
  const plan = { wedstrijd_van: '2027-01-30', wedstrijd_tot: '2027-01-31' };
  const d = momentCel(plan, { anker: 'start', dag: -19 });
  expect(d instanceof Date).toBe(true); expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2027, 0, 11]);
  expect(typeof momentCel(plan, { anker: 'start', dag: -19, uur_van: '08:00' })).toBe('string');
  expect(typeof momentCel(plan, { anker: 'start', dag: -19, dagen: 3 })).toBe('string');
  expect(typeof momentCel({}, { anker: 'start', dag: -19 })).toBe('string');
});
