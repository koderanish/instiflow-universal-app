import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { create } from 'zustand';

import { roleDashboardsApi } from '@staff/api/services';
import { ApiError } from '@staff/api/client';
import {
  directionForStatus,
  type BusDirection,
  type BusMarkStatus,
} from '@staff/features/attendant/bus-attendance';
import { friendlyError } from '@staff/lib/errors';

/**
 * Offline bus-attendance queue, bound to identity: every item carries
 * attendant + school + bus + trip + direction, and a flush only sends
 * items that belong to the signed-in account and its school. Another
 * attendant signing in on the same phone can never sync (or see) the
 * previous person's queued marks.
 *
 * One queued mark per student per direction per day: correcting a mark
 * replaces the queued one, so only the latest status ever syncs.
 * A mark the server rejects stays queued as failed with its reason —
 * the attendant can retry or discard it. Nothing is silently dropped.
 */

const INDEX_KEY = 'instiflow_boarding_q_index';
const ITEM_PREFIX = 'instiflow_boarding_q_';
const SECURE_STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export interface BoardingIdentity {
  userId: string;
  schoolId: string;
  busId: string | null;
  tripId: string | null;
}

export interface QueuedBoardingItem extends BoardingIdentity {
  key: string;
  clientId: string;
  studentId: string;
  studentName: string;
  direction: BusDirection;
  status: BusMarkStatus;
  routeId: string | null;
  stopId: string | null;
  stopName: string | null;
  markedByName: string | null;
  recordedAt: string;
  queuedAt: string;
  attempts: number;
  lastError: string | null;
}

export type EnqueueBoardingInput = Omit<
  QueuedBoardingItem,
  'key' | 'queuedAt' | 'attempts' | 'lastError'
>;

export function boardingQueueKey(input: {
  userId: string;
  schoolId: string;
  busId: string | null;
  tripId: string | null;
  studentId: string;
  direction: BusDirection;
  recordedAt: string;
}): string {
  const day = input.recordedAt.slice(0, 10);
  return [
    input.userId,
    input.schoolId,
    input.busId ?? 'nobus',
    input.tripId ?? 'notrip',
    input.studentId,
    input.direction,
    day,
  ]
    .join('_')
    .replace(/[^A-Za-z0-9_-]/g, '-');
}

/** Only items for this exact user + school may sync under this session. */
export function itemsForIdentity(
  items: readonly QueuedBoardingItem[],
  identity: { userId: string; schoolId: string },
): QueuedBoardingItem[] {
  return items.filter(
    (item) => item.userId === identity.userId && item.schoolId === identity.schoolId,
  );
}

function storageKey(key: string): string {
  return `${ITEM_PREFIX}${key}`;
}

function getWebStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

async function readRaw(key: string): Promise<string | null> {
  try {
    if (Platform.OS === 'web') return getWebStorage()?.getItem(key) ?? null;
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function writeRaw(key: string, value: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      getWebStorage()?.setItem(key, value);
      return;
    }
    await SecureStore.setItemAsync(key, value, SECURE_STORE_OPTIONS);
  } catch {
    // Best-effort offline persistence.
  }
}

async function deleteRaw(key: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      getWebStorage()?.removeItem(key);
      return;
    }
    await SecureStore.deleteItemAsync(key);
  } catch {
    // Best-effort cleanup.
  }
}

async function readIndex(): Promise<string[]> {
  const raw = await readRaw(INDEX_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string') : [];
  } catch {
    return [];
  }
}

async function writeIndex(keys: string[]): Promise<void> {
  if (keys.length === 0) {
    await deleteRaw(INDEX_KEY);
    return;
  }
  await writeRaw(INDEX_KEY, JSON.stringify(keys));
}

const STATUSES: readonly string[] = ['boarded', 'dropped', 'not_boarded', 'absent', 'not_marked'];

/** Accepts new items and legacy boarded/dropped items queued by older builds. */
function normalizeItem(value: unknown): QueuedBoardingItem | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (
    typeof v.key !== 'string' ||
    typeof v.userId !== 'string' ||
    typeof v.schoolId !== 'string' ||
    typeof v.studentId !== 'string' ||
    typeof v.status !== 'string' ||
    !STATUSES.includes(v.status)
  ) {
    return null;
  }
  const status = v.status as BusMarkStatus;
  const direction: BusDirection =
    v.direction === 'drop' || v.direction === 'pickup' ? v.direction : directionForStatus(status);
  const text = (x: unknown): string | null => (typeof x === 'string' && x ? x : null);
  return {
    key: v.key,
    clientId: text(v.clientId) ?? v.key,
    userId: v.userId,
    schoolId: v.schoolId,
    busId: text(v.busId),
    tripId: text(v.tripId),
    routeId: text(v.routeId),
    stopId: text(v.stopId),
    stopName: text(v.stopName),
    markedByName: text(v.markedByName),
    studentId: v.studentId,
    studentName: text(v.studentName) ?? 'Student',
    direction,
    status,
    recordedAt: text(v.recordedAt) ?? new Date().toISOString(),
    queuedAt: text(v.queuedAt) ?? new Date().toISOString(),
    attempts: typeof v.attempts === 'number' ? v.attempts : 0,
    lastError: text(v.lastError),
  };
}

function isConnectivityFailure(error: unknown): boolean {
  return (
    error instanceof ApiError && (error.isNetworkError || error.isTimeout || error.status === 0)
  );
}

type BoardingQueueState = {
  items: QueuedBoardingItem[];
  syncing: boolean;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  enqueue: (input: EnqueueBoardingInput) => Promise<QueuedBoardingItem>;
  remove: (key: string) => Promise<void>;
  flush: (
    identity: { userId: string; schoolId: string },
    submit?: (item: QueuedBoardingItem) => Promise<unknown>,
  ) => Promise<{ synced: number; failed: number; skipped: number }>;
};

let hydratePromise: Promise<void> | null = null;

export const useBoardingQueueStore = create<BoardingQueueState>((set, get) => ({
  items: [],
  syncing: false,
  hydrated: false,

  async hydrate() {
    if (get().hydrated) return;
    if (hydratePromise) return hydratePromise;
    hydratePromise = (async () => {
      const keys = await readIndex();
      const loaded: QueuedBoardingItem[] = [];
      for (const key of keys) {
        const raw = await readRaw(storageKey(key));
        if (!raw) continue;
        try {
          const item = normalizeItem(JSON.parse(raw) as unknown);
          if (item) loaded.push(item);
        } catch {
          // Ignore corrupted entry.
        }
      }
      // Keep anything enqueued while hydration was in flight.
      const merged = [...loaded];
      for (const item of get().items) {
        if (!merged.some((x) => x.key === item.key)) merged.push(item);
      }
      set({ items: merged, hydrated: true });
    })();
    try {
      await hydratePromise;
    } finally {
      hydratePromise = null;
    }
  },

  async enqueue(input) {
    await get().hydrate();
    const key = boardingQueueKey(input);
    const item: QueuedBoardingItem = {
      ...input,
      key,
      queuedAt: new Date().toISOString(),
      attempts: 0,
      lastError: null,
    };
    const replaced = get().items.filter((x) => x.key === key);
    const nextItems = [...get().items.filter((x) => x.key !== key), item];
    set({ items: nextItems, hydrated: true });
    for (const old of replaced) {
      if (old.key !== key) await deleteRaw(storageKey(old.key));
    }
    await writeRaw(storageKey(key), JSON.stringify(item));
    await writeIndex(nextItems.map((x) => x.key));
    return item;
  },

  async remove(key) {
    await get().hydrate();
    const nextItems = get().items.filter((x) => x.key !== key);
    set({ items: nextItems });
    await deleteRaw(storageKey(key));
    await writeIndex(nextItems.map((x) => x.key));
  },

  async flush(identity, submit) {
    await get().hydrate();
    if (get().syncing) return { synced: 0, failed: 0, skipped: 0 };
    const mine = itemsForIdentity(get().items, identity);
    const skipped = get().items.length - mine.length;
    if (mine.length === 0) return { synced: 0, failed: 0, skipped };

    const toInput = (item: QueuedBoardingItem) => ({
      studentId: item.studentId,
      direction: item.direction,
      status: item.status,
      busId: item.busId,
      routeId: item.routeId,
      tripId: item.tripId,
      stopId: item.stopId,
      stopName: item.stopName,
      markedByUserId: item.userId,
      markedByName: item.markedByName,
      clientId: item.clientId,
      recordedAt: item.recordedAt,
    });

    const keepFailed = async (item: QueuedBoardingItem, message: string) => {
      const updated: QueuedBoardingItem = {
        ...item,
        attempts: item.attempts + 1,
        lastError: message,
      };
      const nextItems = get().items.map((x) => (x.key === item.key ? updated : x));
      set({ items: nextItems });
      await writeRaw(storageKey(item.key), JSON.stringify(updated));
      await writeIndex(nextItems.map((x) => x.key));
    };

    set({ syncing: true });
    let synced = 0;
    let failed = 0;
    try {
      if (submit) {
        // Test seam: one mark at a time.
        for (const item of mine) {
          try {
            await submit(item);
            synced += 1;
            await get().remove(item.key);
          } catch (error) {
            failed += 1;
            if (isConnectivityFailure(error)) break;
            await keepFailed(item, friendlyError(error, 'School server did not accept this mark.'));
          }
        }
        return { synced, failed, skipped };
      }

      // Backend batch sync (max 200): accepted and duplicate marks leave
      // the queue; rejected marks stay, shown with the server's reason.
      for (let start = 0; start < mine.length; start += 200) {
        const chunk = mine.slice(start, start + 200);
        let results;
        try {
          results = await roleDashboardsApi.postBoardingSync(chunk.map(toInput));
        } catch (error) {
          if (isConnectivityFailure(error)) {
            failed += chunk.length;
            break;
          }
          if (error instanceof ApiError && error.status === 404) {
            // Older backend without the sync endpoint: send one by one.
            for (const item of chunk) {
              try {
                await roleDashboardsApi.postBoarding(toInput(item));
                synced += 1;
                await get().remove(item.key);
              } catch (singleError) {
                failed += 1;
                if (isConnectivityFailure(singleError)) break;
                await keepFailed(
                  item,
                  friendlyError(singleError, 'School server did not accept this mark.'),
                );
              }
            }
            continue;
          }
          failed += chunk.length;
          for (const item of chunk) {
            await keepFailed(item, friendlyError(error, 'School server did not accept this mark.'));
          }
          continue;
        }
        const byClientId = new Map(results.map((r) => [r.clientId, r]));
        for (const item of chunk) {
          const result = byClientId.get(item.clientId);
          if (result && result.outcome !== 'rejected') {
            synced += 1;
            await get().remove(item.key);
          } else {
            failed += 1;
            await keepFailed(item, result?.error ?? 'School server did not accept this mark.');
          }
        }
      }
      return { synced, failed, skipped };
    } finally {
      set({ syncing: false });
    }
  },
}));
