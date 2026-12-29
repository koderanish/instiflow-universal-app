import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';

import { fetchInbox } from './api';
import { useSharedPushStore } from './push-store';
import { unreadCount } from './rules';

/**
 * Bell entry to the shared notification inbox, with an unread badge.
 * Used where a role had no inbox entry (Admin). Parent home keeps its
 * own bell, now with the same badge and inbox data.
 */
export function NotificationsBell({ color = '#211A15' }: { color?: string }) {
  const router = useRouter();
  const [unread, setUnread] = useState(0);

  const refresh = useCallback(() => {
    fetchInbox()
      .then((items) => {
        setUnread(unreadCount(items));
        useSharedPushStore.getState().set({ inboxError: null });
      })
      .catch(() => {
        // Badge stays as-is, but the failure is recorded in status state
        // so the inbox/profile registration card can surface it.
        useSharedPushStore.getState().set({
          inboxError: 'Check your connection and pull down to try again.',
        });
      });
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
      onPress={() => router.push('/notifications' as Href)}
      style={styles.button}
    >
      <Ionicons name="notifications-outline" size={24} color={color} />
      {unread > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{unread > 99 ? '99+' : unread}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: 2,
    right: 0,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: '#C2410C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
});
