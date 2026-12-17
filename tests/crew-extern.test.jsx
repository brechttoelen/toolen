// Crew: posten van een externe partij (leverancier van de site): datamodel, kleuren, tabs in de fiche, paneel en briefing.
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('../components/maps/merk', () => ({ heeftModule: () => true, getOrganisatie: () => null }));
const { default: TabCrew } = await import('../components/fiche/TabCrew.jsx');
const { CrewDetail } = await import('../components/maps/CrewPaneel.jsx');
const { externVan, externPatch, partijLijst, rollenVan, vrijeKleur, partijTotalen, EXTERN_KLEUREN, EXTERN_ICOON, GEEN_KLEUR, STD_ROLLEN } = await import('../components/maps/crewExtern.js');
const { crewOverzicht } = await import('../components/maps/crew.js');
const { briefingPosten, crewOnderdeel } = await import('../components/maps/crewExtern.js');
const { crewLijst, crewDagen, dagLang, CREW_T } = await import('../components/maps/crewPdf.js');
const { SOORT_NAAM, onderdeelMeta } = await import('../components/maps/ontvangers.js');

const zA = { id: 'za', naam: 'Eventzone - Hippodroom', kleur: '#0E7490', map: 'Crew', volgorde: 0 };
const punt = (id, naam, slots, extra = {}) => ({ id, naam, laag_id: 'za', soort: 'punt', geometrie: { type: 'Point', coordinates: [2.9, 51.2] }, stijl: { kleur: '#0E7490', icoon: 'f-persoon', label: true }, velden: { post: { taak: 'Steward', slots, ...extra } } });
const eigenPost = { ...punt('p1', 'Nooddoorgang', [{ id: 's1', dag: '2027-01-29', van: '07:00', tot: '19:00', aantal: 4 }]), velden: { post: { taak: 'Steward', slots: [{ id: 's1', dag: '2027-01-29', van: '07:00', tot: '19:00', aantal: 4 }] }, crewdesk: { slots: { s1: { shift_id: 'x1', bezet: 1, nodig: 4 } } } } };
const secPost = punt('p2', 'Toegangscontrole', [{ id: 's2', dag: '2027-01-29', van: '19:00', tot: '07:00', aantal: 2 }, { id: 's3', dag: '2027-01-30', van: '07:00', tot: '19:00', aantal: 3 }], { extern: { sl: 'sl1', rol: 'Security agent' } });
const parkPost = punt('p3', 'Parking P3', [{ id: 's4', dag: '2027-01-30', van: '08:00', tot: '18:00', aantal: 1 }], { extern: { sl: 'sl2', rol: 'Parkeerwachter' } });
const siteLev = [
  { id: 'sl1', leverancier_id: 'l1', crew_kleur: '#7A2E8E', created_at: '2026-12-01' },
  { id: 'sl2', leverancier_id: 'l2', crew_kleur: null, created_at: '2026-12-02' },
  { id: 'sl3', leverancier_id: 'l3', crew_kleur: null, created_at: '2026-12-03' },
];
const leveranciers = [{ id: 'l1', naam: 'Securitas' }, { id: 'l2', naam: 'Parkeerfirma' }, { id: 'l3', naam: 'Altiro' }];
const f = {
  plan: { id: 'plan', naam: 'WK', organisatie_id: 'org', wedstrijd_van: '2027-01-29', wedstrijd_tot: '2027-01-31', instellingen: { crew: { event_id: 'ev', event_naam: 'WK Oostende', taken: [{ id: 't1', naam: 'Steward' }], dagen: ['2027-01-29', '2027-01-30'] } } },
  items: [eigenPost, secPost, parkPost], lagen: [zA], elementen: [], schrijven: true, postWijzig: vi.fn(), wijzig: vi.fn(async () => true), voegToe: vi.fn(), meld: vi.fn(),
  d: { site_leveranciers: siteLev, leveranciers },
};

describe('datamodel extern', () => {
  it('externVan en externPatch: naar extern en terug', () => {
    expect(externVan(eigenPost)).toBeNull();
    expect(externVan(secPost)).toEqual({ sl: 'sl1', rol: 'Security agent' });
    const p = externPatch(eigenPost, { sl: 'sl1', rol: '  Brandwacht ' }, '#7A2E8E');
    expect(p.velden.post.extern).toMatchObject({ sl: 'sl1', rol: 'Brandwacht', stijl_was: { kleur: '#0E7490', icoon: 'f-persoon' } });
    expect(p.velden.post.slots).toHaveLength(1);
    expect(p.velden.crewdesk).toBeNull(); // stand uit Crewdesk weg
    expect(p.stijl).toMatchObject({ kleur: '#7A2E8E', icoon: EXTERN_ICOON, label: true });
    const terug = externPatch({ ...eigenPost, ...p, velden: p.velden }, null);
    expect(terug.velden.post.extern).toBeUndefined();
    expect(terug.stijl).toMatchObject({ kleur: '#0E7490', icoon: 'f-persoon' });
    expect(externPatch(eigenPost, null)).toBeNull(); // al eigen crew
  });
  it('andere partij behoudt de oorspronkelijke stijl om naar terug te keren', () => {
    const een = { ...eigenPost, ...externPatch(eigenPost, { sl: 'sl1' }, '#7A2E8E') };
    const twee = externPatch(een, { sl: 'sl2', rol: null }, '#B54708');
    expect(twee.velden.post.extern.stijl_was).toEqual({ kleur: '#0E7490', icoon: 'f-persoon' });
    expect(twee.stijl.kleur).toBe('#B54708');
  });
  it('partijen, kleuren, rollen en totalen', () => {
    const l = partijLijst(siteLev, leveranciers);
    expect(l.map((x) => x.naam)).toEqual(['Altiro', 'Parkeerfirma', 'Securitas']);
    expect(l.find((x) => x.id === 'sl1').kleur).toBe('#7A2E8E');
    expect(l.find((x) => x.id === 'sl2').kleur).toBe(GEEN_KLEUR);
    expect(vrijeKleur(l)).toBe(EXTERN_KLEUREN[0]);
    expect(vrijeKleur([{ crew_kleur: EXTERN_KLEUREN[0] }])).toBe(EXTERN_KLEUREN[1]);
    expect(partijLijst([{ id: 'x', leverancier_id: 'q', leveranciers: { naam: 'Via join' } }], null)[0].naam).toBe('Via join');
    const r = rollenVan([...f.items, punt('p9', 'x', [], { extern: { sl: 'sl1', rol: 'Ordedienst' } })]);
    expect(r).toEqual(expect.arrayContaining([...STD_ROLLEN, 'Ordedienst']));
    const t = partijTotalen(f.items);
    expect(t.get('sl1')).toMatchObject({ posten: 1, plaatsen: 5 });
    expect(t.get('sl2')).toMatchObject({ posten: 1, plaatsen: 1 });
    expect(t.has('sl3')).toBe(false);
  });
  it('externe posten tellen niet mee in de bezetting van eigen crew', () => {
    const r = crewOverzicht(f.items, [zA]);
    expect(r.posten).toBe(3);
    expect(r.nodig).toBe(4);
    expect(r.bezet).toBe(1);
    expect(r.zones[0].extern).toBe(2);
  });
});

describe('fiche › Crew met tabs per partij', () => {
  it('tab Crewdesk: enkel eigen posten, tabs per partij met aantallen', () => {
    const h = renderToStaticMarkup(<TabCrew f={f} />);
    expect(h).toContain('role="tablist"');
    expect(h).toContain('>Crewdesk<');
    expect(h).toContain('Securitas');
    expect(h).toContain('Parkeerfirma');
    expect(h).not.toContain('Altiro'); // partij zonder posten krijgt geen tab
    expect(h).toContain('Nooddoorgang');
    expect(h).not.toContain('Toegangscontrole');
    expect(h).toContain('1/4');
    expect(h).toContain('2 extern');
  });
  it('tab van een partij: haar posten, rollen, plaatsen en briefing', () => {
    const h = renderToStaticMarkup(<TabCrew f={f} begin={{ tab: 'sl1' }} />);
    expect(h).toContain('Toegangscontrole');
    expect(h).not.toContain('Nooddoorgang');
    expect(h).not.toContain('Parking P3');
    expect(h).toContain('Security agent');
    expect(h).toContain('19:00-07:00 (+1)');
    expect(h).toContain('plaatsen te leveren door de partij');
    expect(h).toMatch(/>5</);
    expect(h).toContain('Per rol');
    expect(h).toContain('Deellink openen');
    expect(h).toContain('Deellink kopiëren');
    expect(h).toContain('>PDF<');
    expect(h).toContain('>CSV<');
    expect(h).not.toContain('Deellink uitzetten'); // nog geen link
    expect(h).not.toContain('Enkel tekorten');
    expect(h).not.toContain('Openen in Crewdesk');
    expect(h).toContain('#7A2E8E');
  });
  it('onbekende partij krijgt een eigen tab, zonder deellink', () => {
    const weg = { ...f, items: [...f.items, punt('p4', 'Wees', [], { extern: { sl: 'slX', rol: null } })] };
    const h2 = renderToStaticMarkup(<TabCrew f={weg} begin={{ tab: 'slX' }} />);
    expect(h2).toContain('Onbekende partij');
    expect(h2).toContain('Wees');
    expect(h2).not.toContain('Deellink openen');
  });
  it('zonder externe posten: geen tabs', () => {
    const h = renderToStaticMarkup(<TabCrew f={{ ...f, items: [eigenPost] }} />);
    expect(h).not.toContain('role="tablist"');
  });
});

describe('paneel van een post', () => {
  const partijen = { lijst: partijLijst(siteLev, leveranciers), nieuw: vi.fn() };
  it('eigen crew: keuze zichtbaar, taak in Crewdesk', () => {
    const h = renderToStaticMarkup(<CrewDetail plan={f.plan} item={eigenPost} schrijven onWijzigItem={() => {}} zones={[zA]} partijen={partijen} scrollNaar={false} />);
    expect(h).toContain('Wie bemant deze post?');
    expect(h).toContain('Taak in Crewdesk');
    expect(h).toContain('ingepland in Crewdesk');
    expect(h).not.toContain('Partij');
  });
  it('extern: partij en rol, geen taak en geen Crewdesk', () => {
    const h = renderToStaticMarkup(<CrewDetail plan={f.plan} item={secPost} schrijven onWijzigItem={() => {}} zones={[zA]} partijen={partijen} rollen={['Security agent', 'Brandwacht']} scrollNaar={false} />);
    expect(h).toContain('Partij');
    expect(h).toContain('Securitas');
    expect(h).toContain('+ Nieuwe partij');
    expect(h).toContain('+ Nieuwe rol');
    expect(h).toContain('Brandwacht');
    expect(h).not.toContain('Taak in Crewdesk');
    expect(h).not.toContain('ingepland in Crewdesk');
    expect(h).toContain('Geen shiften in Crewdesk');
    expect(h).toContain('3 × Security agent');
    expect(h).toContain('Instructie voor de partij');
  });
  it('zonder partijen (bv. ander scherm): geen keuze', () => {
    const h = renderToStaticMarkup(<CrewDetail plan={f.plan} item={eigenPost} schrijven onWijzigItem={() => {}} scrollNaar={false} />);
    expect(h).not.toContain('Wie bemant deze post?');
  });
});

describe('deellink en PDF', () => {
  it('posten van een partij in de vorm van de deellink', () => {
    const z2 = { id: 'zb', naam: 'Algemeen', kleur: '#475569', volgorde: 5 };
    const alg = { ...punt('p5', 'Aaa nachtwacht', [{ id: 's9', dag: '2027-01-28', van: '22:00', tot: '06:00', aantal: 2 }], { extern: { sl: 'sl1', rol: 'Security agent' }, algemeen: true, instructie: 'Ronde' }), laag_id: 'zb' };
    const l = briefingPosten([...f.items, alg], [zA, z2], 'sl1');
    expect(l.map((p) => p.naam)).toEqual(['Toegangscontrole', 'Aaa nachtwacht']); // zone-volgorde voor naam
    expect(l[1]).toMatchObject({ algemeen: true, geometrie: null, rol: 'Security agent', instructie: 'Ronde', zone: { naam: 'Algemeen' } });
    expect(l[0].slots).toEqual([{ dag: '2027-01-29', van: '19:00', tot: '07:00', aantal: 2 }, { dag: '2027-01-30', van: '07:00', tot: '19:00', aantal: 3 }]);
    expect(l[0]).not.toHaveProperty('_v');
    expect(briefingPosten(f.items, [zA], 'sl3')).toEqual([]);
  });
  it('genummerde lijst, dagen en dagfilter', () => {
    const posten = briefingPosten(f.items, [zA], 'sl1');
    expect(crewDagen(posten)).toEqual(['2027-01-29', '2027-01-30']);
    const alle = crewLijst(posten); expect(alle[0].nr).toBe(1); expect(alle[0].op).toHaveLength(2);
    const vr = crewLijst(posten, '2027-01-30'); expect(vr[0].op).toEqual([{ dag: '2027-01-30', van: '07:00', tot: '19:00', aantal: 3 }]);
    expect(crewLijst(posten, '2027-02-01')).toEqual([]);
    expect(dagLang('2027-01-29')).toBe('Vrijdag 29 januari');
    expect(dagLang('2027-01-29', CREW_T.fr)).toMatch(/^Vendredi 29 janvier/);
  });
  it('onderdeel Crew bij Delen', () => {
    expect(SOORT_NAAM.crew).toBe('Crew');
    expect(onderdeelMeta({ soort: 'crew', partij: 'sl1', partij_naam: 'Securitas' }, { lagen: [] })).toContain('Securitas');
    expect(onderdeelMeta({ soort: 'crew' }, { lagen: [] })).toBe('Kies de partij');
    const link = { opties: { onderdelen: [{ id: 'a', soort: 'plan' }, { id: 'b', soort: 'crew', partij: 'sl1' }] } };
    expect(crewOnderdeel(link, 'sl1')?.id).toBe('b');
    expect(crewOnderdeel(link, 'sl2')).toBeNull();
  });
});
