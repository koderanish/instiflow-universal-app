import { useRouter, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { getAvailableRoles } from '@shared/auth/roles';
import { useAuthStore } from '@shared/stores/auth-store';

import { loadNotifications, type NotificationResponseLike } from './native';
import type { PushRole } from './rules';
import {
  configureForegroundNotifications,
  ensureAndroidNotificationChannel,
  registerPushForSession,
} from './service';

/**
 * Shared push wiring, mounted once in the root layout. Covers every role —
 * Admin, Office, Teacher, Parent, Driver, Bus Attendant, Support, Staff —
 * including the ones that previously never registered a device at all
 * (Send Update then reported "No app device registered").
 *
 * Registration runs on login, session restore and role switch, asking for
 * permission once per user on this phone; denied stays a quiet state.
 * Teacher/Parent keep their own wiring for category prefs and deep links;
 * this hook only adds registration for them and handles taps for the
 * other roles by opening the shared inbox.
 */

/** A tap that has been dealt with, so the same notification never opens twice. */
const handled = new Set<string>();
const COLD_START_DELAY_MS = 600;

export function useSharedPushWiring(): void {
  const router = useRouter();
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);
  const activeRole = useAuthStore((state) => state.activeRole);

  const signedIn = status === 'authenticated' && user !== null && !user.must_change_password;
  // Before a role is chosen (multi-role account), register under the first
  // available role so the device exists; choosing a role re-registers.
  const role: PushRole | null = signedIn
    ? ((activeRole ?? getAvailableRoles(user)[0] ?? null) as PushRole | null)
    : null;
  const userId = signedIn && user ? String(user.id) : null;
  const schoolId =
    signedIn && user
      ? user.institution_id !== null && user.institution_id !== undefined
        ? String(user.institution_id)
        : user.institution
          ? String(user.institution.id)
          : null
      : null;

  // App startup, before login/permission: foreground handler + Android
  // 'default' channel (MAX importance, sound, vibration, lockscreen public).
  useEffect(() => {
    configureForegroundNotifications();
    void ensureAndroidNotificationChannel();
  }, []);

  // Channel tint follows the signed-in school's theme colour. The backend
  // sends brand_color with the institution; before login the build's school
  // accent (then coral) is used. Re-applies when the colour changes.
  const brandColor = user?.institution?.brand_color ?? null;
  useEffect(() => {
    if (brandColor) void ensureAndroidNotificationChannel(brandColor);
  }, [brandColor]);

  const identityKey = userId && role ? `${userId}:${schoolId ?? ''}:${role}` : null;
  const lastRegistered = useRef<string | null>(null);

  useEffect(() => {
    if (!userId || !role || !identityKey) {
      lastRegistered.current = null;
      return;
    }
    if (lastRegistered.current === identityKey) return;
    lastRegistered.current = identityKey;
    void registerPushForSession({ userId, schoolId, role }, { ask: true });
  }, [identityKey, role, schoolId, userId]);

  // Coming back to the app: if registration failed earlier (offline login,
  // permission granted in phone settings), quietly try again. Runs on every
  // foreground, not only when the identity changes.
  useEffect(() => {
    if (!userId || !role) return undefined;
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        void ensureAndroidNotificationChannel(brandColor ?? undefined);
        void registerPushForSession({ userId, schoolId, role }, { ask: false });
      }
    });
    return () => subscription.remove();
  }, [brandColor, role, schoolId, userId]);

  // Token roll: FCM/APNs can replace the device token while the app runs;
  // the old Expo token then dies silently. Re-register with the new device
  // token right away (passed through, so no device-token refetch loop).
  // Deduped per identity: the listener also fires for the token fetch that
  // normal registration just did.
  useEffect(() => {
    if (!userId || !role) return undefined;
    const Notifications = loadNotifications();
    if (!Notifications?.addPushTokenListener) return undefined;
    const seen = new Set<string>();
    const subscription = Notifications.addPushTokenListener((token) => {
      const key = `${token.type}:${typeof token.data === 'string' ? token.data : ''}`;
      if (seen.has(key)) return;
      seen.add(key);
      void registerPushForSession(
        { userId, schoolId, role },
        { ask: false, devicePushToken: token },
      );
    });
    return () => subscription.remove();
  }, [role, schoolId, userId]);

  // Tap handling for roles without their own deep-link wiring: open inbox.
  useEffect(() => {
    const Notifications = loadNotifications();
    if (!signedIn || !Notifications || role === 'teacher' || role === 'parent') {
      return undefined;
    }
    const open = (response: NotificationResponseLike) => {
      if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
      const id = response.notification.request.identifier;
      if (handled.has(id)) return;
      handled.add(id);
      router.navigate('/notifications' as Href);
    };
    const last = Notifications.getLastNotificationResponse();
    const timer = last ? setTimeout(() => open(last), COLD_START_DELAY_MS) : null;
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => {
      if (timer) clearTimeout(timer);
      subscription.remove();
    };
  }, [role, router, signedIn]);
}
