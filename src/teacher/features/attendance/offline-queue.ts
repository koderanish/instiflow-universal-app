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

/** Who queued attendance belongs to. A shared phone must never sync one
 * teacher's marks under another teacher's (or another school's) login. */
export interface QueueOwner {
  userId: number;
  institutionId: number;
}

export type QueuedAttendanceStatus = 'pending' | 'failed';

export interface QueuedAttendanceItem {
  key: string;
  ownerUserId: number;
  institutionId: number;
  classId: number;
  sectionId: number | null;
  classLabel: string;
  iso: string;
  records: BulkAttendanceRecord[];
  queuedAt: string;
  /** pending = waiting to sync; failed = server rejected it, needs a retry or discard. */
  status: QueuedAttendanceStatus;
}

export interface EnqueueAttendanceInput {
  owner: QueueOwner;
  classId: number;
  sectionId: number | null;
  classLabel: string;
  iso: string;
  records: BulkAttendanceRecord[];
}

export interface FlushResult {
  synced: number;
  failed: number;
  syncedItems: QueuedAttendanceItem[];
  failedItems: QueuedAttendanceItem[];
}

export function attendanceQueueKey(
  owner: QueueOwner,
  classId: number,
  sectionId: number | null,
  iso: string,
): string {
  return `${owner.institutionId}_${owner.userId}_${classId}_${sectionId ?? 0}_${iso.replace(/[^0-9-]/g, '')}`;
}

export function queueOwnerOf(user: {
  id?: number | string | null;
  institution_id?: number | string | null;
} | null | undefined): QueueOwner | null {
  const userId = Number(user?.id);
  const institutionId = Number(user?.institution_id);
  if (!Number.isInteger(userId) || userId <= 0) return null;
  if (!Number.isInteger(institutionId) || institutionId <= 0) return null;
  return { userId, institutionId };
}

function belongsTo(item: QueuedAttendanceItem, owner: QueueOwner): boolean {
  return item.ownerUserId === owner.userId && item.institutionId === owner.institutionId;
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
    typeof v.ownerUserId === 'number' &&
    typeof v.institutionId === 'number' &&
    typeof v.classId === 'number' &&
    typeof v.iso === 'string' &&
    Array.isArray(v.records) &&
    v.records.length > 0
  );
}

type AttendanceQueueState = {
  /** Only the signed-in owner's items are ever held in memory. */
  items: QueuedAttendanceItem[];
  owner: QueueOwner | null;
  syncing: boolean;
  hydrated: boolean;
  hydrate: (owner: QueueOwner | null) => Promise<void>;
  enqueue: (input: EnqueueAttendanceInput) => Promise<QueuedAttendanceItem>;
  remove: (key: string) => Promise<void>;
  /** Drop in-memory state on sign-out. Stored items stay for their owner. */
  resetSession: () => void;
  flush: (
    owner: QueueOwner | null,
    submit?: (records: BulkAttendanceRecord[]) => Promise<unknown>,
    options?: { retryFailed?: boolean },
  ) => Promise<FlushResult>;
};

export const useAttendanceQueueStore = create<AttendanceQueueState>((set, get) => ({
  items: [],
  owner: null,
  syncing: false,
  hydrated: false,

  async hydrate(owner) {
    if (!owner) {
      set({ items: [], owner: null, hydrated: true });
      return;
    }
    const keys = await readIndex();
    const loaded: QueuedAttendanceItem[] = [];
    const keepKeys: string[] = [];
    for (const key of keys) {
      const raw = await readRaw(storageKey(key));
      if (!raw) continue;
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        continue;
      }
      if (!isValidItem(parsed)) {
        // Legacy items queued before owner binding cannot be proven to
        // belong to this login, so they are removed rather than synced
        // under whoever signs in next.
        await deleteRaw(storageKey(key));
        continue;
      }
      keepKeys.push(key);
      if (belongsTo(parsed, owner)) {
        loaded.push({ ...parsed, status: parsed.status === 'failed' ? 'failed' : 'pending' });
      }
    }
    if (keepKeys.length !== keys.length) await writeIndex(keepKeys);
    set({ items: loaded, owner, hydrated: true });
  },

  async enqueue(input) {
    const key = attendanceQueueKey(input.owner, input.classId, input.sectionId, input.iso);
    const item: QueuedAttendanceItem = {
      key,
      ownerUserId: input.owner.userId,
      institutionId: input.owner.institutionId,
      classId: input.classId,
      sectionId: input.sectionId,
      classLabel: input.classLabel,
      iso: input.iso,
      records: input.records,
      queuedAt: new Date().toISOString(),
      status: 'pending',
    };
    const current = get().owner && belongsTo(item, get().owner as QueueOwner) ? get().items : [];
    const nextItems = [...current.filter((x) => x.key !== key), item];
    set({ items: nextItems, owner: input.owner, hydrated: true });
    await writeRaw(storageKey(key), JSON.stringify(item));
    const index = await readIndex();
    await writeIndex([...index.filter((k) => k !== key), key]);
    return item;
  },

  async remove(key) {
    const nextItems = get().items.filter((x) => x.key !== key);
    set({ items: nextItems });
    await deleteRaw(storageKey(key));
    const index = await readIndex();
    await writeIndex(index.filter((k) => k !== key));
  },

  resetSession() {
    set({ items: [], owner: null, syncing: false, hydrated: false });
  },

  async flush(owner, submit = (records) => attendanceApi.markBulk(records), options) {
    const empty: FlushResult = { synced: 0, failed: 0, syncedItems: [], failedItems: [] };
    if (!owner || get().syncing) return empty;
    // Never sync another login's marks, even if state was not re-hydrated.
    const snapshot = get().items.filter(
      (item) =>
        belongsTo(item, owner) && (item.status === 'pending' || options?.retryFailed === true),
    );
    if (snapshot.length === 0) return empty;

    set({ syncing: true });
    const syncedItems: QueuedAttendanceItem[] = [];
    const failedItems: QueuedAttendanceItem[] = [];

    try {
      for (const item of snapshot) {
        // Logout / login switch mid-flush: the auth token now belongs to
        // someone else, so stop here. Remaining items stay stored pending
        // for their owner instead of syncing under the new login.
        const sessionOwner = get().owner;
        if (
          !sessionOwner ||
          sessionOwner.userId !== owner.userId ||
          sessionOwner.institutionId !== owner.institutionId
        ) {
          break;
        }
        try {
          await submit(item.records);
          syncedItems.push(item);
          await get().remove(item.key);
        } catch (err) {
          if (isConnectivityFailure(err)) {
            // Still offline — keep this and the rest pending for reconnect.
            break;
          }
          // Server rejected it (e.g. not class teacher any more). Keep it
          // visible as failed so the teacher can retry or discard it;
          // silently dropping marks would lose attendance.
          const failedItem: QueuedAttendanceItem = { ...item, status: 'failed' };
          failedItems.push(failedItem);
          set({
            items: get().items.map((x) => (x.key === item.key ? failedItem : x)),
          });
          await writeRaw(storageKey(item.key), JSON.stringify(failedItem));
        }
      }
      return {
        synced: syncedItems.length,
        failed: failedItems.length,
        syncedItems,
        failedItems,
      };
    } finally {
      set({ syncing: false });
    }
  },
}));
