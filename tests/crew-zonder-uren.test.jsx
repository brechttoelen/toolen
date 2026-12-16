// Tijdvakken met een dag maar nog zonder uren.
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { zonderUren, urenTekst, slotLabel, volgendeDag, postOpDag, gedeeldeSlots, voegSlotToe } from '../components/maps/crew';
const { CrewDetail, CrewSelectie } = await import('../components/maps/CrewPaneel.jsx');

const plan = { wedstrijd_van: '2027-01-29', wedstrijd_tot: '2027-01-31', instellingen: { crew: { taken: [], dagen: ['2027-01-28', '2027-01-29', '2027-01-30'], wedstrijd: ['2027-01-29', '2027-01-30'] } } };
const post = { id: 'p', naam: 'Ingang', soort: 'punt', velden: { post: { taak: 'Steward', slots: [
  { id: 'a', dag: '2027-01-29', van: '08:00', tot: '17:00', aantal: 2 },
  { id: 'b', dag: '2027-01-30', van: '', tot: '', aantal: 1 },
] } } };

describe('tijdvak zonder uren', () => {
  it('herkent en beschrijft het', () => {
    expect(zonderUren({ van: '', tot: '' })).toBe(true);
    expect(zonderUren({ van: '08:00', tot: '' })).toBe(true);
    expect(zonderUren({ van: '08:00', tot: '17:00' })).toBe(false);
    expect(urenTekst({ van: '', tot: '' })).toBe('uren nog aan te vullen');
    expect(urenTekst({ van: '', tot: '' }, true)).toBe('uren?');
    expect(urenTekst({ van: '22:00', tot: '06:00' })).toBe('22:00-06:00 (+1)');
    expect(slotLabel({ dag: '2027-01-30', van: '', tot: '' })).toContain('uren nog aan te vullen');
    expect(volgendeDag('2027-01-31')).toBe('2027-02-01');
    expect(volgendeDag('fout')).toBe('');
  });

  it('telt mee voor de dagfilter en de selectie', () => {
    expect(postOpDag({ velden: { post: { slots: [post.velden.post.slots[1]] } } }, Date.UTC(2027, 0, 30) / 864e5)).toBe(true);
    expect(gedeeldeSlots([post]).map((g) => g.sleutel)).toContain('2027-01-30||');
    expect(voegSlotToe(post, { dag: '2027-01-30', van: '', tot: '', aantal: 1 })).toBe(null);
  });

  it('paneel toont de oranje melding en de knop Dag zonder uren', () => {
    const h = renderToStaticMarkup(<CrewDetail plan={plan} item={post} schrijven onWijzigItem={vi.fn()} />);
    expect(h).toContain('Uren nog aan te vullen');
    expect(h).toContain('Dag zonder uren');
    expect(h).toContain('placeholder="uu:mm"');
  });

  it('meerdere posten: Uren later', () => {
    const h = renderToStaticMarkup(<CrewSelectie plan={plan} posten={[post]} schrijven onWijzigItem={vi.fn()} />);
    expect(h).toContain('Uren later');
    expect(h).toContain('uren nog aan te vullen');
  });
});
