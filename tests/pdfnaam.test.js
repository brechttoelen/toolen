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

describe('bewaren van een PDF', () => {
  it('jsPDF.save werkt en downloadt met datum en uur vooraan', () => {
    const links = [];
    const oudDoc = globalThis.document; const oudUrl = globalThis.URL.createObjectURL;
    globalThis.document = { createElement: () => { const a = { click() { links.push(a.download); }, remove() {} }; return a; }, body: { appendChild() {} } };
    globalThis.URL.createObjectURL = () => 'blob:x'; globalThis.URL.revokeObjectURL = () => {};
    try {
      const doc = new jsPDF(); doc.text('proef', 10, 10);
      expect(() => doc.save('Leverplan.pdf')).not.toThrow();
      expect(links[0]).toMatch(/^\d{6} \d{4} Leverplan\.pdf$/);
    } finally { globalThis.document = oudDoc; globalThis.URL.createObjectURL = oudUrl; }
  });
});
