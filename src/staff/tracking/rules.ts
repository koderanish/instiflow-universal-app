import type { LocationFix } from '@staff/api/services/staff.service';

export const TRIP_TASK = 'instiflow-staff-trip-location';

export type Point = { lat: number; lng: number };

export type TripState = {
  routeId: number;
  startedAt: string;
  distanceKm: number;
  last: Point | null;
  /** ISO time of the newest GPS fix this phone read. Null until the first fix. */
  lastFixAt?: string | null;
};

/** The subset of an expo-location fix this module needs. `speed` is m/s and negative when unknown. */
export type RawFix = {
  coords: { latitude: number; longitude: number; heading: number | null; speed: number | null; accuracy: number | null };
  timestamp: number;
};

const EARTH_KM = 6371;
const toRad = (deg: number) => (deg * Math.PI) / 180;

export const haversineKm = (a: Point, b: Point): number => {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.sqrt(h));
};

const valid = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;

/** Turns a device fix into the body the backend validates (speed in km/h, no negative heading). */
export const toFix = (routeId: number, raw: RawFix): LocationFix => ({
  routeId,
  lat: raw.coords.latitude,
  lng: raw.coords.longitude,
  heading: valid(raw.coords.heading) && raw.coords.heading <= 360 ? raw.coords.heading : null,
  speedKmh: valid(raw.coords.speed) ? Math.round(raw.coords.speed * 3.6 * 10) / 10 : null,
  accuracyM: valid(raw.coords.accuracy) ? Math.round(raw.coords.accuracy) : null,
  recordedAt: new Date(raw.timestamp).toISOString(),
});

/** A fix worse than this is too vague to add to the distance without inventing kilometres. */
const MAX_ACCURACY_M = 50;
/** Below this the bus is parked and the reading is just GPS jitter. */
const MIN_STEP_KM = 0.01;

export const advanceTrip = (state: TripState, raw: RawFix): TripState => {
  const point = { lat: raw.coords.latitude, lng: raw.coords.longitude };
  const lastFixAt = new Date(raw.timestamp).toISOString();
  const accuracy = raw.coords.accuracy;
  if (!state.last) return { ...state, last: point, lastFixAt };
  if (accuracy !== null && accuracy > MAX_ACCURACY_M) return { ...state, last: point, lastFixAt };
  const step = haversineKm(state.last, point);
  // Parked jitter still proves GPS is alive, so the fix time always moves.
  if (step < MIN_STEP_KM) return { ...state, lastFixAt };
  return { ...state, distanceKm: state.distanceKm + step, last: point, lastFixAt };
};

/**
 * Honest location-sharing state for the trip screen. A running trip with
 * no fix yet is not "live", and a fix gone quiet (tunnel, GPS off, no
 * signal) must say so instead of claiming parents can see the bus.
 */
export type SharingState = 'off' | 'waiting' | 'live' | 'stale';

/** Fixes arrive about every 5s; quiet for this long means sharing is stale. */
export const SHARING_STALE_MS = 120_000;

export const sharingState = (trip: TripState | null, now = new Date()): SharingState => {
  if (!trip) return 'off';
  if (!trip.last || !trip.lastFixAt) return 'waiting';
  const ageMs = now.getTime() - new Date(trip.lastFixAt).getTime();
  if (!Number.isFinite(ageMs) || ageMs > SHARING_STALE_MS) return 'stale';
  return 'live';
};

/** Short driver-facing line for each sharing state. */
export const sharingLabel = (state: SharingState): string => {
  switch (state) {
    case 'live':
      return 'Location sharing on. Parents can see your bus.';
    case 'waiting':
      return 'Waiting for GPS. Location is not shared yet.';
    case 'stale':
      return 'Location delayed. Check GPS and internet.';
    case 'off':
      return 'Location sharing off.';
  }
};

/** Human-readable distance to a stop: "140 m away" under 1 km, "2.3 km away" at or above 1 km. */
export const formatStopDistance = (km: number): string => {
  if (!Number.isFinite(km) || km < 0) return '';
  if (km < 1) return `${Math.round(km * 1000)} m away`;
  return `${km.toFixed(1)} km away`;
};

export const elapsedMinutes = (startedAt: string, now = new Date()): number => {
  const ms = now.getTime() - new Date(startedAt).getTime();
  return Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 60_000) : 0;
};

export const parseTrip = (raw: string | null): TripState | null => {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<TripState> & { routeId?: number | string };
    const routeId = Number(v.routeId);
    if (Number.isFinite(routeId) && routeId > 0 && typeof v.startedAt === 'string' && typeof v.distanceKm === 'number') {
      return {
        routeId,
        startedAt: v.startedAt,
        distanceKm: v.distanceKm,
        last: v.last ?? null,
        lastFixAt: typeof v.lastFixAt === 'string' ? v.lastFixAt : null,
      };
    }
    return null;
  } catch {
    return null;
  }
};
