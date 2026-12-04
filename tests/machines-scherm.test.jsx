import { it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';

vi.mock('../components/maps/db', () => ({ maps: () => ({}), sb: () => ({}), foutTekst: (e) => String(e?.message || e), wieBenIk: async () => null, magSchrijven: () => true }));
vi.mock('../components/maps/dialoog', () => ({ bevestig: async () => true, vraagTekst: async () => 'x', toonTekst: async () => {}, AppDialogen: () => null, useSluitBuiten: () => {} }));
vi.mock('../components/maps/tabelExport', () => ({ maakXlsx: async () => null, bewaarBestand: () => {} }));

import TabMachines from '../components/fiche/TabMachines';

const plan = { id: 'p', naam: 'WK', wedstrijd_van: '2027-01-30', wedstrijd_tot: '2027-01-31' };
const f = {
  plan, schrijven: true, items: [], lagen: [], elementen: [], wijzig: async () => true, voegToe: async () => null, wis: async () => true, meld: () => {},
  d: {
    leveranciers: [{ id: 'L', naam: 'N-C-M' }, { id: 'G', naam: 'Gigant' }], personen: [],
    site_leveranciers: [{ id: 'sl', leverancier_id: 'L', machines: true }],
    leveringen: [{ id: 'lv', site_leverancier_id: 'sl', soort: 'levering', anker: 'start', dag: -20 }, { id: 'op', site_leverancier_id: 'sl', soort: 'ophaling', anker: 'einde', dag: 3 }],
    bestelregels: [{ id: 'r1', site_leverancier_id: 'sl', wat: 'Gator diesel', aantal: 2, eenheid: 'st', levering_id: 'lv', ophaling_id: 'op', machine_nummers: ['001', '002'] }],
    taken: [{ id: 't1', titel: 'Opbouw VIP', wie_leverancier_id: 'G' }],
    taak_dagen: [{ id: 'd1', taak_id: 't1', anker: 'start', dag: -10 }],
    taak_machines: [{ id: 'm1', taak_id: 't1', soort: 'Gator diesel', nummer: '001' }, { id: 'm2', taak_id: null, soort: 'Gator diesel', nummer: '002', anker: 'start', dag: -12, dagen: 4, label: 'Sign crew' },
      { id: 'm3', taak_id: null, soort: 'Gator diesel', nummer: '002', anker: 'start', dag: -10, dagen: 2, label: 'Catering' }],
  },
};

it('tab Machines: toestellen met periode, blokjes over meerdere dagen, weken, botsing en de band onderaan', () => {
  const html = renderToString(<TabMachines f={f} naar={() => {}} />);
  for (const t of ['Gator diesel', 'toestellen', 'Week 2', 'Gigant', 'Sign crew', 'pf-mach-band', 'Botsingen', 'data-rij="gator diesel|002"']) expect(html).toContain(t);
  // Het blokje van Gigant staat op één dag; rij 002 heeft een overlap en tekent per dag.
  expect(html).toContain('class="blok bots"');
  expect(html.replace(/<!-- -->/g, '')).toMatch(/001<\/button><small>[^<]*10 jan/);
});
