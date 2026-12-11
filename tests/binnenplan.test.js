import { describe, it, expect } from 'vitest';
import { magBinnenplan } from '../components/maps/Eigenschappen';

const it_ = (el) => ({ soort: 'element', velden: {}, element_id: 'x' });
describe('magBinnenplan', () => {
  it('ja voor gebouwen, tenten, podia, mobiele structuren, units', () => {
    expect(magBinnenplan({ soort: 'vorm', velden: {} }, null)).toBe(true);
    for (const el of [{ categorie: 'Tenten en vloeren', naam: 'Pagode 5 × 5 m' }, { categorie: 'Podium', naam: 'Podiumelement 2 × 1 m' }, { categorie: 'Mobiele structuren', naam: 'Portix Flex 3 · kleedkamertruck' }, { categorie: 'Units en containers', naam: 'Kantoorunit' }, { categorie: 'TV-compound', naam: 'Sporza studio' }])
      expect(magBinnenplan(it_(), el)).toBe(true);
  });
  it('nee voor voertuigen, schermen, toiletten, generatoren, hekken, parkings', () => {
    for (const el of [{ categorie: 'Vervoer', naam: 'Shuttlebus geleed 18 m' }, { categorie: 'LED-trailer SingleLED (Triledgy)', naam: 'LED-trailer' }, { categorie: 'Toiletten', naam: 'Toiletcabine' }, { categorie: 'Generator', naam: 'Generator 60 kVA' }, { categorie: 'Hekken en afsluitingen', naam: 'Dranghek' }, { categorie: 'Bevers container 20 ft', naam: 'Container 20 ft Frituur' }])
      expect(magBinnenplan(it_(), el)).toBe(false);
    expect(magBinnenplan({ soort: 'vorm', velden: { mob: { soort: 'parking' } } }, null)).toBe(false);
  });
});
