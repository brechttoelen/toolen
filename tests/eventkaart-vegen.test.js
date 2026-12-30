import { describe, it, expect } from 'vitest';
import { diepte, genoeg, kantVan, terugknop } from '@/components/eventkaart/publiek/vegen';
const nep = () => { const rij = [{}]; let i = 0; let pop = null; const H = { get state() { return rij[i]; }, replaceState: (s) => { rij[i] = s; }, pushState: (s) => { rij.length = i + 1; rij.push(s); i += 1; }, go: (n) => { H.weg = i + n < 0; if (!H.weg) { i += n; pop({ state: rij[i] }); } }, back: () => H.go(-1) }; return { H, W: { addEventListener: (_, f) => { pop = f; } } }; };
describe('vegen en terug', () => {
  it('herkent de kant en wanneer het genoeg is', () => { expect(kantVan(3, 4)).toBeNull(); expect(kantVan(2, 30)).toBe('neer'); expect(kantVan(40, 6)).toBe('rechts'); expect(kantVan(1, -20)).toBe('op'); expect(genoeg(120, 0)).toBe(true); expect(genoeg(40, 0.8)).toBe(true); expect(genoeg(40, 0.1)).toBe(false); expect(genoeg(120, -0.6)).toBe(false); });
  it('telt de vensters', () => { expect(diepte({})).toBe(0); expect(diepte({ kies: 'a', groep: 'g', blad: { soort: 'fiche' } })).toBe(3); expect(diepte({ blad: { soort: 'programma', van: { soort: 'menu' } } })).toBe(2); });
  it('terug sluit één venster per keer en verlaat de kaart pas als alles dicht is', () => { let n = 0; const { H, W } = nep(); const bij = terugknop({ open: () => n, sluit: () => { n -= 1; }, H, W }); n = 1; bij(); n = 2; bij(); H.back(); expect(n).toBe(1); H.back(); expect(n).toBe(0); H.back(); expect(H.weg).toBe(true); });
  it('zelf gesloten vensters laten geen loze stappen achter', () => { let n = 0; const { H, W } = nep(); const bij = terugknop({ open: () => n, sluit: () => { n -= 1; }, H, W }); n = 2; bij(); n = 0; bij(); H.back(); expect(H.weg).toBe(true); });
});
