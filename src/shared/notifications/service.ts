import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { registerDevice, unregisterDevice } from './api';
import {
  appBuild,
  appVersion,
  deviceName,
  easProjectId,
  loadNotifications,
  pushSupported,
  schoolAccent,
  schoolName,
  type DevicePushTokenLike,
  type NotificationsModule,
} from './native';
import { useSharedPushStore } from './push-store';
import {
  askedKey,
  bindingNeedsReassign,
  buildDevicePayload,
  buildPresencePayload,
  isExpoPushToken,
  newDeviceId,
  parseBinding,
  permissionFrom,
  pushAccentColor,
  PUSH_STORAGE_KEYS,
  serializeBinding,
  shortPushError,
  teacherOptOutKey,
  type DevicePayload,
  type PushBinding,
  type PushPermission,
  type PushRole,
  type PushStatus,
} from './rules';

/**
 * Shared app-presence + push registration for Admin / Office / Teacher /
 * Parent / Driver / Bus Attendant / Support / Staff. Runs on every login,
 * session restore and role switch (see use-push-wiring).
 *
 * Order matters (live bug: Send Update said "0 with app" for people using
 * the app because push token registration failed with no FCM/native setup
 * and presence was never registered):
 *   1. FIRST register device presence/inbox device with the backend —
 *      POST /notifications/push-token with token: null — even if push
 *      permission is denied or no token can be issued.
 *   2. Then attempt the push token. On success register again with the
 *      token; on failure keep the presence row and update it with the
 *      final push_status/push_error, also stored locally for the inbox.
 * Nothing here throws and nothing blocks sign-in.
 */

export type PushResult = 'ok' | 'denied' | 'unavailable' | 'setup' | 'failed' | 'opted-out';

export interface PushIdentity {
  userId: string;
  schoolId: string | null;
  role: PushRole;
}

/** Must match the expo-notifications plugin `defaultChannel` in app.config.ts and the channel the backend sends on. */
export const PUSH_CHANNEL_ID = 'default';
const CHANNEL_ID = PUSH_CHANNEL_ID;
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
      // Best effort.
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

/**
 * Creates the Android 'default' channel at app startup — before login and
 * before any permission prompt. Android locks a channel's importance/sound
 * at first creation, and the permission prompt + token fetch need a channel
 * to exist, so creating it only inside register() (after login) was too
 * late: a channel first created by an incoming push or an older build kept
 * its lower importance and closed-app notifications stayed silent.
 * Best effort and idempotent: never throws, safe to call on every mount.
 */
let channelReady: { color: string; promise: Promise<void> } | null = null;
/**
 * `accent` is the signed-in school's live theme colour (institution
 * brand_color) when known. The channel light colour follows it, falling
 * back to this build's school accent, then InstiFlow coral. The per-push
 * icon tint itself comes from the backend payload `color`; this is the
 * channel-level tint/LED. Note Android locks most channel settings at
 * first creation (only name/description stay editable), so a colour change
 * fully applies on fresh installs / recreated channels — re-setting here
 * is best-effort and harmless. Re-runs only when the colour changes.
 */
export function ensureAndroidNotificationChannel(accent?: unknown): Promise<void> {
  if (Platform.OS !== 'android') return Promise.resolve();
  // A caller with no colour to offer (register()) must not downgrade a
  // live school colour already applied back to the build accent.
  const color =
    accent === undefined && channelReady
      ? channelReady.color
      : pushAccentColor(accent, schoolAccent());
  if (channelReady?.color === color) return channelReady.promise;
  const promise = (async () => {
    const Notifications = loadNotifications();
    if (!Notifications) return;
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: schoolName() ?? 'InstiFlow',
      description: 'School updates',
      importance: Notifications.AndroidImportance.MAX,
      sound: 'default',
      vibrationPattern: [0, 250, 250, 250],
      enableVibrate: true,
      enableLights: true,
      lightColor: color,
      // AndroidNotificationVisibility.PUBLIC = 1 (fallback if enum missing).
      lockscreenVisibility: Notifications.AndroidNotificationVisibility?.PUBLIC ?? 1,
      showBadge: true,
    });
  })().catch(() => {
    // Let the next startup/registration retry instead of caching failure.
    if (channelReady?.promise === promise) channelReady = null;
  });
  channelReady = { color, promise };
  return promise;
}

/**
 * Startup wiring (root layout mount, before login): foreground banner/sound
 * handler plus the Android channel above.
 */
export function configureForegroundNotifications(accent?: unknown): void {
  void ensureAndroidNotificationChannel(accent);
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

const readPermission = async (): Promise<{
  permission: PushPermission;
  canAskAgain: boolean;
}> => {
  const result = await notifications().getPermissionsAsync();
  return { permission: permissionFrom(result), canAskAgain: result.canAskAgain };
};

type TokenOutcome =
  { token: string } | { problem: 'setup' | 'failed'; pushStatus: PushStatus; pushError: string };

async function fetchToken(devicePushToken?: DevicePushTokenLike): Promise<TokenOutcome> {
  const projectId = easProjectId();
  if (!projectId) {
    return {
      problem: 'setup',
      pushStatus: 'setup',
      pushError: 'Push is not set up in this app build yet.',
    };
  }
  try {
    // Passing the rolled device token (from addPushTokenListener) avoids a
    // fresh device-token fetch inside the listener, which would re-fire it.
    const { data } = await notifications().getExpoPushTokenAsync(
      devicePushToken ? { projectId, devicePushToken } : { projectId },
    );
    return isExpoPushToken(data)
      ? { token: data }
      : {
          problem: 'failed',
          pushStatus: 'token_failed',
          pushError: 'This phone returned an invalid push token.',
        };
  } catch (error) {
    // Most common cause on Android: no FCM/google-services setup in the
    // build yet. Presence stays registered; this is only the push reason.
    return {
      problem: 'failed',
      pushStatus: 'token_failed',
      // Exact native/Expo error (code + message), shown in the status card
      // and sent as push_error — never replaced by a generic line.
      pushError:
        shortPushError(error) ??
        'This phone could not get a push token. The app build may be missing push setup.',
    };
  }
}

const presencePayloadFor = (
  id: string,
  role: PushRole,
  pushStatus: PushStatus,
  pushError: string | null,
): DevicePayload | null =>
  buildPresencePayload(Platform.OS, id, deviceName(), appVersion(), {
    appBuild: appBuild(),
    pushStatus,
    pushError,
    role,
  });

const tokenPayloadFor = (token: string, id: string, role: PushRole): DevicePayload | null =>
  buildDevicePayload(token, Platform.OS, id, deviceName(), appVersion(), {
    appBuild: appBuild(),
    pushStatus: 'granted',
    pushError: null,
    role,
  });

const payloadForBinding = (binding: PushBinding): DevicePayload | null =>
  buildDevicePayload(binding.token, Platform.OS, binding.deviceId, deviceName(), appVersion(), {
    appBuild: appBuild(),
    pushStatus: binding.pushStatus ?? (binding.token ? 'granted' : 'unknown'),
    pushError: binding.pushError ?? null,
    role: binding.role,
  });

async function saveLocalStatus(
  identity: PushIdentity,
  id: string,
  token: string | null,
  pushStatus: PushStatus,
  pushError: string | null,
): Promise<void> {
  const binding: PushBinding = {
    userId: identity.userId,
    schoolId: identity.schoolId,
    role: identity.role,
    token,
    deviceId: id,
    pushStatus,
    pushError,
  };
  await storageSet(PUSH_STORAGE_KEYS.binding, serializeBinding(binding));
  await storageSet(
    PUSH_STORAGE_KEYS.status,
    JSON.stringify({ pushStatus, pushError, ownerKey: ownerKeyOf(identity) }),
  );
}

let inFlight: { key: string; promise: Promise<PushResult> } | null = null;

/**
 * Registers presence first, then push, for the signed-in identity.
 * `ask` shows the system permission prompt only when we have never asked
 * this user on this phone, unless `forceAsk` (Retry / "Turn on").
 */
export interface RegisterPushOptions {
  ask?: boolean;
  forceAsk?: boolean;
  /** Rolled device token from addPushTokenListener; re-registers with it. */
  devicePushToken?: DevicePushTokenLike;
}

export function registerPushForSession(
  identity: PushIdentity,
  options: RegisterPushOptions = {},
): Promise<PushResult> {
  const tokenKey =
    options.devicePushToken && typeof options.devicePushToken.data === 'string'
      ? `:rolled:${options.devicePushToken.data}`
      : '';
  const key = `${ownerKeyOf(identity)}:${options.forceAsk ? 'force' : 'auto'}${tokenKey}`;
  if (inFlight && inFlight.key === key) return inFlight.promise;
  // Serialize: a token-roll/foreground re-register that arrives while a
  // login registration is running must run after it, not race it or be
  // dropped — the later run carries the newer token.
  const previous = inFlight?.promise.catch(() => undefined) ?? Promise.resolve();
  const promise: Promise<PushResult> = previous
    .then(() => register(identity, options))
    .finally(() => {
      if (inFlight?.promise === promise) inFlight = null;
    });
  inFlight = { key, promise };
  return promise;
}

async function register(
  identity: PushIdentity,
  options: RegisterPushOptions,
): Promise<PushResult> {
  const store = useSharedPushStore.getState();
  const ownerKey = ownerKeyOf(identity);
  store.set({ busy: true, error: null, presenceError: null, ownerKey });
  let presenceRegistered = false;
  // Why presence registration failed, when it did. Tracked separately from
  // pushError: presence can fail while push is denied/unavailable (or the
  // other way round), and neither failure may stay silent in status state.
  let presenceError: string | null = null;
  const PRESENCE_FAILED =
    'Could not register this phone with the school. Check your internet and tap Retry.';
  let id = '';
  // Final push outcome; presence is updated with it when push cannot register.
  const finishWithoutPush = async (
    result: PushResult,
    permission: PushPermission,
    pushStatus: PushStatus,
    pushError: string,
  ): Promise<PushResult> => {
    // Keep presence, now with the real reason push is off/unavailable.
    const update = presencePayloadFor(id, identity.role, pushStatus, pushError);
    if (update && (await registerDevice(update, identity.role).catch(() => false))) {
      presenceRegistered = true;
      presenceError = null;
    } else if (!presenceError) {
      presenceError = PRESENCE_FAILED;
    }
    await saveLocalStatus(identity, id, null, pushStatus, pushError);
    useSharedPushStore.getState().set({
      permission,
      presenceRegistered,
      presenceError,
      registered: false,
      pushStatus,
      pushError,
      // A presence failure is a failure even when push itself is merely
      // denied/unavailable/opted out — never report it as a quiet state.
      error:
        result === 'setup' ? 'setup' : result === 'failed' || !presenceRegistered ? 'failed' : null,
    });
    return result;
  };

  try {
    id = await deviceId();

    // Login switch / other school on this phone: drop the old binding
    // first so the previous account stops counting this phone, then the
    // presence registration below reassigns the same device_id.
    const saved = parseBinding(await storageGet(PUSH_STORAGE_KEYS.binding));
    if (saved && bindingNeedsReassign(saved, identity)) {
      const old = payloadForBinding(saved);
      if (old) await unregisterDevice(old, saved.role).catch(() => undefined);
    }

    // 1) PRESENCE FIRST — before permission, before any token attempt.
    const supported = pushSupported();
    const firstPresence = presencePayloadFor(
      id,
      identity.role,
      supported ? 'unknown' : 'unavailable',
      supported ? null : 'Push is not available on this device or app build.',
    );
    if (firstPresence) {
      presenceRegistered = await registerDevice(firstPresence, identity.role).catch(() => false);
      if (!presenceRegistered) presenceError = PRESENCE_FAILED;
    } else {
      presenceError = 'This phone could not be registered with the school. Tap Retry.';
    }
    useSharedPushStore.getState().set({
      presenceRegistered,
      presenceError,
      pushStatus: supported ? 'unknown' : 'unavailable',
      pushError: supported ? null : 'Push is not available on this device or app build.',
    });

    // 2) Then attempt push. Every failure path keeps the presence row.
    if (!supported) {
      return await finishWithoutPush(
        'unavailable',
        'unavailable',
        'unavailable',
        'Push is not available on this device or app build.',
      );
    }
    // Teacher switched alerts off on this phone (Me tab): respect it for
    // push, but the app/inbox presence above still counts.
    if (
      identity.role === 'teacher' &&
      (await storageGet(teacherOptOutKey(identity.userId))) === '1'
    ) {
      return await finishWithoutPush(
        'opted-out',
        'unknown',
        'opted_out',
        'Alerts are switched off in this app.',
      );
    }

    await ensureAndroidNotificationChannel();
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
      return await finishWithoutPush(
        permission === 'denied' ? 'denied' : 'ok',
        permission,
        permission === 'denied' ? 'denied' : 'unknown',
        permission === 'denied'
          ? 'Notifications are off for InstiFlow in phone settings.'
          : 'Push permission has not been given yet.',
      );
    }
    useSharedPushStore.getState().set({ permission: 'granted' });

    const outcome = await fetchToken(options.devicePushToken);
    if ('problem' in outcome) {
      return await finishWithoutPush(
        outcome.problem,
        'granted',
        outcome.pushStatus,
        outcome.pushError,
      );
    }

    // 3) Token in hand: register again with the token.
    const { token } = outcome;
    const payload = tokenPayloadFor(token, id, identity.role);
    const registered = payload ? await registerDevice(payload, identity.role) : false;
    if (registered) {
      presenceRegistered = true;
      presenceError = null;
      await saveLocalStatus(identity, id, token, 'granted', null);
    } else {
      // Token exists but the backend call failed; keep presence + reason.
      await saveLocalStatus(
        identity,
        id,
        null,
        'token_failed',
        'Could not register push with the school. Check your internet and tap Retry.',
      );
    }
    if (!registered && !presenceRegistered && !presenceError) presenceError = PRESENCE_FAILED;
    useSharedPushStore.getState().set({
      presenceRegistered,
      presenceError,
      registered,
      pushStatus: registered ? 'granted' : 'token_failed',
      pushError: registered
        ? null
        : 'Could not register push with the school. Check your internet and tap Retry.',
      error: registered ? null : 'failed',
    });
    return registered ? 'ok' : 'failed';
  } catch (error) {
    const pushError = shortPushError(error) ?? 'Could not register this phone. Tap Retry.';
    if (id)
      await saveLocalStatus(identity, id, null, 'token_failed', pushError).catch(() => undefined);
    useSharedPushStore.getState().set({
      presenceRegistered,
      presenceError: presenceRegistered ? presenceError : (presenceError ?? pushError),
      registered: false,
      pushStatus: 'token_failed',
      pushError,
      error: 'failed',
    });
    return 'failed';
  } finally {
    useSharedPushStore.getState().set({ busy: false });
  }
}

/** Retry button: re-runs presence first, then push (asks again if allowed). */
export const retryRegistration = (identity: PushIdentity): Promise<PushResult> =>
  registerPushForSession(identity, { ask: true, forceAsk: true });

/** "Turn on notifications" button: same presence+push retry. */
export const enablePush = retryRegistration;

/**
 * On sign out (every role): deactivates this phone's presence/push for the
 * account that is leaving — including presence-only rows with no token.
 * Best effort, bounded wait, and it must run BEFORE the session is cleared
 * (the call needs the access token). The device id is kept so the next
 * login reassigns the same phone.
 */
export async function unregisterSharedPush(): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const work = async () => {
    const saved = parseBinding(await storageGet(PUSH_STORAGE_KEYS.binding));
    if (saved) {
      const payload = payloadForBinding(saved);
      if (payload) await unregisterDevice(payload, saved.role);
      return;
    }
    // No saved binding (older build): still deactivate presence by
    // device_id, with the token too if one can be fetched quietly.
    const id = await deviceId();
    let token: string | null = null;
    if (pushSupported()) {
      try {
        const { permission } = await readPermission();
        if (permission === 'granted') {
          const fetched = await fetchToken();
          if ('token' in fetched) token = fetched.token;
        }
      } catch {
        token = null;
      }
    }
    const payload = buildDevicePayload(token, Platform.OS, id, deviceName(), appVersion(), {
      appBuild: appBuild(),
      pushStatus: token ? 'granted' : 'unknown',
      role: 'staff',
    });
    if (payload) await unregisterDevice(payload, 'staff');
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
    await storageDelete(PUSH_STORAGE_KEYS.status);
    useSharedPushStore.getState().reset();
  }
}
