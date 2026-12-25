import type { LocationFix } from '@staff/api/services/staff.service';

export const TRIP_TASK = 'instiflow-staff-trip-location';

export type Point = { lat: number; lng: number };

export type TripState = {
  routeId: number;
  startedAt: string;
  distanceKm: number;
  last: Point | null;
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
  const accuracy = raw.coords.accuracy;
  if (!state.last) return { ...state, last: point };
  if (accuracy !== null && accuracy > MAX_ACCURACY_M) return { ...state, last: point };
  const step = haversineKm(state.last, point);
  if (step < MIN_STEP_KM) return state;
  return { ...state, distanceKm: state.distanceKm + step, last: point };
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
      return { routeId, startedAt: v.startedAt, distanceKm: v.distanceKm, last: v.last ?? null };
    }
    return null;
  } catch {
    return null;
  }
};
