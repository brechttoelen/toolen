import { describe, it, expect } from 'vitest';
import { mapsUrl } from '../components/maps/leverpunten';

describe('mapsUrl', () => {
  it('maakt een Google Maps-link op breedte, lengte', () => {
    expect(mapsUrl([2.9123456, 51.2311])).toBe('https://www.google.com/maps/search/?api=1&query=51.231100,2.912346');
  });
  it('geeft null zonder geldige coördinaten', () => {
    expect(mapsUrl(null)).toBeNull();
    expect(mapsUrl([NaN, 51])).toBeNull();
  });
});
