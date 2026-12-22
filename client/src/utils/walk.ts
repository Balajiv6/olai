import type { WalkPoint } from '../types';

const toRadians = (deg: number) => deg * (Math.PI / 180);

export const haversineMeters = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
  const R = 6371000;
  const dLat = toRadians(b.lat - a.lat);
  const dLon = toRadians(b.lon - a.lon);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const h = Math.sin(dLat / 2) * Math.sin(dLat / 2)
    + Math.sin(dLon / 2) * Math.sin(dLon / 2) * Math.cos(lat1) * Math.cos(lat2);
  return 2 * R * Math.asin(Math.sqrt(h));
};

export const formatDuration = (durationSec: number) => {
  const h = Math.floor(durationSec / 3600);
  const m = Math.floor((durationSec % 3600) / 60);
  const s = durationSec % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  return `${m}m ${s}s`;
};

export const buildGoogleRouteUrl = (route: WalkPoint[]) => {
  if (!route.length) return '';
  const points = route.slice(0, 20).map((p) => `${p.lat},${p.lon}`);
  return `https://www.google.com/maps/dir/${points.join('/')}`;
};

export const buildRoutePolylinePoints = (route: WalkPoint[], width = 700, height = 220, pad = 16) => {
  if (route.length === 0) return '';
  const lats = route.map((p) => p.lat);
  const lons = route.map((p) => p.lon);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats);
  const minLon = Math.min(...lons), maxLon = Math.max(...lons);
  const latSpan = Math.max(1e-9, maxLat - minLat);
  const lonSpan = Math.max(1e-9, maxLon - minLon);
  return route.map((p) => {
    const x = pad + ((p.lon - minLon) / lonSpan) * (width - 2 * pad);
    const y = height - pad - ((p.lat - minLat) / latSpan) * (height - 2 * pad);
    return `${x},${y}`;
  }).join(' ');
};

/** Estimated steps for a walked distance (0.78 m stride). */
export const estimateSteps = (distanceMeters: number) => Math.round(distanceMeters / 0.78);

/** Estimated calories: km x weight(kg) x 0.75. */
export const estimateCalories = (distanceKm: number, weightKg: number) => Math.round(distanceKm * weightKg * 0.75);
