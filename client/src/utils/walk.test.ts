import { describe, it, expect } from 'vitest';
import { haversineMeters, formatDuration, buildGoogleRouteUrl, buildRoutePolylinePoints, estimateSteps, estimateCalories } from './walk';

const pt = (lat: number, lon: number) => ({ lat, lon, ts: 't' });

describe('walk utils', () => {
  it('haversine: 0 for same point, ~111 km per degree of latitude', () => {
    expect(haversineMeters({ lat: 50, lon: 4 }, { lat: 50, lon: 4 })).toBe(0);
    expect(haversineMeters({ lat: 50, lon: 4 }, { lat: 51, lon: 4 })).toBeCloseTo(111195, -2);
  });

  it('formats durations with and without hours', () => {
    expect(formatDuration(75)).toBe('1m 15s');
    expect(formatDuration(3725)).toBe('1h 2m 5s');
  });

  it('builds a Google route URL from at most 20 points', () => {
    expect(buildGoogleRouteUrl([])).toBe('');
    expect(buildGoogleRouteUrl([pt(1, 2), pt(3, 4)])).toBe('https://www.google.com/maps/dir/1,2/3,4');
    const many = Array.from({ length: 30 }, (_, i) => pt(i, i));
    expect(buildGoogleRouteUrl(many).split('/').length).toBe('https://www.google.com/maps/dir/'.split('/').length - 1 + 20);
  });

  it('scales a route into the viewbox', () => {
    expect(buildRoutePolylinePoints([])).toBe('');
    const pts = buildRoutePolylinePoints([pt(0, 0), pt(1, 1)], 100, 50, 10).split(' ');
    expect(pts).toEqual(['10,40', '90,10']);
  });

  it('estimates steps and calories', () => {
    expect(estimateSteps(780)).toBe(1000);
    expect(estimateCalories(2, 70)).toBe(105);
  });
});
