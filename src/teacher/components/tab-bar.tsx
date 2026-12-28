import { Ionicons } from '@expo/vector-icons';
import { usePathname, useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { StyleSheet, Text as RNText, View } from 'react-native';
import Reanimated, { FadeIn, ReduceMotion, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEffect, useMemo, useState } from 'react';
import type { ComponentProps } from 'react';
import type { LayoutChangeEvent } from 'react-native';

import { canUseTeacherFeature, type TeacherFeature } from '@teacher/access';
import { useUnreadInbox } from '@teacher/features/inbox/hooks';
import { useAuthStore } from '@teacher/stores/auth-store';
import { badgeText } from '@teacher/features/inbox/rules';
import { useT, type TKey } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { SPRING_SNAPPY } from '@teacher/motion/tokens';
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

const BAR_H_PADDING = 20;

/**
 * Bottom tab bar: an accent pill glides between tabs on a spring that can be interrupted mid-flight
 * (tap another tab and it re-aims from where it is), while icon and label fade in.
 * Follows the theme, except while the focused tab's screen is still light-only (see THEMED_ROUTES), so the bar never clashes with the page above it.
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
  const [barWidth, setBarWidth] = useState(0);
  const unreadMessages = useUnreadInbox();

  // 4 equal slots inside the padded bar (deterministic — no per-slot layout timing issues).
  const contentWidth = Math.max(barWidth - BAR_H_PADDING * 2, 0);
  const slotWidth = contentWidth / Math.max(tabs.length, 1);
  // Pill is centered over the active slot: left = slot center (pill itself
  // shifts -50% of its own width, so it hugs its content).
  const pillCenterX = BAR_H_PADDING + activeIndex * slotWidth + slotWidth / 2;

  const pillX = useSharedValue(0);
  const placed = useSharedValue(false);
  useEffect(() => {
    if (!barWidth) return;
    if (placed.get()) {
      pillX.set(withSpring(pillCenterX, { ...SPRING_SNAPPY, reduceMotion: ReduceMotion.System }));
    } else {
      pillX.set(pillCenterX); // first layout: no slide in from the corner
      placed.set(true);
    }
  }, [barWidth, pillCenterX, pillX, placed]);

  const pillStyle = useAnimatedStyle(() => ({ opacity: barWidth ? 1 : 0, left: pillX.get() }));

  const activeTab = tabs[activeIndex];
  const bottomInset = Math.max(insets.bottom, 14);

  return (
    <View
      accessibilityRole="tablist"
      style={[styles.tabBar, { paddingBottom: bottomInset }]}
      onLayout={(event: LayoutChangeEvent) => setBarWidth(event.nativeEvent.layout.width)}
    >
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
            {focused ? null : (
              <View>
                <Ionicons name={`${tab.icon}-outline` as IoniconName} size={21} color={colors.faint} />
                {unread > 0 ? (
                  <View accessibilityElementsHidden importantForAccessibility="no" style={styles.badge}>
                    <RNText style={styles.badgeText}>{badgeText(unread)}</RNText>
                  </View>
                ) : null}
              </View>
            )}
          </PressableScale>
        );
      })}
      {barWidth && activeTab ? (
        <Reanimated.View pointerEvents="none" style={[styles.pill, { bottom: bottomInset }, pillStyle]}>
          <Reanimated.View key={activeTab.name} entering={FadeIn.duration(180)} style={styles.pillContent}>
            <Ionicons name={activeTab.icon} size={18} color={colors.onAccent} />
            <RNText style={styles.pillLabel} numberOfLines={1}>
              {t(activeTab.label)}
            </RNText>
          </Reanimated.View>
        </Reanimated.View>
      ) : null}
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
    pill: {
      position: 'absolute',
      top: 8,
      bottom: 14,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 14,
      borderRadius: 999,
      backgroundColor: colors.accent,
      transform: [{ translateX: '-50%' }],
      shadowColor: colors.accent,
      shadowOpacity: isDark ? 0.2 : 0.35,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 },
      elevation: 5,
    },
    pillContent: { flexDirection: 'row', alignItems: 'center', gap: 6 },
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
    pillLabel: {
      ...fonts.semibold,
      fontSize: 12,
      color: colors.onAccent,
    },
  });
