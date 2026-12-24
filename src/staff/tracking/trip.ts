import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { SECURE_STORE_KEYS } from '@staff/constants/storage-keys';
import { SCHOOL } from '@staff/config/school';

import { parseTrip, TRIP_TASK, type TripState } from './rules';

export const readTrip = async (): Promise<TripState | null> => {
  if (Platform.OS === 'web') return null;
  return parseTrip(await SecureStore.getItemAsync(SECURE_STORE_KEYS.activeTrip).catch(() => null));
};

export const writeTrip = async (state: TripState): Promise<void> => {
  await SecureStore.setItemAsync(SECURE_STORE_KEYS.activeTrip, JSON.stringify(state));
};

export type StartResult = { ok: true; state: TripState } | { ok: false; reason: 'unsupported' | 'foreground_denied' | 'background_denied' | 'failed' };

/** Starts sharing the bus location. Keeps running with the screen off, under a visible notification on Android. */
export const startTrip = async (routeId: number): Promise<StartResult> => {
  if (Platform.OS === 'web') return { ok: false, reason: 'unsupported' };
  const foreground = await Location.requestForegroundPermissionsAsync();
  if (!foreground.granted) return { ok: false, reason: 'foreground_denied' };
  const background = await Location.requestBackgroundPermissionsAsync();
  if (!background.granted) return { ok: false, reason: 'background_denied' };

  const state: TripState = { routeId, startedAt: new Date().toISOString(), distanceKm: 0, last: null };
  try {
    await writeTrip(state);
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
    return { ok: true, state };
  } catch {
    await SecureStore.deleteItemAsync(SECURE_STORE_KEYS.activeTrip).catch(() => undefined);
    return { ok: false, reason: 'failed' };
  }
};

/** Safe to call when no trip is running. */
export const stopTrip = async (): Promise<void> => {
  if (Platform.OS === 'web') return;
  try {
    if (await Location.hasStartedLocationUpdatesAsync(TRIP_TASK)) await Location.stopLocationUpdatesAsync(TRIP_TASK);
  } catch {
    // The task was never registered on this device.
  }
  await SecureStore.deleteItemAsync(SECURE_STORE_KEYS.activeTrip).catch(() => undefined);
};
