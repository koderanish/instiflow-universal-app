import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { create } from 'zustand';

import { attendanceApi } from '@teacher/api/services';
import type { BulkAttendanceRecord } from '@teacher/api/services/attendance.service';
import { isConnectivityFailure } from '@teacher/lib/connectivity';

const INDEX_KEY = 'instiflow_att_q_index';
const ITEM_PREFIX = 'instiflow_att_q_';
const SECURE_STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export interface QueuedAttendanceItem {
  key: string;
  classId: number;
  sectionId: number | null;
  classLabel: string;
  iso: string;
  records: BulkAttendanceRecord[];
  queuedAt: string;
}

export type EnqueueAttendanceInput = Omit<QueuedAttendanceItem, 'key' | 'queuedAt'>;

export interface FlushResult {
  synced: number;
  failed: number;
  syncedItems: QueuedAttendanceItem[];
}

export function attendanceQueueKey(classId: number, sectionId: number | null, iso: string): string {
  return `${classId}_${sectionId ?? 0}_${iso.replace(/[^0-9-]/g, '')}`;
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

function isValidItem(value: unknown): value is QueuedAttendanceItem {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.key === 'string' &&
    typeof v.classId === 'number' &&
    typeof v.iso === 'string' &&
    Array.isArray(v.records) &&
    v.records.length > 0
  );
}

type AttendanceQueueState = {
  items: QueuedAttendanceItem[];
  syncing: boolean;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  enqueue: (input: EnqueueAttendanceInput) => Promise<QueuedAttendanceItem>;
  remove: (key: string) => Promise<void>;
  flush: (
    submit?: (records: BulkAttendanceRecord[]) => Promise<unknown>,
  ) => Promise<FlushResult>;
};

export const useAttendanceQueueStore = create<AttendanceQueueState>((set, get) => ({
  items: [],
  syncing: false,
  hydrated: false,

  async hydrate() {
    const keys = await readIndex();
    const loaded: QueuedAttendanceItem[] = [];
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
    const key = attendanceQueueKey(input.classId, input.sectionId, input.iso);
    const item: QueuedAttendanceItem = {
      ...input,
      key,
      queuedAt: new Date().toISOString(),
    };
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

  async flush(submit = (records) => attendanceApi.markBulk(records)) {
    if (get().syncing) {
      return { synced: 0, failed: 0, syncedItems: [] };
    }
    const snapshot = [...get().items];
    if (snapshot.length === 0) {
      return { synced: 0, failed: 0, syncedItems: [] };
    }

    set({ syncing: true });
    const syncedItems: QueuedAttendanceItem[] = [];
    let failed = 0;

    try {
      for (const item of snapshot) {
        try {
          await submit(item.records);
          syncedItems.push(item);
          await get().remove(item.key);
        } catch (err) {
          failed += 1;
          if (isConnectivityFailure(err)) {
            // Still offline — keep remaining items queued for next reconnect.
            break;
          }
          // Non-network server rejection (e.g. 403/400): drop so it cannot block future syncs.
          await get().remove(item.key);
        }
      }
      return { synced: syncedItems.length, failed, syncedItems };
    } finally {
      set({ syncing: false });
    }
  },
}));
