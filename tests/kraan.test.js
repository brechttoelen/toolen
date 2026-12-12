import { describe, it, expect } from 'vitest';
import { elKraan } from '../components/maps/werkruimtes';

describe('elKraan', () => {
  it('neemt camerakranen en crane-dekken', () => {
    expect(elKraan({ naam: 'Eurogrip Strada', categorie: 'TV-compound', eigenschappen: { kraan: true } })).toBe(true);
    expect(elKraan({ naam: 'Crane-dek 4,14 × 4,14 m · h 0,3 m', categorie: 'Stellingbouw', tekenwijze: 'schaal', eigenschappen: {} })).toBe(true);
  });
  it('laat een spoelbak en een brandkraan weg', () => {
    expect(elKraan({ naam: 'Practic line² spoelbak 1 kraan full color led 230V (Levi)', categorie: 'Meubilair', eigenschappen: { familie: 'Bar' } })).toBe(false);
    expect(elKraan({ naam: 'Brandkraan / hydrant', categorie: 'Veiligheid', eigenschappen: {} })).toBe(false);
  });
});
