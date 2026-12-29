import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { registerDevice, unregisterDevice } from './api';
import {
  appVersion,
  deviceName,
  easProjectId,
  loadNotifications,
  pushSupported,
  type NotificationsModule,
} from './native';
import { useSharedPushStore } from './push-store';
import {
  askedKey,
  bindingNeedsReassign,
  buildDevicePayload,
  isExpoPushToken,
  newDeviceId,
  parseBinding,
  permissionFrom,
  PUSH_STORAGE_KEYS,
  serializeBinding,
  teacherOptOutKey,
  type PushBinding,
  type PushPermission,
  type PushRole,
} from './rules';

/**
 * Shared push registration for Admin / Office / Teacher / Parent / Driver /
 * Bus Attendant / Support / Staff. Runs on login, session restore and role
 * switch (see use-push-wiring), refreshes the token every login, and is
 * bound to user + school + device. Permission denied / web / simulator /
 * Expo Go all land in a clear non-blocking state — nothing here throws and
 * nothing blocks sign-in.
 */

export type PushResult = 'ok' | 'denied' | 'unavailable' | 'setup' | 'failed' | 'opted-out';

export interface PushIdentity {
  userId: string;
  schoolId: string | null;
  role: PushRole;
}

const CHANNEL_ID = 'default';
const LOGOUT_WAIT_MS = 4000;

const ownerKeyOf = (identity: PushIdentity): string =>
  `${identity.userId}:${identity.schoolId ?? ''}:${identity.role}`;

async function storageGet(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function storageSet(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Push is native-only anyway; web state is best effort.
    }
    return;
  }
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    // Registration still works; the binding is re-saved next login.
  }
}

async function storageDelete(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Best effort.
    }
    return;
  }
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    // Best effort.
  }
}

/** Stable per-install device id (survives logout so the server can reassign the same phone). */
export async function deviceId(): Promise<string> {
  const saved = await storageGet(PUSH_STORAGE_KEYS.deviceId);
  if (saved) return saved;
  const created = newDeviceId(Date.now(), Math.random());
  await storageSet(PUSH_STORAGE_KEYS.deviceId, created);
  return created;
}

const notifications = (): NotificationsModule => {
  const module = loadNotifications();
  if (!module) throw new Error('Push notifications are not available in this app');
  return module;
};

/** Shows a banner and plays the sound when a notification arrives while the app is open. */
export function configureForegroundNotifications(): void {
  const Notifications = loadNotifications();
  if (!Notifications) return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  const Notifications = notifications();
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'InstiFlow',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
  });
}

const readPermission = async (): Promise<{
  permission: PushPermission;
  canAskAgain: boolean;
}> => {
  const result = await notifications().getPermissionsAsync();
  return { permission: permissionFrom(result), canAskAgain: result.canAskAgain };
};

type TokenOutcome = { token: string } | { problem: 'setup' | 'failed' };

async function fetchToken(): Promise<TokenOutcome> {
  const projectId = easProjectId();
  if (!projectId) return { problem: 'setup' };
  try {
    const { data } = await notifications().getExpoPushTokenAsync({ projectId });
    return isExpoPushToken(data) ? { token: data } : { problem: 'failed' };
  } catch {
    // Most common cause on Android: no FCM/google-services setup in the
    // build yet. Surfaced as a clear failed state, never a crash.
    return { problem: 'failed' };
  }
}

const payloadFor = (token: string, id: string) =>
  buildDevicePayload(token, Platform.OS, id, deviceName(), appVersion());

let inFlight: { key: string; promise: Promise<PushResult> } | null = null;

/**
 * Registers (or refreshes) this phone for the signed-in identity.
 * `ask` shows the system permission prompt only when we have never asked
 * this user on this phone, unless `forceAsk` (the user just tapped
 * "Turn on notifications"). Denied is a final, quiet state.
 */
export function registerPushForSession(
  identity: PushIdentity,
  options: { ask?: boolean; forceAsk?: boolean } = {},
): Promise<PushResult> {
  const key = `${ownerKeyOf(identity)}:${options.forceAsk ? 'force' : 'auto'}`;
  if (inFlight && inFlight.key === key) return inFlight.promise;
  const promise = register(identity, options).finally(() => {
    if (inFlight?.promise === promise) inFlight = null;
  });
  inFlight = { key, promise };
  return promise;
}

async function register(
  identity: PushIdentity,
  options: { ask?: boolean; forceAsk?: boolean },
): Promise<PushResult> {
  const store = useSharedPushStore.getState();
  const ownerKey = ownerKeyOf(identity);
  if (!pushSupported()) {
    store.set({
      permission: 'unavailable',
      registered: false,
      busy: false,
      error: null,
      ownerKey,
    });
    return 'unavailable';
  }
  // Teacher switched alerts off on this phone (Me tab): respect it.
  if (identity.role === 'teacher' && (await storageGet(teacherOptOutKey(identity.userId))) === '1') {
    store.set({ registered: false, busy: false, error: null, ownerKey });
    return 'opted-out';
  }
  store.set({ busy: true, error: null, ownerKey });
  try {
    await ensureAndroidChannel();
    const current = await readPermission();
    let permission = current.permission;
    if (permission !== 'granted' && current.canAskAgain) {
      const alreadyAsked = (await storageGet(askedKey(identity.userId))) === '1';
      if (options.forceAsk || (options.ask && !alreadyAsked)) {
        await storageSet(askedKey(identity.userId), '1');
        permission = permissionFrom(await notifications().requestPermissionsAsync());
      }
    }
    if (permission !== 'granted') {
      useSharedPushStore.getState().set({ permission, registered: false });
      return permission === 'denied' ? 'denied' : 'ok';
    }
    useSharedPushStore.getState().set({ permission: 'granted' });

    const outcome = await fetchToken();
    if ('problem' in outcome) {
      useSharedPushStore.getState().set({ error: outcome.problem, registered: false });
      return outcome.problem;
    }
    const { token } = outcome;
    const id = await deviceId();

    // Login switch / other school on this phone: drop the old binding
    // first so the previous account stops receiving this phone's pushes,
    // then register the new one (server also reassigns by device_id).
    const saved = parseBinding(await storageGet(PUSH_STORAGE_KEYS.binding));
    if (saved && bindingNeedsReassign(saved, identity)) {
      const old = payloadFor(saved.token, saved.deviceId);
      if (old) await unregisterDevice(old, saved.role).catch(() => undefined);
    }

    const payload = payloadFor(token, id);
    const registered = payload ? await registerDevice(payload, identity.role) : false;
    if (registered) {
      const binding: PushBinding = {
        userId: identity.userId,
        schoolId: identity.schoolId,
        role: identity.role,
        token,
        deviceId: id,
      };
      await storageSet(PUSH_STORAGE_KEYS.binding, serializeBinding(binding));
    }
    useSharedPushStore
      .getState()
      .set({ registered, error: registered ? null : 'failed' });
    return registered ? 'ok' : 'failed';
  } catch {
    useSharedPushStore.getState().set({ error: 'failed', registered: false });
    return 'failed';
  } finally {
    useSharedPushStore.getState().set({ busy: false });
  }
}

/** "Turn on notifications" button: always asks (when the phone still allows asking). */
export const enablePush = (identity: PushIdentity): Promise<PushResult> =>
  registerPushForSession(identity, { ask: true, forceAsk: true });

/**
 * On sign out (every role): tells the server to stop sending to this phone
 * for the account that is leaving. Best effort, bounded wait, and it must
 * run BEFORE the session is cleared (the call needs the access token).
 * The device id is kept so the next login reassigns the same phone.
 */
export async function unregisterSharedPush(): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const work = async () => {
    const saved = parseBinding(await storageGet(PUSH_STORAGE_KEYS.binding));
    if (saved) {
      const payload = payloadFor(saved.token, saved.deviceId);
      if (payload) await unregisterDevice(payload, saved.role);
      return;
    }
    // No saved binding (registered by an older build): fetch the token and
    // remove it under every shape the server might hold.
    if (!pushSupported()) return;
    const { permission } = await readPermission();
    if (permission !== 'granted') return;
    const fetched = await fetchToken();
    if ('token' in fetched) {
      const payload = payloadFor(fetched.token, await deviceId());
      if (payload) await unregisterDevice(payload, 'staff');
    }
  };
  try {
    await Promise.race([
      work(),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, LOGOUT_WAIT_MS);
      }),
    ]);
  } catch {
    // The server drops dead tokens by itself when delivery fails.
  } finally {
    if (timer) clearTimeout(timer);
    await storageDelete(PUSH_STORAGE_KEYS.binding);
    useSharedPushStore.getState().reset();
  }
}
