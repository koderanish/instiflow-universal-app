import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

/**
 * `expo-notifications` and `expo-device` are NOT dependencies of this app yet (see docs/PUSH.md), so there is no
 * `import type ... from 'expo-notifications'` here: the few members we use are described below. Once the packages
 * are installed these can be replaced by the real types.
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

export interface NotificationsModule {
  setNotificationHandler(handler: {
    handleNotification: () => Promise<{ shouldShowBanner: boolean; shouldShowList: boolean; shouldPlaySound: boolean; shouldSetBadge: boolean }>;
  }): void;
  setNotificationChannelAsync(id: string, channel: { name: string; description?: string; importance: number; sound?: string | null; vibrationPattern?: number[]; enableVibrate?: boolean; enableLights?: boolean; lightColor?: string; lockscreenVisibility?: number; showBadge?: boolean }): Promise<unknown>;
  getPermissionsAsync(): Promise<PermissionResultLike>;
  requestPermissionsAsync(): Promise<PermissionResultLike>;
  getExpoPushTokenAsync(options: { projectId: string }): Promise<{ data: string }>;
  getLastNotificationResponse(): NotificationResponseLike | null | undefined;
  addNotificationResponseReceivedListener(listener: (response: NotificationResponseLike) => void): { remove: () => void };
  addNotificationReceivedListener(listener: (notification: { request: { content: { data?: unknown } } }) => void): { remove: () => void };
  AndroidImportance: { MAX: number };
  AndroidNotificationVisibility?: { PUBLIC: number };
  DEFAULT_ACTION_IDENTIFIER: string;
}

let cached: NotificationsModule | null | undefined;

/** Expo Go on Android cannot do remote push (removed in SDK 53); merely importing the module throws there. */
const runsInExpoGo = (): boolean => Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

/** Push needs a development or store build: not the web, and not Expo Go on Android. */
export const nativePushAvailable = (): boolean => Platform.OS !== 'web' && !(Platform.OS === 'android' && runsInExpoGo());

/**
 * Loads expo-notifications only when it is safe to. A top-level import would crash the whole app in Expo Go,
 * and would break the bundle while the package is not installed, so every caller goes through here and copes
 * with `null`. The `require` sits inside try/catch, which Metro treats as an optional dependency.
 */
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

/** False on a simulator or emulator (no push token there). Assumes a real phone when expo-device is missing. */
export function isPhysicalDevice(): boolean {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const device = require('expo-device') as { isDevice?: boolean };
    return device.isDevice !== false;
  } catch {
    return true;
  }
}
