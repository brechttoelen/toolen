// Tab Crew in de fiche: tekent per zone, per taak en per dag, met open rij, tekorten en de stand uit Crewdesk.
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('../components/maps/merk', () => ({ heeftModule: () => true, getOrganisatie: () => null }));
const { default: TabCrew } = await import('../components/fiche/TabCrew.jsx');
const { postOpDag, dagNummer, wasTekst, plakBezetting } = await import('../components/maps/crew.js');

const zA = { id: 'za', naam: 'Eventzone - Hippodroom', kleur: '#0E7490', map: 'Crew', volgorde: 0 };
const zB = { id: 'zb', naam: 'Inkom', kleur: '#7C3AED', map: 'Crew', volgorde: 1 };
const punt = (id, naam, laag, slots, crewdesk) => ({ id, naam, laag_id: laag, soort: 'punt', geometrie: { type: 'Point', coordinates: [2.9, 51.2] }, velden: { post: { taak: 'Steward', slots }, ...(crewdesk ? { crewdesk } : {}) } });
const items = [
  punt('p1', 'Tribune', 'za', [{ id: 's1', dag: '2027-01-29', van: '08:00', tot: '13:00', aantal: 2 }, { id: 's2', dag: '2027-01-20', van: '07:00', tot: '15:00', aantal: 4 }],
    { slots: { s1: { shift_id: 'x1', bezet: 2, nodig: 2, verzonden: true, gewijzigd_na_verzenden: false, namen: [] }, s2: { shift_id: 'x2', bezet: 1, nodig: 4, verzonden: true, gewijzigd_na_verzenden: true, was: '2027-01-19 07:00-15:00', opnieuw: 1, namen: [] } } }),
  punt('p2', 'Oversteek', 'zb', [{ id: 's3', dag: '2027-01-30', van: '22:00', tot: '02:00', aantal: 1 }]),
  { id: 'hek', naam: 'Hek', soort: 'lijn', laag_id: 'x', geometrie: { type: 'LineString', coordinates: [[0, 0], [1, 1]] }, velden: {} },
];
const f = {
  plan: { id: 'plan', naam: 'WK', wedstrijd_van: '2027-01-29', wedstrijd_tot: '2027-01-31', instellingen: { crew: { event_id: 'ev', event_naam: 'WK Oostende', taken: [{ id: 't1', naam: 'Steward' }], dagen: ['2027-01-20', '2027-01-29', '2027-01-30'], wedstrijd: ['2027-01-29', '2027-01-30', '2027-01-31'] } } },
  items, lagen: [zA, zB], elementen: [], schrijven: true, postWijzig: vi.fn(),
};

describe('tab Crew', () => {
  it('per zone: zones, dagen, stand en wijziging', () => {
    const h = renderToStaticMarkup(<TabCrew f={f} />);
    expect(h).toContain('Eventzone - Hippodroom');
    expect(h).toContain('Inkom');
    expect(h).toContain('Tribune');
    expect(h).toContain('08:00-13:00');
    expect(h).toContain('22:00-02:00 (+1)');
    expect(h).toContain('was ');
    expect(h).toContain('1 moet opnieuw bevestigen');
    expect(h).toContain('Openen in Crewdesk');
    expect(h).not.toContain('Hek');
    expect(h).toMatch(/3\/7/); // 2+1 van 2+4+1
  });
  it('fase opbouw toont enkel de opbouwdag', () => {
    const h = renderToStaticMarkup(<TabCrew f={f} begin={{ fase: 'opbouw' }} />);
    expect(h).toContain('07:00-15:00');
    expect(h).not.toContain('08:00-13:00');
    expect(h).not.toContain('Oversteek');
  });
  it('enkel tekorten laat volzette posten weg', () => {
    const h = renderToStaticMarkup(<TabCrew f={f} begin={{ tekort: true, fase: 'wedstrijd' }} />);
    expect(h).toContain('Oversteek');
    expect(h).not.toContain('>Tribune<');
  });
  it('per taak en per dag tekenen', () => {
    expect(renderToStaticMarkup(<TabCrew f={f} begin={{ indeling: 'taak' }} />)).toContain('Steward');
    const d = renderToStaticMarkup(<TabCrew f={f} begin={{ indeling: 'dag' }} />);
    const een = renderToStaticMarkup(<TabCrew f={f} begin={{ indeling: 'dag', dag: '2027-01-29' }} />);
    expect(een).toContain('Tribune');
    expect(een).not.toContain('Oversteek');
    expect(een).toContain('<option value="">Alle dagen</option>');
    expect(d).toContain('Tijdvakken');
    expect(d).toContain('Oversteek');
  });
  it('open rij: bewerken met zone en tijdvakken', () => {
    const h = renderToStaticMarkup(<TabCrew f={f} begin={{ open: 'p1' }} />);
    expect(h).toContain('Post op de kaart');
    expect(h).toContain('pf-paneel');
    expect(h).toContain('Verplaatsen op de kaart');
    expect(h).toContain('Toch wijzigen');
  });
  it('zonder posten: uitleg', () => {
    expect(renderToStaticMarkup(<TabCrew f={{ ...f, items: [] }} />)).toContain('Nog geen stewardposten');
  });
});

describe('crew-hulp', () => {
  it('nachtshift telt ook de dag erna', () => {
    const it2 = { velden: { post: { slots: [{ dag: '2027-01-30', van: '22:00', tot: '02:00' }] } } };
    expect(postOpDag(it2, dagNummer('2027-01-31'))).toBe(true);
    expect(postOpDag(it2, dagNummer('2027-02-01'))).toBe(false);
  });
  it('was-tekst met andere dag', () => {
    expect(wasTekst('10:00-17:00')).toBe('10:00-17:00');
    expect(wasTekst('2027-01-29 10:00-17:00')).toMatch(/29.*10:00-17:00/);
  });
  it('plakken vervangt niet wat verzonden is', () => {
    const it3 = { velden: { post: { slots: [{ id: 'a', dag: '2027-01-29', van: '08:00', tot: '12:00', aantal: 1 }] }, crewdesk: { slots: { a: { verzonden: true } } } } };
    const r = plakBezetting(it3, { van: 'x', slots: [{ dag: '2027-01-29', van: '08:00', tot: '12:00', aantal: 2 }, { dag: '2027-01-30', van: '08:00', tot: '12:00', aantal: 2 }] }, true);
    expect(r.slots.map((s) => s.dag)).toEqual(['2027-01-29', '2027-01-30']);
    expect(r.slots[0].id).toBe('a');
  });
});

describe('algemene post (zonder plek op de kaart)', () => {
  const alg = { id: 'alg', naam: 'Op- en afbouw', laag_id: 'za', soort: 'punt', geometrie: { type: 'Point', coordinates: [2.9, 51.2] }, velden: { post: { algemeen: true, taak: 'Steward', slots: [{ id: 'g1', dag: '2027-01-20', van: '', tot: '', aantal: 6 }] } } };
  const f2 = { ...f, items: [...items, alg], postMaak: vi.fn(), postWis: vi.fn() };
  it('staat bovenaan in een eigen groep, met de knop om er een te maken', () => {
    const h = renderToStaticMarkup(<TabCrew f={f2} />);
    expect(h).toContain('Algemeen · zonder plek op de kaart');
    expect(h).toContain('+ Algemene post');
    expect(h.indexOf('Algemeen · zonder plek')).toBeLessThan(h.indexOf('Eventzone - Hippodroom'));
  });
  it('open: geen luchtfoto maar uitleg en verwijderen', () => {
    const h = renderToStaticMarkup(<TabCrew f={f2} begin={{ open: 'alg' }} />);
    expect(h).toContain('Algemene post');
    expect(h).toContain('Verwijderen');
    expect(h).not.toContain('Verplaatsen op de kaart');
  });
  it('telt niet mee in het kaartoverzicht', async () => {
    const { crewOverzicht } = await import('../components/maps/crew.js');
    expect(crewOverzicht([...items, alg], [zA, zB]).posten).toBe(2);
  });
});

describe('shiften uit Crewdesk zonder post', () => {
  const inst = { ...f.plan.instellingen.crew, taken: [{ id: 't9', naam: 'Side events' }], shiften: [
    { id: 'c1', taak_id: 't9', dag: '2027-01-28', van: '18:00', tot: '22:00', nodig: 4, bezet: 1, mensen: [{ n: 'Ludo V.', s: 'bevestigd' }], naam: 'Fanzone avond', locatie: 'Kursaal' },
    { id: 'c2', taak_id: 't9', dag: '2027-01-29', van: '18:00', tot: '22:00', nodig: 4, bezet: 0, mensen: [], naam: 'Fanzone avond', locatie: 'Kursaal' },
    { id: 'c3', taak_id: 't9', dag: '2027-01-20', van: '08:00', tot: '17:00', nodig: 6, bezet: 0, mensen: [], naam: 'Op- en afbouw', locatie: 'X', post: true },
    { id: 'x1', taak_id: 't9', dag: '2027-01-29', van: '08:00', tot: '13:00', nodig: 2, bezet: 2, mensen: [] },
  ] };
  const f3 = { ...f, plan: { ...f.plan, instellingen: { ...f.plan.instellingen, crew: inst } } };
  it('één rij per naam en locatie, zonder shiften van posten', async () => {
    const { externeRijen } = await import('../components/fiche/TabCrew.jsx');
    const r = externeRijen(inst, items.filter((x) => x.velden?.post));
    expect(r.map((x) => x.naam)).toEqual(['Fanzone avond']);
    expect(r[0].velden.post.slots).toHaveLength(2);
  });
  it('eigen groep in de tab, alleen bekijken bij openen', () => {
    const h = renderToStaticMarkup(<TabCrew f={f3} />);
    expect(h).toContain('Uit Crewdesk · zonder post');
    expect(h).toContain('Fanzone avond');
    expect(h).toContain('1 uit Crewdesk');
    const o = renderToStaticMarkup(<TabCrew f={f3} begin={{ open: 'cd:Fanzone avond|Kursaal' }} />);
    expect(o).toContain('aanpassen gebeurt daar');
    expect(o).toContain('Ludo V.');
    expect(o).toContain('/shifts/c1');
  });
});

describe('algemene post op de kaart', () => {
  it('naarGeojson tekent hem nergens', async () => {
    const { naarGeojson } = await import('../components/maps/stijl.js');
    const p = { id: 'a', naam: 'Algemeen', soort: 'punt', laag_id: 'za', geometrie: { type: 'Point', coordinates: [2.9, 51.2] }, stijl: { icoon: 'f-persoon', label: true }, velden: { post: { algemeen: true, slots: [] } } };
    const q = { ...p, id: 'b', naam: 'Kaartpost', velden: { post: { slots: [] } } };
    const r = naarGeojson([p, q], new Map([['za', zA]]), new Map());
    expect(JSON.stringify(r)).not.toContain('Algemeen');
    expect(JSON.stringify(r)).toContain('Kaartpost');
  });
});

describe('zone maken vanuit de fiche', () => {
  it('knop + Zone en lege zones zichtbaar', () => {
    const leeg = { id: 'zl', naam: 'Algemeen Event', kleur: '#7C3AED', map: 'Crew', volgorde: 9 };
    const h = renderToStaticMarkup(<TabCrew f={{ ...f, lagen: [...f.lagen, leeg], laagMaak: vi.fn() }} />);
    expect(h).toContain('+ Zone');
    expect(h).toContain('Algemeen Event');
    expect(h).toContain('Nog geen posten');
    expect(h).toContain('maak hier een algemene post');
  });
});
