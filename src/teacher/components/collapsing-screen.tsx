import { useEffect, useState, type PropsWithChildren, type ReactNode } from 'react';
import { RefreshControl, StyleSheet, Text, View } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { fonts, useStyles, useTheme, type Theme } from '@teacher/theme';

/** How far the page scrolls before the large title has fully become the compact bar. */
const COLLAPSE_AT = 56;

type Props = PropsWithChildren<{
  title: string;
  subtitle?: string;
  /** Back button or other leading control, drawn inside the compact bar. */
  leading?: ReactNode;
  /** Optional trailing control (for example a share button). */
  trailing?: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
}>;

/**
 * Scrolling page with a large title that shrinks into a small centred title bar as you scroll,
 * like iOS. The motion is driven by the scroll position on the UI thread, so it stays in step with
 * the finger and is fully interruptible.
 */
export function CollapsingScreen({ title, subtitle, leading, trailing, refreshing, onRefresh, children }: Props) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [userPulling, setUserPulling] = useState(false);
  // Measured so the compact title never slides under wide trailing actions.
  const [leadingWidth, setLeadingWidth] = useState(48);
  const [trailingWidth, setTrailingWidth] = useState(48);

  useEffect(() => {
    if (!refreshing) setUserPulling(false);
  }, [refreshing]);

  const handleRefresh = () => {
    setUserPulling(true);
    onRefresh?.();
  };

  const y = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    y.set(e.contentOffset.y);
  });

  const compactTitle = useAnimatedStyle(() => ({
    opacity: interpolate(y.get(), [COLLAPSE_AT * 0.6, COLLAPSE_AT], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(y.get(), [0, COLLAPSE_AT], [6, 0], Extrapolation.CLAMP) }],
  }));
  const barBorder = useAnimatedStyle(() => ({ opacity: interpolate(y.get(), [COLLAPSE_AT * 0.6, COLLAPSE_AT], [0, 1], Extrapolation.CLAMP) }));
  const largeTitle = useAnimatedStyle(() => ({
    opacity: interpolate(y.get(), [0, COLLAPSE_AT * 0.8], [1, 0], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(y.get(), [-80, 0, COLLAPSE_AT], [8, 0, -6], Extrapolation.CLAMP) }],
  }));

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <View style={styles.bar}>
        <View style={styles.side} onLayout={(e) => setLeadingWidth(e.nativeEvent.layout.width)}>{leading}</View>
        <Animated.View pointerEvents="none" style={[styles.compactWrap, { left: leadingWidth + 16, right: trailingWidth + 16 }, compactTitle]}>
          <Text numberOfLines={1} accessibilityRole="header" style={styles.compactTitle}>
            {title}
          </Text>
        </Animated.View>
        <View style={[styles.side, styles.sideEnd]} onLayout={(e) => setTrailingWidth(e.nativeEvent.layout.width)}>{trailing}</View>
        <Animated.View pointerEvents="none" style={[styles.barBorder, barBorder]} />
      </View>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={styles.page}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={userPulling && !!refreshing}
              onRefresh={handleRefresh}
              tintColor={colors.accent}
              colors={[colors.accent]}
              progressBackgroundColor={colors.card}
            />
          ) : undefined
        }
      >
        <Animated.View style={[styles.large, largeTitle]}>
          <Text maxFontSizeMultiplier={1.2} style={styles.largeTitle}>
            {title}
          </Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </Animated.View>
        {children}
      </Animated.ScrollView>
    </SafeAreaView>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    bar: { height: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, backgroundColor: colors.bg },
    side: { minWidth: 48, justifyContent: 'center' },
    sideEnd: { alignItems: 'flex-end', marginLeft: 'auto' },
    compactWrap: { position: 'absolute', alignItems: 'center' },
    compactTitle: { ...fonts.semibold, fontSize: 17, color: colors.ink },
    barBorder: { position: 'absolute', left: 0, right: 0, bottom: 0, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
    page: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: 20, paddingBottom: 40, gap: 20 },
    large: { paddingTop: 4, gap: 2 },
    largeTitle: { ...fonts.semibold, fontSize: 30, lineHeight: 34, letterSpacing: -0.75, color: colors.ink },
    subtitle: { ...fonts.body, fontSize: 14, color: colors.muted },
  });
