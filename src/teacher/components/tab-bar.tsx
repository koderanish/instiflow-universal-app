import { Ionicons } from '@expo/vector-icons';
import { usePathname, useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { StyleSheet, Text as RNText, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMemo } from 'react';
import type { ComponentProps } from 'react';

import { canUseTeacherFeature, type TeacherFeature } from '@teacher/access';
import { useUnreadInbox } from '@teacher/features/inbox/hooks';
import { useAuthStore } from '@teacher/stores/auth-store';
import { badgeText } from '@teacher/features/inbox/rules';
import { useT, type TKey } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { fonts, isThemedRoute, ThemeScope, useStyles, useTheme, type Theme } from '@teacher/theme';
import { activeTabIndex, TAB_NAMES } from './tab-routes';
import { useReleasedGroups, isTabReleased } from './release-groups';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

const TABS: { route: string; name: string; icon: IoniconName; label: TKey; feature: TeacherFeature }[] = [
  { route: '/teacher/(app)/(tabs)', name: 'index', icon: 'today', label: 'tab.today', feature: 'today' },
  { route: '/teacher/(app)/(tabs)/diary', name: 'diary', icon: 'calendar', label: 'tab.diary', feature: 'diary' },
  { route: '/teacher/(app)/(tabs)/messages', name: 'messages', icon: 'chatbubbles', label: 'tab.messages', feature: 'messages' },
  { route: '/teacher/(app)/(tabs)/profile', name: 'profile', icon: 'person', label: 'tab.me', feature: 'profile' },
];

const BAR_H_PADDING = 12;

/**
 * Bottom tab bar: every tab always shows its icon and label; the focused tab
 * sits on an accent pill. Follows the theme, except while the focused tab's
 * screen is still light-only (see THEMED_ROUTES).
 */
export function TabBar() {
  const pathname = usePathname();
  const released = useReleasedGroups();
  const user = useAuthStore((state) => state.user);
  const visibleTabs = useMemo(
    () =>
      TABS.filter(
        (t) => isTabReleased(t.name, released) && canUseTeacherFeature(user, t.feature),
      ),
    [released, user]
  );
  const fullIndex = activeTabIndex(pathname);
  const fullName = TAB_NAMES[fullIndex] ?? 'index';
  const activeIndex = Math.max(
    visibleTabs.findIndex((t) => t.name === fullName),
    0
  );
  const activeName = visibleTabs[activeIndex]?.name ?? 'index';
  return (
    <ThemeScope force={isThemedRoute(activeName) ? undefined : 'light'}>
      <TabBarContent activeIndex={activeIndex} tabs={visibleTabs} />
    </ThemeScope>
  );
}

function TabBarContent({ activeIndex, tabs }: { activeIndex: number; tabs: typeof TABS }) {
  const router = useRouter();
  const t = useT();
  const insets = useSafeAreaInsets();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const unreadMessages = useUnreadInbox();
  const bottomInset = Math.max(insets.bottom, 14);

  return (
    <View accessibilityRole="tablist" style={[styles.tabBar, { paddingBottom: bottomInset }]}>
      {tabs.map((tab, index) => {
        const focused = index === activeIndex;
        const unread = tab.name === 'messages' ? unreadMessages : 0;
        const label = unread > 0 ? `${t(tab.label)}, ${t('inbox.tabBadge', { count: unread })}` : t(tab.label);
        return (
          <PressableScale
            key={tab.route}
            onPress={() => {
              if (!focused) router.navigate(tab.route as Href);
            }}
            haptic={focused ? false : 'tap'}
            scaleTo={0.95}
            style={styles.slot}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={label}
          >
            <View style={[styles.slotPill, focused && styles.slotPillActive]}>
              <View>
                <Ionicons
                  name={(focused ? tab.icon : `${tab.icon}-outline`) as IoniconName}
                  size={21}
                  color={focused ? colors.onAccent : colors.faint}
                />
                {unread > 0 ? (
                  <View accessibilityElementsHidden importantForAccessibility="no" style={styles.badge}>
                    <RNText style={styles.badgeText}>{badgeText(unread)}</RNText>
                  </View>
                ) : null}
              </View>
              <RNText
                numberOfLines={1}
                style={[styles.slotLabel, focused ? styles.slotLabelActive : styles.slotLabelIdle]}
              >
                {t(tab.label)}
              </RNText>
            </View>
          </PressableScale>
        );
      })}
    </View>
  );
}

const createStyles = ({ colors, isDark }: Theme) =>
  StyleSheet.create({
    tabBar: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingHorizontal: BAR_H_PADDING,
      paddingTop: 8,
    },
    slotPill: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      minHeight: 44,
      paddingHorizontal: 12,
      borderRadius: 999,
    },
    slotPillActive: { backgroundColor: colors.accent },
    slotLabel: { ...fonts.semibold, fontSize: 12, lineHeight: 16 },
    slotLabelActive: { color: colors.onAccent },
    slotLabelIdle: { color: colors.faint },
    slot: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 44,
    },
    badge: {
      position: 'absolute',
      top: -6,
      right: -10,
      minWidth: 16,
      height: 16,
      paddingHorizontal: 4,
      borderRadius: 8,
      backgroundColor: colors.accent,
      borderWidth: 1.5,
      borderColor: colors.card,
      alignItems: 'center',
      justifyContent: 'center',
    },
    badgeText: { ...fonts.bold, fontSize: 9, color: colors.onAccent, fontVariant: ['tabular-nums'] },
  });
