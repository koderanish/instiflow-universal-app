import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { fetchInbox, markInboxAllRead, markInboxRead } from './api';
import { useSharedPushStore } from './push-store';
import { RegistrationStatusCard } from './registration-status-card';
import { markAllRead, markRead, unreadCount, type InboxItem } from './rules';

/**
 * Shared notification inbox for every role: Send Update notices and other
 * school updates, newest first, tap to read. Also shows registration
 * state for this phone ("App connected · Push on/off/unavailable" +
 * reason) with a Retry button that re-runs presence+push registration —
 * clear, and never blocking the rest of the app.
 * Plain state instead of react-query: this screen sits at the root, outside
 * each role's query provider.
 */

function palette(dark: boolean) {
  return dark
    ? { bg: '#14110F', card: '#201B18', text: '#F5EFE9', muted: '#B8AEA5', border: '#332B26' }
    : { bg: '#FAF7F4', card: '#FFFFFF', text: '#211A15', muted: '#6F665F', border: '#EAE2D9' };
}

function whenText(createdAt: string | null): string | null {
  if (!createdAt) return null;
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return createdAt.slice(0, 10);
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function NotificationsInboxScreen() {
  const router = useRouter();
  const dark = useColorScheme() === 'dark';
  const colors = palette(dark);
  const [items, setItems] = useState<InboxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await fetchInbox());
      setFailed(false);
      useSharedPushStore.getState().set({ inboxError: null });
    } catch {
      setFailed(true);
      // Recorded in status state too, so the registration card surfaces it
      // even when older items are still on screen.
      useSharedPushStore.getState().set({
        inboxError: 'Check your connection and pull down to try again.',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void load();
    });
    return () => sub.remove();
  }, [load]);

  const unread = unreadCount(items);

  const onTapItem = (item: InboxItem) => {
    setOpenId((current) => (current === item.id ? null : item.id));
    if (!item.read) {
      setItems((current) => markRead(current, item.id));
      void markInboxRead(item.id);
    }
  };

  const onMarkAll = () => {
    setItems((current) => markAllRead(current));
    void markInboxAllRead();
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          style={[styles.iconButton, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <Ionicons name="chevron-back" size={20} color={colors.text} />
        </Pressable>
        <View style={styles.headerTexts}>
          <Text style={[styles.title, { color: colors.text }]}>Notifications</Text>
          <Text style={[styles.subtitle, { color: colors.muted }]}>
            {unread > 0 ? `${unread} unread` : 'School updates for you'}
          </Text>
        </View>
        {unread > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Mark all read"
            onPress={onMarkAll}
          >
            <Text style={[styles.markAll, { color: colors.muted }]}>Mark all read</Text>
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        contentContainerStyle={styles.body}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load();
            }}
          />
        }
      >
        <RegistrationStatusCard />

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.muted} />
            <Text style={[styles.subtitle, { color: colors.muted }]}>Loading updates…</Text>
          </View>
        ) : failed && items.length === 0 ? (
          <View style={styles.center}>
            <Ionicons name="cloud-offline-outline" size={28} color={colors.muted} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>Could not load updates</Text>
            <Text style={[styles.subtitle, { color: colors.muted }]}>
              Check your connection and pull down to try again.
            </Text>
          </View>
        ) : (
          <>
            {failed ? (
              <View
                accessibilityRole="alert"
                style={[
                  styles.banner,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Ionicons name="cloud-offline-outline" size={18} color={colors.muted} />
                <Text style={[styles.bannerText, { color: colors.text }]}>
                  Could not load new updates. Showing what was already here — pull down to try
                  again.
                </Text>
              </View>
            ) : null}
            {items.length === 0 ? (
              <View style={styles.center}>
                <Ionicons name="notifications-off-outline" size={28} color={colors.muted} />
                <Text style={[styles.emptyTitle, { color: colors.text }]}>
                  No notifications yet
                </Text>
                <Text style={[styles.subtitle, { color: colors.muted }]}>
                  School updates sent to you will show here.
                </Text>
              </View>
            ) : (
              items.map((item) => {
                const open = openId === item.id;
                const when = whenText(item.createdAt);
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    accessibilityLabel={item.title}
                    onPress={() => onTapItem(item)}
                    style={[
                      styles.item,
                      { backgroundColor: colors.card, borderColor: colors.border },
                      !item.read && styles.itemUnread,
                    ]}
                  >
                    <View style={styles.itemTop}>
                      {!item.read ? <View style={styles.dot} /> : null}
                      <Text
                        style={[
                          styles.itemTitle,
                          { color: colors.text },
                          !item.read && styles.itemTitleUnread,
                        ]}
                        numberOfLines={open ? undefined : 1}
                      >
                        {item.title}
                      </Text>
                      {when ? (
                        <Text style={[styles.when, { color: colors.muted }]}>{when}</Text>
                      ) : null}
                    </View>
                    {item.body ? (
                      <Text
                        style={[styles.itemBody, { color: colors.muted }]}
                        numberOfLines={open ? undefined : 2}
                      >
                        {item.body}
                      </Text>
                    ) : null}
                    {item.category ? (
                      <Text style={[styles.category, { color: colors.muted }]}>
                        {item.category}
                      </Text>
                    ) : null}
                  </Pressable>
                );
              })
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTexts: { flex: 1, gap: 2 },
  title: { fontSize: 24, fontWeight: '700' },
  subtitle: { fontSize: 13 },
  markAll: { fontSize: 13, fontWeight: '600' },
  body: { paddingHorizontal: 20, paddingBottom: 32, gap: 10 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
  },
  bannerText: { flex: 1, fontSize: 13, lineHeight: 18 },
  center: { alignItems: 'center', gap: 8, paddingVertical: 48 },
  emptyTitle: { fontSize: 16, fontWeight: '600' },
  item: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 6 },
  itemUnread: { borderLeftWidth: 3 },
  itemTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#C2410C' },
  itemTitle: { flex: 1, fontSize: 15 },
  itemTitleUnread: { fontWeight: '700' },
  when: { fontSize: 12 },
  itemBody: { fontSize: 14, lineHeight: 20 },
  category: { fontSize: 12, textTransform: 'capitalize' },
});
