import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import type { AttendanceStatus } from '@teacher/api/services/attendance.service';
import type { QueueOwner } from './offline-queue';
import type { StatusMap } from './status';

const PREFIX = 'instiflow_att_draft_';
const VALID_STATUSES = new Set<AttendanceStatus>(['present', 'absent', 'late']);
const SECURE_STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

function draftKey(
  owner: QueueOwner,
  classId: number,
  sectionId: number | null,
  iso: string,
): string {
  // SecureStore keys only allow alphanumeric, ".", "-", and "_".
  // Bound to user + school: unsaved marks must not reappear under another
  // login on a shared phone. Pre-binding drafts use a different key and
  // are simply never read again.
  return `${PREFIX}${owner.institutionId}_${owner.userId}_${classId}_${sectionId ?? 0}_${iso.replace(/[^0-9-]/g, '')}`;
}

function getWebStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** Saves unsaved attendance edits locally so a network drop or reload never loses marks. */
export async function saveAttendanceDraft(
  owner: QueueOwner,
  classId: number,
  sectionId: number | null,
  iso: string,
  edits: StatusMap,
): Promise<void> {
  const key = draftKey(owner, classId, sectionId, iso);
  const entries = Object.entries(edits).filter(([, v]) => VALID_STATUSES.has(v));
  if (entries.length === 0) {
    await clearAttendanceDraft(owner, classId, sectionId, iso);
    return;
  }
  const raw = JSON.stringify(Object.fromEntries(entries));
  try {
    if (Platform.OS === 'web') {
      getWebStorage()?.setItem(key, raw);
      return;
    }
    await SecureStore.setItemAsync(key, raw, SECURE_STORE_OPTIONS);
  } catch {
    // Best-effort draft storage: never crash attendance marking if storage is full/unavailable.
  }
}

/** Loads any previously saved unsaved edits for this class/section/day. */
export async function loadAttendanceDraft(
  owner: QueueOwner,
  classId: number,
  sectionId: number | null,
  iso: string,
): Promise<StatusMap> {
  const key = draftKey(owner, classId, sectionId, iso);
  try {
    const raw =
      Platform.OS === 'web'
        ? (getWebStorage()?.getItem(key) ?? null)
        : await SecureStore.getItemAsync(key);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: StatusMap = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      const id = Number(k);
      if (Number.isInteger(id) && id > 0 && typeof v === 'string' && VALID_STATUSES.has(v as AttendanceStatus)) {
        out[id] = v as AttendanceStatus;
      }
    }
    return out;
  } catch {
    return {};
  }
}

/** Clears the local draft once attendance is saved or discarded. */
export async function clearAttendanceDraft(
  owner: QueueOwner,
  classId: number,
  sectionId: number | null,
  iso: string,
): Promise<void> {
  const key = draftKey(owner, classId, sectionId, iso);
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
