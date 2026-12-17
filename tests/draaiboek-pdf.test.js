import { describe, it, expect } from 'vitest';
import { jsPDF } from 'jspdf';
import { draaiboekRegels, filter, soortenVan, STANDAARD_KEUZES } from '../components/fiche/draaiboekPdf';
import { kop, voet, tabel, technischBlad, STANDAARD } from '../components/maps/pdfStijl';

const plan = { id: 'p', naam: 'WK', editie_naam: 'WK Oostende', wedstrijd_van: '2027-01-29', wedstrijd_tot: '2027-01-31', instellingen: {} };
const f = {
  plan, items: [{ id: 'i1', naam: 'Hippo Dome' }], lagen: [],
  d: {
    taken: [{ id: 't1', titel: 'Opening terrein', soort: 'Programma' }, { id: 't2', titel: 'Hekken plaatsen', soort: 'Opbouw', wie_persoon_id: 'pp' }, { id: 't3', titel: 'Voorbereiden', soort: 'Taak', voorbereiding: true }],
    taak_dagen: [{ id: 'd1', taak_id: 't1', anker: 'start', dag: 0, uur_van: '08:30:00', status: 'bevestigd' }, { id: 'd2', taak_id: 't2', anker: 'start', dag: -2, uur_van: '07:00:00', uur_tot: '12:00:00', status: 'open' }, { id: 'd3', taak_id: 't3', anker: 'start', dag: -10 }],
    taak_koppelingen: [{ taak_id: 't2', item_id: 'i1' }],
    leveringen: [{ id: 'l1', site_leverancier_id: 's1', soort: 'levering', anker: 'start', dag: -3, uur_van: '09:00:00', item_ids: ['i1'], status: 'bevestigd' }],
    site_leveranciers: [{ id: 's1', leverancier_id: 'lv' }], leveranciers: [{ id: 'lv', naam: 'Odeka', telefoon: '+32 1' }], personen: [{ id: 'pp', naam: 'Kevin', telefoon: '+32 2' }],
  },
};

describe('draaiboek als PDF', () => {
  it('maakt regels uit taken en leveringen, zonder voorbereiding, op volgorde', () => {
    const r = draaiboekRegels(f);
    expect(r.map((x) => x.wat)).toEqual(['Levering Odeka', 'Hekken plaatsen', 'Opening terrein']);
    expect(r[1]).toMatchObject({ uur: '07:00', uurTot: '12:00', wie: 'Kevin', contact: '+32 2', items: 'Hippo Dome', team: true });
    expect(r[0]).toMatchObject({ soort: 'Levering', contact: '+32 1', levIds: ['lv'] });
    expect(soortenVan(r)).toEqual(['Levering', 'Opbouw', 'Programma']);
  });
  it('filtert op periode, soort, wie en status', () => {
    const r = draaiboekRegels(f); const k = STANDAARD_KEUZES;
    expect(filter(f, r, { ...k, periode: 'event' }).map((x) => x.wat)).toEqual(['Opening terrein']);
    expect(filter(f, r, { ...k, periode: 'opbouw' })).toHaveLength(2);
    expect(filter(f, r, { ...k, soorten: ['Programma'] })).toHaveLength(1);
    expect(filter(f, r, { ...k, wie: 'team' }).map((x) => x.wat)).toEqual(['Hekken plaatsen']);
    expect(filter(f, r, { ...k, wie: 'leverancier', leverancier: 'lv' })).toHaveLength(1);
    expect(filter(f, r, { ...k, bevestigd: true })).toHaveLength(2);
    expect(filter(f, r, { ...k, periode: 'datum', van: '2027-01-27', tot: '2027-01-28' }).map((x) => x.wat)).toEqual(['Hekken plaatsen']);
  });
  it('tekent kop, tabel over meerdere bladen en een voet met bladnummers', () => {
    const S = { ...STANDAARD, logo: null, rechtsboven: null, linksonder: null, letters: null, balkRgb: [0, 0, 0], balkTekstRgb: [255, 255, 255], organisatie: 'FC', event: 'WK', gemaakt: '17-12-2026 06:00' };
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
    const y = kop(doc, S, { titel: 'Draaiboek', sub: 'Test' });
    expect(y).toBeGreaterThan(30);
    tabel(doc, S, y, [{ titel: 'Uur' }, { titel: 'Wat', breedte: 3 }], Array.from({ length: 80 }, (_, i) => [`${i}`, 'Regel']));
    expect(doc.getNumberOfPages()).toBeGreaterThan(1);
    voet(doc, S);
    const a3 = new jsPDF({ unit: 'mm', format: 'a3', orientation: 'landscape' });
    const { vlak, kolom } = technischBlad(a3, S, { tekening: 'Overzicht', schaal: '1:1000' });
    expect(vlak.w).toBeGreaterThan(300); expect(kolom.w).toBeGreaterThan(50);
  });
});
