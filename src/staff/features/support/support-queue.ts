import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { create } from 'zustand';

import { roleDashboardsApi } from '@staff/api/services';
import { ApiError } from '@staff/api/client';
import {
  actionStatus,
  type DutyAction,
  type SupportDutyStatus,
} from '@staff/features/support/support-duties';
import { friendlyError } from '@staff/lib/errors';

/**
 * Offline queue for support-duty updates (start / done / problem), bound to
 * identity like the bus-attendance queue: every item carries user + school,
 * and a flush only sends the signed-in person's own items. Another person
 * signing in on the same phone can never sync the previous person's work.
 *
 * One queued update per duty per action: tapping Start twice offline queues
 * once, so duplicate taps never double-send. Start then Done offline keeps
 * both, in order, so the server sees the real sequence.
 *
 * Photo proof is never queued: a base64 photo does not fit secure storage,
 * so a photo-required duty can only be marked done with internet. The
 * screen says so plainly instead of pretending the photo was saved.
 */

const INDEX_KEY = 'instiflow_support_q_index';
const ITEM_PREFIX = 'instiflow_support_q_';
const SECURE_STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export interface QueuedDutyUpdate {
  key: string;
  clientId: string;
  userId: string;
  schoolId: string;
  dutyId: string;
  dutyTitle: string;
  action: DutyAction;
  status: SupportDutyStatus;
  note: string | null;
  recordedAt: string;
  queuedAt: string;
  attempts: number;
  lastError: string | null;
}

export interface EnqueueDutyInput {
  userId: string;
  schoolId: string;
  dutyId: string;
  dutyTitle: string;
  action: DutyAction;
  note?: string | null;
  recordedAt: string;
}

export function dutyQueueKey(input: {
  userId: string;
  schoolId: string;
  dutyId: string;
  action: DutyAction;
}): string {
  return [input.userId, input.schoolId, input.dutyId, input.action]
    .join('_')
    .replace(/[^A-Za-z0-9_-]/g, '-');
}

/** Only items for this exact user + school may sync under this session. */
export function dutyItemsForIdentity(
  items: readonly QueuedDutyUpdate[],
  identity: { userId: string; schoolId: string },
): QueuedDutyUpdate[] {
  return items.filter(
    (item) => item.userId === identity.userId && item.schoolId === identity.schoolId,
  );
}

/**
 * Add an update, replacing a queued one for the same duty + action (the
 * latest tap wins, the queue never holds the same step twice). Order is
 * kept by recordedAt so Start still syncs before Done.
 */
export function mergeQueuedUpdate(
  items: readonly QueuedDutyUpdate[],
  next: QueuedDutyUpdate,
): QueuedDutyUpdate[] {
  const rest = items.filter((item) => item.key !== next.key);
  return [...rest, next].sort((a, b) =>
    a.recordedAt === b.recordedAt
      ? a.queuedAt < b.queuedAt
        ? -1
        : 1
      : a.recordedAt < b.recordedAt
        ? -1
        : 1,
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

const ACTIONS: readonly string[] = ['start', 'complete', 'blocked'];

function normalizeItem(value: unknown): QueuedDutyUpdate | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (
    typeof v.key !== 'string' ||
    typeof v.userId !== 'string' ||
    typeof v.schoolId !== 'string' ||
    typeof v.dutyId !== 'string' ||
    typeof v.action !== 'string' ||
    !ACTIONS.includes(v.action)
  ) {
    return null;
  }
  const action = v.action as DutyAction;
  const text = (x: unknown): string | null => (typeof x === 'string' && x ? x : null);
  return {
    key: v.key,
    clientId: text(v.clientId) ?? v.key,
    userId: v.userId,
    schoolId: v.schoolId,
    dutyId: v.dutyId,
    dutyTitle: text(v.dutyTitle) ?? 'Duty',
    action,
    status: actionStatus(action),
    note: text(v.note),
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

type SupportQueueState = {
  items: QueuedDutyUpdate[];
  syncing: boolean;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  enqueue: (input: EnqueueDutyInput) => Promise<QueuedDutyUpdate>;
  remove: (key: string) => Promise<void>;
  flush: (
    identity: { userId: string; schoolId: string },
    submit?: (item: QueuedDutyUpdate) => Promise<unknown>,
  ) => Promise<{ synced: number; failed: number; skipped: number }>;
};

let hydratePromise: Promise<void> | null = null;

export const useSupportQueueStore = create<SupportQueueState>((set, get) => ({
  items: [],
  syncing: false,
  hydrated: false,

  async hydrate() {
    if (get().hydrated) return;
    if (hydratePromise) return hydratePromise;
    hydratePromise = (async () => {
      const keys = await readIndex();
      const loaded: QueuedDutyUpdate[] = [];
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
    const key = dutyQueueKey(input);
    const item: QueuedDutyUpdate = {
      key,
      clientId: `${input.userId}-${input.dutyId}-${input.action}-${input.recordedAt}`,
      userId: input.userId,
      schoolId: input.schoolId,
      dutyId: input.dutyId,
      dutyTitle: input.dutyTitle,
      action: input.action,
      status: actionStatus(input.action),
      note: input.note?.trim() || null,
      recordedAt: input.recordedAt,
      queuedAt: new Date().toISOString(),
      attempts: 0,
      lastError: null,
    };
    const items = mergeQueuedUpdate(get().items, item);
    set({ items });
    await writeRaw(storageKey(key), JSON.stringify(item));
    await writeIndex(items.map((entry) => entry.key));
    return item;
  },

  async remove(key) {
    const items = get().items.filter((item) => item.key !== key);
    set({ items });
    await deleteRaw(storageKey(key));
    await writeIndex(items.map((entry) => entry.key));
  },

  async flush(identity, submit) {
    await get().hydrate();
    if (get().syncing) return { synced: 0, failed: 0, skipped: 0 };
    const mine = dutyItemsForIdentity(get().items, identity);
    const skipped = get().items.length - mine.length;
    if (mine.length === 0) return { synced: 0, failed: 0, skipped };
    set({ syncing: true });
    let synced = 0;
    let failed = 0;
    try {
      for (const item of mine) {
        try {
          if (submit) {
            await submit(item);
          } else {
            await roleDashboardsApi.updateTaskStatus(item.dutyId, item.status, {
              reason: item.note,
              clientMutationId: item.clientId,
            });
          }
          synced += 1;
          await get().remove(item.key);
        } catch (error) {
          failed += 1;
          const updated: QueuedDutyUpdate = {
            ...item,
            attempts: item.attempts + 1,
            lastError: isConnectivityFailure(error)
              ? 'No internet yet. Will send when internet returns.'
              : friendlyError(error),
          };
          const items = get().items.map((entry) => (entry.key === item.key ? updated : entry));
          set({ items });
          await writeRaw(storageKey(item.key), JSON.stringify(updated));
          // Still offline: stop here, later updates keep their order.
          if (isConnectivityFailure(error)) break;
        }
      }
    } finally {
      set({ syncing: false });
    }
    return { synced, failed, skipped };
  },
}));
