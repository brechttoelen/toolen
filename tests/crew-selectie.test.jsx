// Werkplek Crew: meerdere posten tegelijk plannen.
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { gedeeldeSlots, voegSlotToe, wijzigGedeeld } from '../components/maps/crew';
const { CrewSelectie } = await import('../components/maps/CrewPaneel.jsx');

const post = (id, slots, crewdesk) => ({ id, naam: id, soort: 'punt', geometrie: { type: 'Point', coordinates: [2.9, 51.2] }, velden: { post: { taak_id: 't1', taak: 'Steward', slots }, ...(crewdesk ? { crewdesk } : {}) } });
const a = post('a', [{ id: 'a1', dag: '2027-01-29', van: '08:00', tot: '13:00', aantal: 2 }], { slots: { a1: { verzonden: true, bezet: 2 } } });
const b = post('b', [{ id: 'b1', dag: '2027-01-29', van: '08:00', tot: '13:00', aantal: 1 }, { id: 'b2', dag: '2027-01-30', van: '12:00', tot: '18:00', aantal: 1 }]);
const c = post('c', []);

describe('meerdere posten tegelijk', () => {
  it('telt de tijdvakken over de posten heen', () => {
    const g = gedeeldeSlots([a, b, c]);
    expect(g.map((x) => [x.sleutel, x.posten, x.vast, x.nodig, x.bezet])).toEqual([['2027-01-29|08:00|13:00', 2, 1, 3, 2], ['2027-01-30|12:00|18:00', 1, 0, 1, 0]]);
    expect([...g[0].aantallen]).toEqual([2, 1]);
  });

  it('voegt een tijdvak toe, behalve waar het al staat', () => {
    const s = { dag: '2027-01-29', van: '08:00', tot: '13:00', aantal: 3 };
    expect(voegSlotToe(a, s)).toBe(null);
    const p = voegSlotToe(c, s);
    expect(p.slots).toHaveLength(1);
    expect(p.slots[0]).toMatchObject({ dag: '2027-01-29', van: '08:00', tot: '13:00', aantal: 3 });
    expect(p.taak).toBe('Steward');
  });

  it('weghalen en aantal zetten laten verzonden tijdvakken staan', () => {
    expect(wijzigGedeeld(a, '2027-01-29|08:00|13:00', { weg: true })).toBe(null);
    expect(wijzigGedeeld(b, '2027-01-29|08:00|13:00', { weg: true }).slots.map((s) => s.id)).toEqual(['b2']);
    expect(wijzigGedeeld(b, '2027-01-29|08:00|13:00', { aantal: 4 }).slots[0].aantal).toBe(4);
    expect(wijzigGedeeld(b, '2027-01-29|08:00|13:00', { aantal: 1 })).toBe(null);
    const toch = { ...a, velden: { ...a.velden, post: { ...a.velden.post, slots: [{ ...a.velden.post.slots[0], toch_wijzigen: true }] } } };
    expect(wijzigGedeeld(toch, '2027-01-29|08:00|13:00', { aantal: 5 }).slots[0].aantal).toBe(5);
  });

  it('paneel toont de selectie, het formulier en de gedeelde tijdvakken', () => {
    const plan = { wedstrijd_van: '2027-01-29', wedstrijd_tot: '2027-01-31', instellingen: { crew: { event_id: 'ev', taken: [{ id: 't1', naam: 'Steward' }, { id: 't2', naam: 'Kassa' }], dagen: ['2027-01-29', '2027-01-30'], wedstrijd: ['2027-01-29', '2027-01-30'] } } };
    const h = renderToStaticMarkup(<CrewSelectie plan={plan} posten={[a, b, c]} schrijven onWijzigItem={vi.fn()} />);
    expect(h).toContain('3 posten');
    expect(h).toContain('Tijdvak toevoegen aan alle 3');
    expect(h).toContain('Toevoegen aan 3 posten');
    expect(h).toContain('op 2 van 3');
    expect(h).toContain('1 verzonden');
    expect(h).toContain('placeholder="mix"');
  });
});

describe('zone voor meerdere posten', () => {
  it('toont de zonekeuze, met verschillende zones als mix', () => {
    const plan = { instellingen: { crew: { taken: [], dagen: [] } } };
    const z = [{ id: 'z1', naam: 'Thermae Palace' }, { id: 'z2', naam: 'Medewerkershub' }];
    const x = renderToStaticMarkup(<CrewSelectie plan={plan} posten={[{ ...a, laag_id: 'z1' }, { ...b, laag_id: 'z2' }]} schrijven onWijzigItem={vi.fn()} zones={z} />);
    expect(x).toContain('Zone (verschilt nu)');
    expect(x).toContain('Verschillende zones');
    const y = renderToStaticMarkup(<CrewSelectie plan={plan} posten={[{ ...a, laag_id: 'z1' }, { ...b, laag_id: 'z1' }]} schrijven onWijzigItem={vi.fn()} zones={z} />);
    expect(y).not.toContain('Verschillende zones');
    expect(y).toContain('value="z1" selected');
  });
});
