import { Ionicons } from '@expo/vector-icons';
import type { Tabs } from 'expo-router';
import { useEffect, useState } from 'react';
import type { ComponentProps } from 'react';
import { StyleSheet, Text as RNText, View, type LayoutChangeEvent } from 'react-native';
import Reanimated, { FadeIn, ReduceMotion, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isBusAttendant, isDriver, isSupportStaff } from '@staff/lib/roles';
import { PressableScale } from '@staff/motion/pressable-scale';
import { SPRING_SNAPPY } from '@staff/motion/tokens';
import { useAuthStore } from '@staff/stores/auth-store';
import { fonts, useStyles, useTheme, type Theme } from '@staff/theme';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

type TabSpec = { name: string; icon: IoniconName; label: string; driverOnly?: boolean };

type BottomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const TABS: TabSpec[] = [
  { name: 'index', icon: 'calendar', label: 'Today' },
  { name: 'trip', icon: 'bus', label: 'Trip', driverOnly: true },
  { name: 'attendance', icon: 'scan', label: 'Attendance' },
  { name: 'profile', icon: 'person', label: 'Profile' },
];

const BAR_H_PADDING = 20;

/**
 * Bottom tab bar: an accent pill glides between tabs on an interruptible spring.
 * Same motion as the Teacher and Parents apps. Drivers get a Trip tab, other staff do not.
 */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const driver = useAuthStore((s) => isDriver(s.user));
  const attendant = useAuthStore((s) => isBusAttendant(s.user));
  const support = useAuthStore((s) => isSupportStaff(s.user));
  // Attendant and support staff scan the Principal QR for own attendance.
  const scanQrLabel = (attendant || support) && !driver;
  const [barWidth, setBarWidth] = useState(0);

  const tabs = TABS.filter((t) => driver || !t.driverOnly);
  const focusedRoute = state.routes[state.index];
  const found = tabs.findIndex((tab) => tab.name === focusedRoute?.name);
  const activeIndex = found === -1 ? 0 : found;

  const slotWidth = Math.max(barWidth - BAR_H_PADDING * 2, 0) / tabs.length;
  const pillCenterX = BAR_H_PADDING + activeIndex * slotWidth + slotWidth / 2;

  const pillX = useSharedValue(0);
  const placed = useSharedValue(false);
  useEffect(() => {
    if (!barWidth) return;
    if (placed.get()) {
      pillX.set(withSpring(pillCenterX, { ...SPRING_SNAPPY, reduceMotion: ReduceMotion.System }));
    } else {
      pillX.set(pillCenterX);
      placed.set(true);
    }
  }, [barWidth, pillCenterX, pillX, placed]);

  const pillStyle = useAnimatedStyle(() => ({ opacity: barWidth ? 1 : 0, left: pillX.get() }));

  const activeTab = tabs[activeIndex];
  const bottomInset = Math.max(insets.bottom, 14);

  const open = (name: string) => {
    const route = state.routes.find((r) => r.name === name);
    if (!route) return;
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (!event.defaultPrevented) navigateToTab(route.key);
  };

  return (
    <View accessibilityRole="tablist" style={[styles.tabBar, { paddingBottom: bottomInset }]} onLayout={(e: LayoutChangeEvent) => setBarWidth(e.nativeEvent.layout.width)}>
      {tabs.map((tab, index) => {
        const focused = index === activeIndex;
        return (
          <PressableScale
            key={tab.name}
            onPress={() => !focused && open(tab.name)}
            haptic={focused ? false : 'tap'}
            scaleTo={0.95}
            style={styles.slot}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={scanQrLabel && tab.name === 'attendance' ? 'Scan QR' : tab.label}
          >
            {focused ? null : <Ionicons name={`${tab.icon}-outline` as IoniconName} size={21} color={colors.faint} />}
          </PressableScale>
        );
      })}
      {barWidth && activeTab ? (
        <Reanimated.View pointerEvents="none" style={[styles.pill, { bottom: bottomInset }, pillStyle]}>
          <Reanimated.View key={activeTab.name} entering={FadeIn.duration(180)} style={styles.pillContent}>
            <Ionicons name={activeTab.icon} size={18} color={colors.onAccent} />
            <RNText style={styles.pillLabel} numberOfLines={1}>
              {scanQrLabel && activeTab.name === 'attendance' ? 'Scan QR' : activeTab.label}
            </RNText>
          </Reanimated.View>
        </Reanimated.View>
      ) : null}
    </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    tabBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border, paddingHorizontal: BAR_H_PADDING, paddingTop: 8 },
    pill: {
      position: 'absolute',
      top: 8,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 14,
      borderRadius: 999,
      backgroundColor: colors.accent,
      transform: [{ translateX: '-50%' }],
      shadowColor: colors.accent,
      shadowOpacity: 0.35,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 },
      elevation: 5,
    },
    pillContent: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    slot: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 44 },
    pillLabel: { fontFamily: fonts.semibold, fontSize: 12, color: colors.onAccent },
  });
