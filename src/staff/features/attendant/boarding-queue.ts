import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { create } from 'zustand';

import { roleDashboardsApi } from '@staff/api/services';
import { ApiError } from '@staff/api/client';

/**
 * Offline boarding / drop-off queue, following the teacher attendance queue
 * pattern but bound to identity: every item carries user + school + bus +
 * trip, and a flush only sends items that belong to the signed-in account
 * and its school. Another attendant signing in on the same phone can never
 * sync (or see) the previous person's queued marks.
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
  status: 'boarded' | 'dropped';
  routeId: string | null;
  recordedAt: string;
  queuedAt: string;
}

export type EnqueueBoardingInput = Omit<QueuedBoardingItem, 'key' | 'queuedAt'>;

export function boardingQueueKey(input: {
  userId: string;
  schoolId: string;
  busId: string | null;
  tripId: string | null;
  studentId: string;
  status: string;
  recordedAt: string;
}): string {
  const day = input.recordedAt.slice(0, 10);
  return [
    input.userId,
    input.schoolId,
    input.busId ?? 'nobus',
    input.tripId ?? 'notrip',
    input.studentId,
    input.status,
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

function isValidItem(value: unknown): value is QueuedBoardingItem {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.key === 'string' &&
    typeof v.userId === 'string' &&
    typeof v.schoolId === 'string' &&
    typeof v.studentId === 'string' &&
    (v.status === 'boarded' || v.status === 'dropped')
  );
}

function isConnectivityFailure(error: unknown): boolean {
  return error instanceof ApiError && (error.isNetworkError || error.isTimeout || error.status === 0);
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

export const useBoardingQueueStore = create<BoardingQueueState>((set, get) => ({
  items: [],
  syncing: false,
  hydrated: false,

  async hydrate() {
    const keys = await readIndex();
    const loaded: QueuedBoardingItem[] = [];
    for (const key of keys) {
      const raw = await readRaw(storageKey(key));
      if (!raw) continue;
      try {
        const parsed: unknown = JSON.parse(raw);
        if (isValidItem(parsed)) loaded.push(parsed);
      } catch {
        // Ignore corrupted entry.
      }
    }
    set({ items: loaded, hydrated: true });
  },

  async enqueue(input) {
    const key = boardingQueueKey(input);
    const item: QueuedBoardingItem = { ...input, key, queuedAt: new Date().toISOString() };
    const nextItems = [...get().items.filter((x) => x.key !== key), item];
    set({ items: nextItems, hydrated: true });
    await writeRaw(storageKey(key), JSON.stringify(item));
    await writeIndex(nextItems.map((x) => x.key));
    return item;
  },

  async remove(key) {
    const nextItems = get().items.filter((x) => x.key !== key);
    set({ items: nextItems });
    await deleteRaw(storageKey(key));
    await writeIndex(nextItems.map((x) => x.key));
  },

  async flush(identity, submit) {
    if (get().syncing) return { synced: 0, failed: 0, skipped: 0 };
    const mine = itemsForIdentity(get().items, identity);
    const skipped = get().items.length - mine.length;
    if (mine.length === 0) return { synced: 0, failed: 0, skipped };

    const send =
      submit ??
      ((item: QueuedBoardingItem) =>
        roleDashboardsApi.postBoarding({
          studentId: item.studentId,
          status: item.status,
          busId: item.busId,
          routeId: item.routeId,
          tripId: item.tripId,
          clientId: item.clientId,
          recordedAt: item.recordedAt,
        }));

    set({ syncing: true });
    let synced = 0;
    let failed = 0;
    try {
      for (const item of mine) {
        try {
          await send(item);
          synced += 1;
          await get().remove(item.key);
        } catch (error) {
          failed += 1;
          if (isConnectivityFailure(error)) break;
          // Server rejected this mark (e.g. duplicate): drop it so it
          // cannot block the rest of the queue forever.
          await get().remove(item.key);
        }
      }
      return { synced, failed, skipped };
    } finally {
      set({ syncing: false });
    }
  },
}));
