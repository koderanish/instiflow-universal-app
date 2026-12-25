import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { staffApi } from '@staff/api/services';
import { SECURE_STORE_KEYS } from '@staff/constants/storage-keys';
import { SCHOOL } from '@staff/config/school';

import { advanceTrip, parseTrip, toFix, TRIP_TASK, type RawFix, type TripState } from './rules';

let foregroundSub: Location.LocationSubscription | null = null;

export const readTrip = async (): Promise<TripState | null> => {
  if (Platform.OS === 'web') return null;
  return parseTrip(await SecureStore.getItemAsync(SECURE_STORE_KEYS.activeTrip).catch(() => null));
};

export const writeTrip = async (state: TripState): Promise<void> => {
  await SecureStore.setItemAsync(SECURE_STORE_KEYS.activeTrip, JSON.stringify(state));
};

export type StartResult =
  | { ok: true; state: TripState; mode: 'background' | 'foreground' }
  | { ok: false; reason: 'unsupported' | 'foreground_denied' | 'background_denied' | 'failed' };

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
  if (current) {
    const next = advanceTrip(current, raw);
    await writeTrip(next).catch(() => undefined);
  }
  await staffApi.postLocation(toFix(routeId, raw)).catch(() => undefined);
};

/**
 * Starts sharing the bus location.
 * Prefers background location updates (works with screen off), and automatically falls back to
 * foreground GPS watching when background permission is unavailable (e.g. Expo Go / "While Using" permission).
 */
export const startTrip = async (routeId: number): Promise<StartResult> => {
  if (Platform.OS === 'web') return { ok: false, reason: 'unsupported' };
  const foreground = await Location.requestForegroundPermissionsAsync();
  if (!foreground.granted) return { ok: false, reason: 'foreground_denied' };

  const state: TripState = { routeId, startedAt: new Date().toISOString(), distanceKm: 0, last: null };
  await writeTrip(state);

  // Send an immediate initial fix so parents see the bus right away
  void Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
    .then((loc) => pushFix(routeId, loc))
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
        void pushFix(routeId, loc);
      },
    );
    return { ok: true, state, mode: 'foreground' };
  } catch {
    await SecureStore.deleteItemAsync(SECURE_STORE_KEYS.activeTrip).catch(() => undefined);
    return { ok: false, reason: 'failed' };
  }
};

/** Safe to call when no trip is running. */
export const stopTrip = async (): Promise<void> => {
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
