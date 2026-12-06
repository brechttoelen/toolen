import { describe, it, expect } from 'vitest';
import { mobLaagVoor } from '../components/maps/werkruimtes';

describe('mobLaagVoor', () => {
  it('vaste soorten krijgen hun eigen MOB-laag en vinden een bestaande laag terug', () => {
    const hek = mobLaagVoor({ naam: 'Nadar', categorie: 'Hekken en afsluitingen' });
    expect(hek.laagNaam).toBe('MOB Hekwerken');
    expect(hek.laag.test('MOB hekwerk')).toBe(true);
    expect(mobLaagVoor({ naam: 'Lichtmast LED', categorie: 'Elektriciteit' }).sleutel).toBe('licht');
  });
  it('andere elementen komen in een laag per categorie', () => {
    const tent = mobLaagVoor({ naam: 'Pagode 5x5', categorie: 'Tenten' });
    expect(tent.laagNaam).toBe('MOB Tenten');
    expect(tent.sleutel).toBe('cat:tenten');
    expect(tent.laag.test('mob  tenten')).toBe(true);
    expect(tent.laag.test('MOB Tenten VIP')).toBe(true);
    expect(tent.laag.test('MOB Tentenkamp')).toBe(false);
    expect(mobLaagVoor({ naam: 'Wagen', categorie: 'Vervoer' }).laagNaam).toBe('MOB Voertuigen');
    expect(mobLaagVoor({ naam: 'x', categorie: 'Sanitair (mobiel)' }).laag.test('MOB Sanitair (mobiel)')).toBe(true);
  });
  it('zonder categorie geen laag', () => { expect(mobLaagVoor({ naam: 'x' })).toBe(null); });
});
