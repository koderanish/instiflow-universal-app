import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { pushAccentColor, shortPushError } from '@shared/notifications/rules';
import { useBrandingStore } from '@parent/branding/store';
import { pushApi } from '@teacher/api/services';
import { DEFAULT_BRANDING } from '@teacher/branding/rules';

import { isPhysicalDevice, loadNotifications, nativePushAvailable, type NotificationsModule } from './native';
import { readOptOut, writeOptOut } from './opt-out';
import { usePushStore } from './push-store';
import { buildRegisterPayload, isExpoPushToken, permissionFrom, type PushPermission } from './rules';

/** What happened when we tried to turn push on. */
export type PushResult = 'ok' | 'denied' | 'unavailable' | 'setup' | 'failed';

/** The backend sends every staff push on channel 'default'. */
const CHANNEL_ID = 'default';
const LOGOUT_WAIT_MS = 4000;

/** Push needs a real phone (and not the web or Expo Go on Android) with expo-notifications installed. */
export const pushSupported = (): boolean => nativePushAvailable() && isPhysicalDevice() && loadNotifications() !== null;

const notifications = (): NotificationsModule => {
  const module = loadNotifications();
  if (!module) throw new Error('Push notifications are not available in this app');
  return module;
};

/** Shows a banner and plays the sound when a notification arrives while the app is open. */
export function configureForegroundNotifications(): void {
  // Android channel at startup, before login/permission (importance and
  // sound lock at first creation; creating it only in register() is late).
  void ensureAndroidChannel().catch(() => undefined);
  const Notifications = loadNotifications();
  if (!Notifications) return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  const Notifications = notifications();
  // Live school branding (admin theme colour), not just this build's
  // default: falls back to the build accent, then coral.
  const { name, accent } = useBrandingStore.getState().branding;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: name || DEFAULT_BRANDING.name,
    description: 'School updates',
    importance: Notifications.AndroidImportance.MAX,
    sound: 'default',
    vibrationPattern: [0, 250, 250, 250],
    enableVibrate: true,
    enableLights: true,
    lightColor: pushAccentColor(accent, DEFAULT_BRANDING.accent),
    lockscreenVisibility: Notifications.AndroidNotificationVisibility?.PUBLIC ?? 1,
    showBadge: true,
  });
}

const readPermission = async (): Promise<{ permission: PushPermission; canAskAgain: boolean }> => {
  const result = await notifications().getPermissionsAsync();
  return { permission: permissionFrom(result), canAskAgain: result.canAskAgain };
};

/** The project id that Expo needs to issue a token. It exists once `eas init` has been run (docs/PUSH.md). */
function projectId(): string | null {
  const extra: unknown = Constants.expoConfig?.extra;
  const fromExtra = typeof extra === 'object' && extra !== null && 'eas' in extra ? (extra as { eas?: { projectId?: unknown } }).eas?.projectId : undefined;
  const id = fromExtra ?? Constants.easConfig?.projectId;
  return typeof id === 'string' && id.length > 0 ? id : null;
}

type TokenOutcome =
  { token: string } | { problem: 'setup' | 'failed'; errorDetail: string | null };

async function fetchToken(): Promise<TokenOutcome> {
  const id = projectId();
  if (!id)
    return { problem: 'setup', errorDetail: 'Push is not set up in this app build yet.' };
  try {
    const { data } = await notifications().getExpoPushTokenAsync({ projectId: id });
    return isExpoPushToken(data)
      ? { token: data }
      : { problem: 'failed', errorDetail: 'This phone returned an invalid push token.' };
  } catch (error) {
    // Exact native/Expo error, shown on the push card — never swallowed.
    return { problem: 'failed', errorDetail: shortPushError(error) };
  }
}

async function sendToServer(token: string): Promise<boolean> {
  const payload = buildRegisterPayload(token, Platform.OS);
  if (!payload) return false;
  try {
    await pushApi.register(payload);
    return true;
  } catch {
    return false;
  }
}

/**
 * Gets this phone's push token and tells the server about it. `askUser` may only be true when the teacher
 * has just tapped the switch: the permission prompt must never appear on its own.
 */
async function register(askUser: boolean): Promise<PushResult> {
  const store = usePushStore.getState();
  if (!pushSupported()) {
    store.set({ permission: 'unavailable', token: null, registered: false, busy: false });
    return 'unavailable';
  }
  if (store.busy) return 'failed';
  store.set({ busy: true, error: null, errorDetail: null });
  try {
    await ensureAndroidChannel();
    const current = await readPermission();
    let permission = current.permission;
    if (permission !== 'granted' && askUser && current.canAskAgain) {
      permission = permissionFrom(await notifications().requestPermissionsAsync());
    }
    if (permission !== 'granted') {
      usePushStore.getState().set({ permission, token: null, registered: false });
      return askUser ? 'denied' : 'ok';
    }
    usePushStore.getState().set({ permission: 'granted' });
    const outcome = await fetchToken();
    if ('problem' in outcome) {
      usePushStore.getState().set({ error: outcome.problem, errorDetail: outcome.errorDetail });
      return outcome.problem;
    }
    const { token } = outcome;
    const registered = await sendToServer(token);
    usePushStore.getState().set({
      token,
      registered,
      error: registered ? null : 'failed',
      errorDetail: registered
        ? null
        : 'Could not register push with the school. Check your internet and try again.',
    });
    return registered ? 'ok' : 'failed';
  } catch (error) {
    usePushStore.getState().set({ error: 'failed', errorDetail: shortPushError(error) });
    return 'failed';
  } finally {
    usePushStore.getState().set({ busy: false });
  }
}

/** The switch turned ON. Asks for permission, then registers. Call it only from a tap. */
export async function registerForPush(userId: number): Promise<PushResult> {
  usePushStore.getState().set({ optedOut: false });
  await writeOptOut(userId, false);
  return register(true);
}

/** The switch turned OFF: stop sending to this phone and remember the choice. */
export async function disablePush(userId: number): Promise<void> {
  usePushStore.getState().set({ optedOut: true, error: null, errorDetail: null });
  await writeOptOut(userId, true);
  const { token } = usePushStore.getState();
  usePushStore.getState().set({ registered: false });
  if (!token) return;
  try {
    await pushApi.remove(token);
  } catch {
    // The server drops dead tokens by itself when delivery fails.
  }
}

/**
 * After sign in: only re-registers when the teacher already allowed notifications and has not switched them off
 * (tokens can change). Never shows the permission prompt.
 */
export async function refreshPushIfAllowed(userId: number): Promise<void> {
  const optedOut = await readOptOut(userId);
  usePushStore.getState().set({ optedOut });
  if (!pushSupported()) {
    usePushStore.getState().set({ permission: 'unavailable' });
    return;
  }
  try {
    const { permission } = await readPermission();
    if (permission === 'granted' && !optedOut) await register(false);
    else usePushStore.getState().set({ permission });
  } catch {
    // Nothing to do: the teacher can still turn it on from the Me tab.
  }
}

/**
 * Reads what the phone currently allows, for the Me-tab card. Picks up a change made in the phone's settings.
 * Never shows the prompt.
 */
export async function checkPushPermission(userId: number): Promise<void> {
  const optedOut = await readOptOut(userId);
  usePushStore.getState().set({ optedOut });
  if (!pushSupported()) {
    usePushStore.getState().set({ permission: 'unavailable' });
    return;
  }
  try {
    const { permission } = await readPermission();
    usePushStore.getState().set({ permission });
    if (permission === 'granted' && !optedOut && !usePushStore.getState().registered) await register(false);
  } catch {
    // Keep showing what we last knew.
  }
}

/**
 * On sign out: tells the server to stop sending to this phone. Best effort, and it never holds sign out up for
 * long. Must run BEFORE the session is cleared (the call needs the access token).
 */
export async function unregisterPush(): Promise<void> {
  const known = usePushStore.getState().token;
  if (!known && !loadNotifications()) {
    usePushStore.getState().reset();
    return;
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const work = async () => {
    if (!pushSupported()) return;
    let token = known;
    if (!token) {
      const { permission } = await readPermission();
      if (permission !== 'granted') return;
      const fetched = await fetchToken();
      token = 'token' in fetched ? fetched.token : null;
    }
    if (token) await pushApi.remove(token);
  };
  try {
    await Promise.race([work(), new Promise<void>((resolve) => {
        timer = setTimeout(resolve, LOGOUT_WAIT_MS);
      })]);
  } catch {
    // The server drops dead tokens by itself when delivery fails.
  } finally {
    if (timer) clearTimeout(timer);
    usePushStore.getState().reset();
  }
}
