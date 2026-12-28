import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { staffApi } from '@staff/api/services';
import { SECURE_STORE_KEYS } from '@staff/constants/storage-keys';
import { SCHOOL } from '@staff/config/school';

import { advanceTrip, parseTrip, toFix, TRIP_TASK, type RawFix, type TripState } from './rules';

let foregroundSub: Location.LocationSubscription | null = null;
let memoryTrip: TripState | null | undefined = undefined;
const tripListeners = new Set<(state: TripState | null) => void>();

const notifyTrip = (state: TripState | null) => {
  memoryTrip = state;
  for (const fn of tripListeners) fn(state);
};

export const subscribeTrip = (fn: (state: TripState | null) => void): (() => void) => {
  tripListeners.add(fn);
  return () => {
    tripListeners.delete(fn);
  };
};

export const readTrip = async (): Promise<TripState | null> => {
  if (Platform.OS === 'web') return memoryTrip ?? null;
  const stored = parseTrip(await SecureStore.getItemAsync(SECURE_STORE_KEYS.activeTrip).catch(() => null));
  if (stored) {
    memoryTrip = stored;
    return stored;
  }
  return memoryTrip ?? null;
};

export const writeTrip = async (state: TripState): Promise<void> => {
  notifyTrip(state);
  if (Platform.OS === 'web') return;
  await SecureStore.setItemAsync(SECURE_STORE_KEYS.activeTrip, JSON.stringify(state)).catch(() => undefined);
};

export type StartResult =
  | { ok: true; state: TripState; mode: 'background' | 'foreground' }
  | {
      ok: false;
      reason: 'unsupported' | 'foreground_denied' | 'background_denied' | 'already_started' | 'failed';
    };

let startInFlight: Promise<StartResult> | null = null;
let stopInFlight: Promise<void> | null = null;

const pushFix = async (routeId: number, loc: Location.LocationObject) => {
  const raw: RawFix = {
    coords: {
      latitude: loc.coords.latitude,
      longitude: loc.coords.longitude,
      heading: loc.coords.heading ?? null,
      speed: loc.coords.speed ?? null,
      accuracy: loc.coords.accuracy ?? null,
    },
    timestamp: loc.timestamp,
  };
  const current = await readTrip();
  // A fix landing after End Trip (or for an older route) must not
  // resurrect or move a trip that is no longer running.
  if (!current || current.routeId !== routeId) return;
  const next = advanceTrip(current, raw);
  await writeTrip(next).catch(() => undefined);
  await staffApi.postLocation(toFix(routeId, raw)).catch(() => undefined);
};

/**
 * Starts sharing the bus location.
 * Prefers background location updates (works with screen off), and automatically falls back to
 * foreground GPS watching when background permission is unavailable (e.g. Expo Go / "While Using" permission).
 */
export const startTrip = (routeId: number | string): Promise<StartResult> => {
  // Double tap joins the first start instead of resetting the trip.
  if (startInFlight) return startInFlight;
  startInFlight = startTripOnce(routeId).finally(() => {
    startInFlight = null;
  });
  return startInFlight;
};

const startTripOnce = async (routeId: number | string): Promise<StartResult> => {
  if (Platform.OS === 'web') return { ok: false, reason: 'unsupported' };
  const numericRouteId = Number(routeId);
  if (!Number.isFinite(numericRouteId) || numericRouteId <= 0) return { ok: false, reason: 'failed' };

  // A trip already running (this route or another) is never restarted:
  // restarting would reset its time/distance and double-share location.
  const existing = await readTrip();
  if (existing) return { ok: false, reason: 'already_started' };

  const foreground = await Location.requestForegroundPermissionsAsync();
  if (!foreground.granted) return { ok: false, reason: 'foreground_denied' };

  const state: TripState = { routeId: numericRouteId, startedAt: new Date().toISOString(), distanceKm: 0, last: null };
  await writeTrip(state);

  // Send an immediate initial fix so parents see the bus right away
  void Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
    .then((loc) => pushFix(numericRouteId, loc))
    .catch(() => undefined);

  // 1. Try background location tracking first
  try {
    const background = await Location.requestBackgroundPermissionsAsync();
    if (background.granted) {
      await Location.startLocationUpdatesAsync(TRIP_TASK, {
        accuracy: Location.Accuracy.High,
        timeInterval: 5000,
        distanceInterval: 10,
        pausesUpdatesAutomatically: false,
        showsBackgroundLocationIndicator: true,
        foregroundService: {
          notificationTitle: 'Trip in progress',
          notificationBody: `Parents can see your bus. ${SCHOOL.shortName} Staff`,
          notificationColor: SCHOOL.accent,
        },
      });
      return { ok: true, state, mode: 'background' };
    }
  } catch {
    // Fall through to foreground GPS watcher below
  }

  // 2. Fallback: foreground GPS tracking while app is open
  try {
    if (foregroundSub) {
      foregroundSub.remove();
      foregroundSub = null;
    }
    foregroundSub = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        timeInterval: 5000,
        distanceInterval: 10,
      },
      (loc) => {
        void pushFix(numericRouteId, loc);
      },
    );
    return { ok: true, state, mode: 'foreground' };
  } catch {
    notifyTrip(null);
    await SecureStore.deleteItemAsync(SECURE_STORE_KEYS.activeTrip).catch(() => undefined);
    return { ok: false, reason: 'failed' };
  }
};

/** Safe to call when no trip is running. Double tap joins the first stop. */
export const stopTrip = (): Promise<void> => {
  if (stopInFlight) return stopInFlight;
  stopInFlight = stopTripOnce().finally(() => {
    stopInFlight = null;
  });
  return stopInFlight;
};

const stopTripOnce = async (): Promise<void> => {
  notifyTrip(null);
  if (Platform.OS === 'web') return;
  if (foregroundSub) {
    try {
      foregroundSub.remove();
    } catch {
      // ignore
    }
    foregroundSub = null;
  }
  try {
    if (await Location.hasStartedLocationUpdatesAsync(TRIP_TASK)) {
      await Location.stopLocationUpdatesAsync(TRIP_TASK);
    }
  } catch {
    // The task was never registered on this device.
  }
  await SecureStore.deleteItemAsync(SECURE_STORE_KEYS.activeTrip).catch(() => undefined);
};
