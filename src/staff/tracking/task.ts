import * as TaskManager from 'expo-task-manager';

import { staffApi } from '@staff/api/services';

import { advanceTrip, TRIP_TASK, toFix, type RawFix } from './rules';
import { readTrip, writeTrip } from './trip';

/**
 * Runs in the background while a trip is on, even with the screen off. Import this file once at app start
 * so the task is defined before the OS wakes the app for a fix.
 *
 * Only the newest fix is sent: the server keeps the latest position per route, so older ones add nothing.
 * A failed send is dropped on purpose, the next fix arrives in a few seconds.
 */
TaskManager.defineTask<{ locations?: RawFix[] }>(TRIP_TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  const trip = await readTrip();
  if (!trip) return;

  let state = trip;
  for (const fix of data.locations) state = advanceTrip(state, fix);
  await writeTrip(state).catch(() => undefined);

  const newest = data.locations[data.locations.length - 1];
  if (!newest) return;
  await staffApi.postLocation(toFix(trip.routeId, newest)).catch(() => undefined);
});
