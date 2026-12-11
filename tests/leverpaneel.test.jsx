import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';

vi.mock('../components/maps/db', () => ({ sb: () => ({}), maps: () => ({ from: () => ({ select: () => ({ order: () => Promise.resolve({ data: [] }) }) }) }), BUCKET: 'maps', publiekeUrl: (p) => `/b/${p}`, foutTekst: (e) => String(e?.message || e) }));
vi.mock('../components/maps/leveranciers', () => ({ useLeveranciers: () => [{ id: '1', naam: 'Stad Oostende' }] }));

const { default: LeverPaneel } = await import('../components/maps/LeverPaneel');

const hek = { id: 'el', naam: 'Dranghek 2,5 m', tekenwijze: 'lijn', eenheid_m: 2.5, eigenschappen: {} };
const items = [{ id: 'a', element_id: 'el', geometrie: { type: 'LineString', coordinates: [[2.9, 51.2], [2.9 + 25 / 69800, 51.2]] } }];
const plan = { id: 'p', instellingen: { leverpunten: [
  { id: 'l2', nr: 2, plek: 'l2', punt: [2.9, 51.2], naam: 'Productie Hippodroom', contact: 'Brecht', leverancier: 'Stad Oostende', dag: '2027-01-05', uur: '08:00', items: ['a'] },
  { id: 'l2b', nr: 2, plek: 'l2', punt: [2.9, 51.2], naam: 'Productie Hippodroom', contact: 'Brecht', leverancier: 'Stad Oostende', dag: '2027-01-06', ophaal_dag: '2027-02-08', items: [], extra: [{ id: 'x', naam: 'Klapstoelen', aantal: 200 }] },
  { id: 'l1', nr: 1, punt: [2.8, 51.2], naam: 'Stuiverstraat', leverancier: 'Bevers', items: [] }] } };
const toon = (gekozen) => renderToString(<LeverPaneel plan={plan} items={items} elementenMap={new Map([['el', hek]])} lagenMap={new Map()} schrijven onPlan={() => {}} gekozen={gekozen} onKies={() => {}} />).replace(/<!-- -->/g, '');

describe('leverpuntpaneel', () => {
  it('lijst: twee leverpunten, drie leveringen', () => {
    const h = toon(null);
    expect(h).toContain('2 punten · 2 leveranciers'); expect(h).toContain('Stuiverstraat'); expect(h).toContain('200 Klapstoelen');
  });
  it('één plek met haar leveringen, de gekozen levering open', () => {
    const h = toon('l2b');
    expect(h).toContain('2 leveringen op deze plek'); expect(h).toContain('De plek'); expect(h).toContain('Waar lossen');
    expect(h).toContain('Levering Di 5 jan, 08:00'); expect(h).toContain('Levering Wo 6 jan'); expect(h).toContain('Klapstoelen'); expect(h).toContain('Levering toevoegen');
    expect(h.match(/Komt te staan/g)).toHaveLength(1);
  });
});
