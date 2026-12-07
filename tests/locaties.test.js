import { describe, it, expect } from 'vitest';
import { locaties, plekIndex, plekVanTaak, urenOp, buitenUren, functieVan, urenTaak } from '../components/fiche/locaties';

const plan = { wedstrijd_van: '2027-01-29', wedstrijd_tot: '2027-01-31', instellingen: { locaties: [
  { id: 'a', naam: 'Thermae Palace', item_id: 'host', ruimtes: [{ id: 'eigen', naam: 'Balie', functie: 'Onthaal' }, { id: 'r2', item_id: 'r2', functie: 'Perszaal' }] },
  { id: 'b', naam: 'Kinepolis', ruimtes: [] },
] } };
const items = [
  { id: 'host', naam: 'Thermae Palace', velden: { binnenplan: {} } },
  { id: 'r1', naam: 'Albert I', velden: { ruimte: true, binnen: { host: 'host' }, functies: [{ naam: 'Media Centre', van: '2027-01-26', tot: '2027-02-01' }] } },
  { id: 'r2', naam: 'Elisabeth', velden: { ruimte: true, binnen: { host: 'host' }, functies: [{ naam: 'UCI Office' }] } },
];

describe('locaties', () => {
  const locs = locaties(plan, items);
  it('neemt ruimtes uit het binnenplan mee, een gekoppelde ruimte maar één keer', () => {
    const tp = locs[0];
    expect(tp.bron).toBe('plan');
    expect(tp.ruimtes.map((r) => r.naam)).toEqual(['Albert I', 'Balie', 'Elisabeth']);
    expect(tp.ruimtes.find((r) => r.naam === 'Elisabeth').key).toBe('ruimte:r2');
    expect(locs[1].bron).toBe('los');
  });
  it('functie: eigen tekst wint, anders het binnenplan op die datum', () => {
    const [albert, , elisabeth] = locs[0].ruimtes;
    expect(functieVan(albert, '2027-01-30')).toBe('Media Centre');
    expect(functieVan(albert, '2027-02-05')).toBe('');
    expect(functieVan(elisabeth)).toBe('Perszaal');
  });
  it('vindt de plek van een taak via sleutel, kaartkoppeling of de tekst van Waar', () => {
    const idx = plekIndex(locs);
    expect(plekVanTaak({ id: 1, locatie: 'loc:b' }, idx).loc.naam).toBe('Kinepolis');
    expect(plekVanTaak({ id: 2 }, idx, [{ taak_id: 2, item_id: 'r1' }]).ruimte.naam).toBe('Albert I');
    expect(plekVanTaak({ id: 3, waar_tekst: 'Thermae Palace - Albert I' }, idx).ruimte.naam).toBe('Albert I');
    expect(plekVanTaak({ id: 4, waar_tekst: 'Strand' }, idx)).toBeNull();
  });
  it('leest de openingsuren uit het programmapunt, ook als de dag na de wedstrijd tegenover het einde staat', () => {
    const taken = [{ id: 't', openingsuren: true, locatie: 'ruimte:r1' }];
    const dagen = [{ id: 'd1', taak_id: 't', anker: 'start', dag: -1, uur_van: '10:00:00', uur_tot: '19:00:00' }, { id: 'd2', taak_id: 't', anker: 'einde', dag: 0, uur_van: '08:00:00', uur_tot: '20:00:00' }];
    const t = urenTaak(taken, 'ruimte:r1');
    expect(urenOp(plan, t, dagen, 'start', -1)).toEqual({ id: 'd1', van: '10:00', tot: '19:00' });
    expect(urenOp(plan, t, dagen, 'start', 2)).toEqual({ id: 'd2', van: '08:00', tot: '20:00' });
    expect(urenOp(plan, t, dagen, 'start', 0)).toBeNull();
  });
  it('markeert een taak buiten de openingsuren', () => {
    const o = { van: '10:00', tot: '19:00' };
    expect(buitenUren(o, '09:00', '10:00')).toBe(true);
    expect(buitenUren(o, '17:00', '17:45')).toBe(false);
    expect(buitenUren(o, '18:30', '19:30')).toBe(true);
    expect(buitenUren(null, '12:00', '13:00')).toBe(true);
  });
});
