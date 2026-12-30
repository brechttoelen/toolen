import { expect, it } from 'vitest';
import { zonderWoord } from '@/components/eventkaart/plaatje';
it('herhaalt het woord van het icoon niet in het naamplaatje', () => {
  const v = (t) => zonderWoord(t, 'VIP');
  expect(['VIP Skybox', 'VIP-zone Hippodroom', 'VIP Area Hippodroom', 'Espace VIP Hippodroom', 'Tribune VIP', 'VIP\nLunch Hippodroom', 'VIP Thermae Palace - Fabiola', 'Skybox'].map(v)).toEqual(['Skybox', 'Hippodroom', 'Hippodroom', 'Hippodroom', 'Tribune', 'Lunch Hippodroom', 'Thermae Palace - Fabiola', 'Skybox']);
  expect(['VIP', 'VIP Area', 'VIPER bar'].map(v)).toEqual(['VIP', 'VIP Area', 'VIPER bar']); expect(zonderWoord('VIP Skybox', null)).toBe('VIP Skybox');
});
