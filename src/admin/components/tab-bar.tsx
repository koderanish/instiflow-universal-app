import { Ionicons } from '@expo/vector-icons';
import { usePathname, useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { StyleSheet, Text as RNText, View } from 'react-native';
import Reanimated, { FadeIn, ReduceMotion, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEffect, useMemo, useState } from 'react';
import type { ComponentProps } from 'react';
import type { LayoutChangeEvent } from 'react-native';

import { ADMIN_PATHS } from '@admin/navigation';
import { adminActiveTabName, type AdminTabName } from '@admin/tab-routes';
import { hasAnyPermission, hasPermission } from '@shared/auth/permissions';
import { useAuthStore } from '@shared/stores/auth-store';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { SPRING_SNAPPY } from '@teacher/motion/tokens';
import { fonts, useStyles, useTheme, type Theme } from '@teacher/theme';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

const TABS: { route: string; name: AdminTabName; icon: IoniconName; label: string }[] = [
  { route: ADMIN_PATHS.today, name: 'index', icon: 'home', label: 'Today' },
  { route: ADMIN_PATHS.students, name: 'students', icon: 'people', label: 'Students' },
  { route: ADMIN_PATHS.finance, name: 'finance', icon: 'wallet', label: 'Finance' },
  { route: ADMIN_PATHS.more, name: 'more', icon: 'grid', label: 'More' },
];

const BAR_H_PADDING = 20;

/**
 * Bottom tab bar: an accent pill glides between tabs on a spring that can be interrupted mid-flight
 * (tap another tab and it re-aims from where it is), while icon and label fade in.
 * Same smooth pill, theme and motion as the Teacher tab bar. Office roles only
 * see tabs their access allows.
 */
export function AdminTabBar() {
  const pathname = usePathname();
  const user = useAuthStore((state) => state.user);
  const visibleTabs = useMemo(
    () =>
      TABS.filter((t) => {
        if (t.name === 'students') return hasPermission(user, 'students.view');
        if (t.name === 'finance') {
          return hasAnyPermission(user, ['finance.view', 'finance.collect', 'finance.manage']);
        }
        return true;
      }),
    [user]
  );
  const activeName = adminActiveTabName(pathname) ?? 'index';
  const activeIndex = Math.max(
    visibleTabs.findIndex((t) => t.name === activeName),
    0
  );
  return <TabBarContent activeIndex={activeIndex} tabs={visibleTabs} />;
}

function TabBarContent({ activeIndex, tabs }: { activeIndex: number; tabs: typeof TABS }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [barWidth, setBarWidth] = useState(0);

  // Equal slots inside the padded bar (deterministic — no per-slot layout timing issues).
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
            accessibilityLabel={tab.label}
          >
            {focused ? null : (
              <Ionicons name={`${tab.icon}-outline` as IoniconName} size={21} color={colors.faint} />
            )}
          </PressableScale>
        );
      })}
      {barWidth && activeTab ? (
        <Reanimated.View pointerEvents="none" style={[styles.pill, { bottom: bottomInset }, pillStyle]}>
          <Reanimated.View key={activeTab.name} entering={FadeIn.duration(180)} style={styles.pillContent}>
            <Ionicons name={activeTab.icon} size={18} color={colors.onAccent} />
            <RNText style={styles.pillLabel} numberOfLines={1}>
              {activeTab.label}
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
    pillLabel: {
      ...fonts.semibold,
      fontSize: 12,
      color: colors.onAccent,
    },
  });
