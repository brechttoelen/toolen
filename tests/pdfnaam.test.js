import { describe, it, expect } from 'vitest';
import { jsPDF } from 'jspdf';
import { stempel, metStempel } from '../components/maps/pdfNaam';

describe('bestandsnaam van een PDF', () => {
  it('begint met datum en uur', () => {
    expect(stempel(new Date(2026, 11, 10, 20, 37))).toBe('261210 2037');
    expect(metStempel('Leverplan - Stad Oostende.pdf', new Date(2026, 0, 5, 8, 4))).toBe('260105 0804 Leverplan - Stad Oostende.pdf');
    expect(metStempel('261210 2037 Al gedaan.pdf')).toBe('261210 2037 Al gedaan.pdf');
  });
  it('jsPDF.save krijgt de naam met datum en uur', () => {
    expect(jsPDF.API.__metStempel).toBe(true);
  });
});
