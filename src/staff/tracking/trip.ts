import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { ApiError, staffApi } from '@staff/api/services';
import type { LocationFix } from '@staff/api/services/staff.service';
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
      reason:
        | 'unsupported'
        | 'foreground_denied'
        | 'background_denied'
        | 'already_started'
        | 'offline'
        | 'failed';
    };

let startInFlight: Promise<StartResult> | null = null;
let stopInFlight: Promise<StopResult> | null = null;

export interface StopResult {
  /** False when the school server still shows the trip running. */
  serverEnded: boolean;
}

/**
 * Location posts in flight. End Trip flushes this queue first so the
 * last fixes land before the server closes the trip (location posts are
 * only accepted while a trip is active).
 */
const pendingPosts = new Set<Promise<void>>();
let ending = false;

export const queueLocationFix = (fix: LocationFix): void => {
  if (ending) return;
  const post = staffApi
    .postLocation(fix)
    .catch(() => undefined)
    .finally(() => {
      pendingPosts.delete(post);
    });
  pendingPosts.add(post);
};

const flushLocationQueue = async (): Promise<void> => {
  const pending = [...pendingPosts];
  if (pending.length === 0) return;
  await Promise.race([
    Promise.allSettled(pending),
    new Promise((resolve) => setTimeout(resolve, 8_000)),
  ]);
};

const isOffline = (error: unknown): boolean =>
  error instanceof ApiError && (error.isNetworkError || error.isTimeout || error.status === 0);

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
  queueLocationFix(toFix(routeId, raw));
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

  // The server trip comes first: location posts are only accepted while a
  // trip is active, so a local-only trip would fake-share. A duplicate
  // start (trip already running, e.g. started on another phone) returns
  // the same trip and is adopted as a resume.
  let lastKnown: Location.LocationObject | null = null;
  try {
    lastKnown = await Location.getLastKnownPositionAsync();
  } catch {
    lastKnown = null;
  }
  let serverStartedAt: string | null = null;
  try {
    const started = await staffApi.startTrip({
      routeId: numericRouteId,
      clientId: `trip-${numericRouteId}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      ...(lastKnown
        ? { lat: lastKnown.coords.latitude, lng: lastKnown.coords.longitude }
        : {}),
    });
    serverStartedAt = started.trip?.startedAt ?? null;
  } catch (error) {
    return { ok: false, reason: isOffline(error) ? 'offline' : 'failed' };
  }

  const state: TripState = {
    routeId: numericRouteId,
    startedAt: serverStartedAt ?? new Date().toISOString(),
    distanceKm: 0,
    last: null,
  };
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
    await staffApi.endTrip().catch(() => undefined);
    return { ok: false, reason: 'failed' };
  }
};

/** Safe to call when no trip is running. Double tap joins the first stop. */
export const stopTrip = (options?: { forceLocal?: boolean }): Promise<StopResult> => {
  if (stopInFlight) return stopInFlight;
  stopInFlight = stopTripOnce(options?.forceLocal ?? false).finally(() => {
    stopInFlight = null;
  });
  return stopInFlight;
};

const clearLocalTrip = async (): Promise<void> => {
  notifyTrip(null);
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

const stopTripOnce = async (forceLocal: boolean): Promise<StopResult> => {
  if (Platform.OS === 'web') return { serverEnded: true };
  const current = await readTrip();
  if (!current) {
    await clearLocalTrip();
    return { serverEnded: true };
  }

  // Flush queued location posts before End: the server only accepts
  // location while the trip is active.
  ending = true;
  try {
    await flushLocationQueue();
    await staffApi.endTrip();
  } catch {
    ending = false;
    if (!forceLocal) {
      // Trip stays running on phone and server; driver can retry End.
      return { serverEnded: false };
    }
    await clearLocalTrip();
    return { serverEnded: false };
  }
  ending = false;
  await clearLocalTrip();
  return { serverEnded: true };
};
