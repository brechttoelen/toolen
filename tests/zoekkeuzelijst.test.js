import { describe, it, expect } from 'vitest';
import { zoekPast, MIN_KEUZES } from '../components/zoekkeuzelijst';

describe('zoekkeuzelijst', () => {
  it('zoekt zonder hoofdletters en accenten, op alle woorden', () => {
    expect(zoekPast('Heras hek 3,5 m', 'hek 3,5')).toBe(true);
    expect(zoekPast('Café Leffe', 'cafe')).toBe(true);
    expect(zoekPast('Vlonder', 'hek')).toBe(false);
    expect(zoekPast('Vlonder', '  ')).toBe(true);
  });
  it('zoekt vanaf zes keuzes (meer dan vijf)', () => { expect(MIN_KEUZES).toBe(6); });
});
