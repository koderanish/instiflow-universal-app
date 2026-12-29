import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

/**
 * Safe access to expo-notifications for every role (Admin, Teacher, Driver,
 * Bus Attendant, Support, Parent). A top-level import would crash the app
 * in Expo Go on Android, so callers go through here and cope with `null`.
 * Web and simulators simply report push as unavailable — never a crash.
 */

export interface PermissionResultLike {
  granted: boolean;
  canAskAgain: boolean;
  status: string;
}

export interface NotificationResponseLike {
  actionIdentifier: string;
  notification: { request: { identifier: string; content: { data?: unknown } } };
}

export interface DevicePushTokenLike {
  type: string;
  data: unknown;
}

export interface NotificationsModule {
  setNotificationHandler(handler: {
    handleNotification: () => Promise<{
      shouldShowBanner: boolean;
      shouldShowList: boolean;
      shouldPlaySound: boolean;
      shouldSetBadge: boolean;
    }>;
  }): void;
  setNotificationChannelAsync(
    id: string,
    channel: {
      name: string;
      description?: string;
      importance: number;
      sound?: string | null;
      vibrationPattern?: number[];
      enableVibrate?: boolean;
      enableLights?: boolean;
      lightColor?: string;
      lockscreenVisibility?: number;
      showBadge?: boolean;
    },
  ): Promise<unknown>;
  getPermissionsAsync(): Promise<PermissionResultLike>;
  requestPermissionsAsync(): Promise<PermissionResultLike>;
  getExpoPushTokenAsync(options: {
    projectId: string;
    devicePushToken?: DevicePushTokenLike;
  }): Promise<{ data: string }>;
  addPushTokenListener?(
    listener: (token: DevicePushTokenLike) => void,
  ): { remove: () => void };
  getLastNotificationResponse(): NotificationResponseLike | null | undefined;
  addNotificationResponseReceivedListener(listener: (response: NotificationResponseLike) => void): {
    remove: () => void;
  };
  addNotificationReceivedListener(
    listener: (notification: { request: { content: { data?: unknown } } }) => void,
  ): { remove: () => void };
  AndroidImportance: { MAX: number };
  AndroidNotificationVisibility?: { PUBLIC: number };
  DEFAULT_ACTION_IDENTIFIER: string;
}

let cached: NotificationsModule | null | undefined;

/** Expo Go on Android cannot do remote push (removed in SDK 53); importing throws there. */
const runsInExpoGo = (): boolean =>
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

/** Push needs a development or store build: not the web, and not Expo Go on Android. */
export const nativePushAvailable = (): boolean =>
  Platform.OS !== 'web' && !(Platform.OS === 'android' && runsInExpoGo());

export function loadNotifications(): NotificationsModule | null {
  if (cached !== undefined) return cached;
  if (!nativePushAvailable()) {
    cached = null;
    return cached;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cached = require('expo-notifications') as NotificationsModule;
  } catch {
    cached = null;
  }
  return cached;
}

/** False on a simulator/emulator (no push token there). Assumes a real phone if expo-device is missing. */
export function isPhysicalDevice(): boolean {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const device = require('expo-device') as { isDevice?: boolean };
    return device.isDevice !== false;
  } catch {
    return true;
  }
}

/** Push needs a real phone (not web/simulator/Expo Go) with expo-notifications in the build. */
export const pushSupported = (): boolean =>
  nativePushAvailable() && isPhysicalDevice() && loadNotifications() !== null;

/**
 * The EAS project id Expo needs to issue a token. Present in app.config.ts
 * (extra.eas.projectId); null only if the config loses it — then we report
 * a clear setup state instead of inventing an id.
 */
export function easProjectId(): string | null {
  const extra: unknown = Constants.expoConfig?.extra;
  const fromExtra =
    typeof extra === 'object' && extra !== null && 'eas' in extra
      ? (extra as { eas?: { projectId?: unknown } }).eas?.projectId
      : undefined;
  const id = fromExtra ?? Constants.easConfig?.projectId;
  return typeof id === 'string' && id.length > 0 ? id : null;
}

/** Human device name for the registration body (e.g. "Pixel 8"); null when unknown. */
export function deviceName(): string | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const device = require('expo-device') as {
      deviceName?: string | null;
      modelName?: string | null;
    };
    return device.deviceName ?? device.modelName ?? null;
  } catch {
    return null;
  }
}

/** App version from the Expo config, for the registration body. */
export function appVersion(): string | null {
  const version = Constants.expoConfig?.version;
  return typeof version === 'string' && version ? version : null;
}

/** Native build number/version code from the Expo config, for presence rows. */
export function appBuild(): string | null {
  const native = (Constants as { nativeBuildVersion?: unknown }).nativeBuildVersion;
  if (typeof native === 'string' && native) return native;
  if (typeof native === 'number') return String(native);
  const config = Constants.expoConfig as
    { android?: { versionCode?: unknown }; ios?: { buildNumber?: unknown } } | null | undefined;
  const value = Platform.OS === 'ios' ? config?.ios?.buildNumber : config?.android?.versionCode;
  return typeof value === 'string' && value
    ? value
    : typeof value === 'number'
      ? String(value)
      : null;
}

/** This build's school accent from app.config extra (white-label), or null. */
export function schoolAccent(): string | null {
  const extra: unknown = Constants.expoConfig?.extra;
  const accent =
    typeof extra === 'object' && extra !== null && 'schoolAccent' in extra
      ? (extra as { schoolAccent?: unknown }).schoolAccent
      : undefined;
  return typeof accent === 'string' && accent.trim() ? accent.trim() : null;
}

/** School display name from app.config extra, for the Android channel name. */
export function schoolName(): string | null {
  const extra: unknown = Constants.expoConfig?.extra;
  const name =
    typeof extra === 'object' && extra !== null && 'schoolName' in extra
      ? (extra as { schoolName?: unknown }).schoolName
      : undefined;
  return typeof name === 'string' && name.trim() ? name.trim() : null;
}
