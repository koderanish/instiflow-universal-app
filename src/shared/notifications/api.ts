import { usePrefsStore } from '@parent/stores/prefs-store';
import { apiClient } from '@teacher/api/services';

import {
  inboxReadBody,
  legacyPushPath,
  parseInbox,
  shouldFallbackToLegacy,
  type DevicePayload,
  type InboxItem,
  type PushRole,
} from './rules';

/**
 * Push device + inbox API for every role, on the shared authenticated
 * client (one login, same token for Admin/Teacher/Driver/Attendant/
 * Support/Parent). Tolerant by design: the new devices endpoint is tried
 * first and the older per-role push-token endpoint is the fallback while
 * the backend piece rolls out, so a phone never ends up unregistered
 * just because one route is missing.
 */

const statusOf = (error: unknown): number | null =>
  typeof error === 'object' && error !== null && 'status' in error
    ? typeof (error as { status?: unknown }).status === 'number'
      ? ((error as { status: number }).status as number)
      : null
    : null;

/** Parent legacy endpoint wants the category choices; read the saved ones, never clobber them. */
function parentPrefs(): Record<string, boolean> {
  return { ...usePrefsStore.getState().notifications };
}

async function registerLegacy(payload: DevicePayload, role: PushRole): Promise<void> {
  const body: Record<string, unknown> = {
    token: payload.token,
    platform: payload.platform,
    device_id: payload.device_id,
  };
  if (role === 'parent') body.prefs = parentPrefs();
  await apiClient.post<unknown>(legacyPushPath(role), body);
}

/**
 * Registers this phone for the signed-in user+school (the server binds the
 * device to whoever the access token belongs to). A null token is a
 * PRESENCE registration (app/inbox device, push off/unavailable) and only
 * goes to the primary endpoint — the legacy per-role endpoints need a real
 * token and would reject it. If the primary route is missing on an older
 * backend, the /devices/register alias shapes are tried before giving up.
 * Resolves true when an endpoint accepted the device; false is a quiet,
 * non-blocking failure.
 */
export async function registerDevice(payload: DevicePayload, role: PushRole): Promise<boolean> {
  try {
    await apiClient.post<unknown>('/notifications/push-token', payload);
    return true;
  } catch (error) {
    if (!shouldFallbackToLegacy(statusOf(error))) return false;
  }
  if (payload.token === null) {
    for (const path of ['/notifications/devices/register', '/devices/register']) {
      try {
        await apiClient.post<unknown>(path, payload);
        return true;
      } catch (error) {
        if (!shouldFallbackToLegacy(statusOf(error))) return false;
      }
    }
    return false;
  }
  try {
    await registerLegacy(payload, role);
    return true;
  } catch {
    return false;
  }
}

async function removeLegacy(token: string | null, role: PushRole): Promise<void> {
  if (!token) return; // Presence-only rows only exist on the primary endpoint.
  // The shared client's delete() takes options; the endpoint reads a body.
  await apiClient.request<unknown>({
    path: legacyPushPath(role),
    method: 'DELETE',
    body: { token },
    ...(role === 'parent' ? { query: { token } } : {}),
  });
}

/**
 * Removes/deactivates this phone's registration: DELETE
 * /notifications/push-token with the same body as registration (token may
 * be null for a presence-only device). The legacy shape is also attempted
 * when there is a token (best effort) so logout / login-switch never
 * leaves the old account receiving this phone's pushes or counting it as
 * an app device, whichever endpoint created the row.
 */
export async function unregisterDevice(payload: DevicePayload, role: PushRole): Promise<void> {
  await Promise.allSettled([
    apiClient.request<unknown>({
      path: '/notifications/push-token',
      method: 'DELETE',
      body: payload,
    }),
    removeLegacy(payload.token, role),
  ]);
}

/**
 * In-app inbox list. Primary: GET /notifications/inbox. On an older backend,
 * fall back to the notices list every role already had, parsed the same way.
 */
export async function fetchInbox(): Promise<InboxItem[]> {
  try {
    const payload = await apiClient.get<unknown>('/notifications/inbox', { limit: 50 });
    return parseInbox(payload);
  } catch (error) {
    if (!shouldFallbackToLegacy(statusOf(error))) throw error;
  }
  const payload = await apiClient.get<unknown>('/notices', { limit: 50 });
  return parseInbox(payload);
}

/** Marks one inbox item read: POST /notifications/inbox/read { ids }. Never throws. */
export async function markInboxRead(id: string): Promise<void> {
  try {
    await apiClient.post<unknown>('/notifications/inbox/read', inboxReadBody(id));
  } catch {
    // Local state already shows it read; the server copy catches up later.
  }
}

/** Marks the whole inbox read: POST /notifications/inbox/read { all: true }. Never throws. */
export async function markInboxAllRead(): Promise<void> {
  try {
    await apiClient.post<unknown>('/notifications/inbox/read', { all: true });
  } catch {
    // Local state already shows all read.
  }
}
