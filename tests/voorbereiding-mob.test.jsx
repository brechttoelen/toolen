import { describe, it, expect, vi } from 'vitest';
import { renderToString as rts } from 'react-dom/server';

const renderToString = (x) => rts(x).replace(/<!-- -->/g, '');
vi.mock('../components/maps/db', () => ({ maps: () => ({}), sb: () => ({}), BUCKET: 'maps', foutTekst: (e) => String(e?.message || e), publiekeUrl: (p) => `/b/${p}`, magSchrijven: () => true }));

import { VbScherm } from '../components/mobiel/VoorbereidingMob';

const f = {
  plan: { id: 'p', wedstrijd_van: '2027-01-30', wedstrijd_tot: '2027-01-31', instellingen: { voorbereiding_themas: ['Bestellingen', 'Vergunningen'] } },
  d: { personen: [{ id: 'b', naam: 'Brecht Toelen' }, { id: 'l', naam: 'Lucas' }], site_rollen: [{ persoon_id: 'l' }], leveranciers: [{ id: 'x', naam: 'Triledgy' }] },
};
const t = { id: 't', titel: 'Triledgy update', soort: 'Bestellingen', status: 'wacht', wacht_op: null, wacht_sinds: '2026-12-05', wie_persoon_id: 'b', team: [], stappen: [{ id: 's', t: 'Offerte', klaar: false }], bijlagen: [], deadline_anker: 'start', deadline_dag: -14 };

describe('Voorbereiding op de gsm', () => {
  it('alles aanpasbaar voor wie mag bewerken', () => {
    const h = renderToString(<VbScherm t={t} f={f} planId="p" mag onTerug={() => {}} onZet={() => {}} onWeg={() => {}} />);
    expect(h).toContain('value="Triledgy update"');
    expect(h).toContain('aria-label="Deadline"');
    expect(h).toContain('value="2027-01-16"');
    expect(h).toContain('Brecht Toelen');
    expect(h).toContain('aria-label="Iemand toevoegen"');
    expect(h).toContain('aria-label="Thema"');
    expect(h).toContain('aria-label="Wacht op"');
    expect(h).toContain('aria-label="Wacht sinds"');
    expect(h).toContain('value="Offerte"');
    expect(h).toContain('Bijlage of foto toevoegen');
    expect(h).toContain('Taak verwijderen');
  });
  it('alleen lezen zonder rechten', () => {
    const h = renderToString(<VbScherm t={t} f={f} planId="p" mag={false} onTerug={() => {}} onZet={() => {}} onWeg={() => {}} />);
    expect(h).not.toContain('aria-label="Deadline"');
    expect(h).not.toContain('Taak verwijderen');
    expect(h).toContain('Triledgy update');
  });
});
