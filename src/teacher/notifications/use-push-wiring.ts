import { useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { queryClient } from '@teacher/lib/query-client';

import { loadNotifications, type NotificationResponseLike } from './native';
import { parsePushData, shouldRefresh } from './rules';
import { configureForegroundNotifications, refreshPushIfAllowed } from './service';

/** A tap that has been dealt with, so the same notification never opens twice. */
const handled = new Set<string>();

/** Waiting a moment on a cold start lets the app finish its first redirect before we move it again. */
const COLD_START_DELAY_MS = 600;

type Router = ReturnType<typeof useRouter>;

const refreshFor = (data: unknown): void => {
  const { key } = parsePushData(data);
  if (key) void queryClient.invalidateQueries({ predicate: (query) => shouldRefresh(query.queryKey, key) });
};

function openFromNotification(response: NotificationResponseLike, router: Router): void {
  const Notifications = loadNotifications();
  if (!Notifications || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
  const id = response.notification.request.identifier;
  if (handled.has(id)) return;
  handled.add(id);

  const data = response.notification.request.content.data;
  refreshFor(data);
  const { href } = parsePushData(data);
  if (href) router.navigate(href as Href);
}

/**
 * Connects push to the rest of the app. Mount once, in the root layout.
 * `signedIn` is true when a teacher is signed in; `userId` is theirs (null before sign in).
 * Does nothing when expo-notifications is not installed or the app runs in Expo Go.
 */
export function usePushWiring(signedIn: boolean, userId: number | null): void {
  const router = useRouter();

  useEffect(() => {
    configureForegroundNotifications();
  }, []);

  // After sign in, quietly refresh the token if the teacher has already allowed notifications.
  // This never shows the permission prompt.
  useEffect(() => {
    if (signedIn && userId !== null) void refreshPushIfAllowed(userId);
  }, [signedIn, userId]);

  // Back to foreground (permission changed in settings, token rolled while
  // away): quietly re-register.
  useEffect(() => {
    if (!signedIn || userId === null) return undefined;
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void refreshPushIfAllowed(userId);
    });
    return () => subscription.remove();
  }, [signedIn, userId]);

  // A notification that arrives while the app is open: refresh what it is about (unread badge, notices ...).
  useEffect(() => {
    const Notifications = loadNotifications();
    if (!signedIn || !Notifications) return undefined;
    const subscription = Notifications.addNotificationReceivedListener((notification) => refreshFor(notification.request.content.data));
    return () => subscription.remove();
  }, [signedIn]);

  // Tapping a notification opens its screen (only if it is on the allowed list) and refreshes the data behind it.
  useEffect(() => {
    const Notifications = loadNotifications();
    if (!signedIn || !Notifications) return undefined;
    const last = Notifications.getLastNotificationResponse();
    const timer = last ? setTimeout(() => openFromNotification(last, router), COLD_START_DELAY_MS) : null;
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => openFromNotification(response, router));
    return () => {
      if (timer) clearTimeout(timer);
      subscription.remove();
    };
  }, [signedIn, router]);
}
