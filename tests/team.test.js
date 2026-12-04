import { test, expect } from 'vitest';
import { wieVan, wieKort, inTeam } from '../components/fiche/team';

test('Teun verantwoordelijk met 4 vrijwilligers en een tweede verantwoordelijke', () => {
  const personen = new Map([['a', { naam: 'Teun' }], ['b', { naam: 'Brecht' }]]);
  const t = { wie_persoon_id: 'a', team: [{ p: 'b', rol: 'verantwoordelijk' }, { n: 'Vrijwilligers', rol: 'mee', aantal: 4 }] };
  expect(wieVan(t, personen)).toEqual({ ver: ['Teun', 'Brecht'], mee: ['4 vrijwilligers'], aantal: 6 });
  expect(wieKort(t, personen)).toBe('Teun, Brecht + 4 vrijwilligers');
  expect(inTeam(t, 'b')).toBe(true);
  expect(inTeam(t, 'c')).toBe(false);
});
